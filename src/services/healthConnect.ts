import {
  initialize,
  readRecords,
  aggregateRecord,
  aggregateGroupByPeriod,
  aggregateGroupByDuration,
  getSdkStatus,
  SdkAvailabilityStatus,
  getGrantedPermissions,
  requestPermission,
  revokeAllPermissions,
} from 'react-native-health-connect';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  HRVData, StepsData, SleepData, HeartRateData, SleepStageMinutes, DailySteps,
  SleepDay, RestingHRDay, StepDayCurve,
} from '../types/api';
import { addLocalDays, localDateKey, parseLocalDate, startOfLocalDay } from '../utils/dates';
import { reportHealthError } from '../lib/sentry';

const RESTING_HR_PERMISSION = { accessType: 'read' as const, recordType: 'RestingHeartRate' as const };
const RESTING_HR_PROMPTED_KEY = 'reviel_hc_resting_hr_prompted';

const HEALTH_CONNECT_PERMISSIONS = [
  { accessType: 'read' as const, recordType: 'Steps' as const },
  { accessType: 'read' as const, recordType: 'SleepSession' as const },
  { accessType: 'read' as const, recordType: 'HeartRate' as const },
  { accessType: 'read' as const, recordType: 'HeartRateVariabilityRmssd' as const },
  RESTING_HR_PERMISSION,
];

const TAG = '[HealthConnect]';

async function ensureInitialized(): Promise<boolean> {
  const status = await getSdkStatus();
  console.log(`${TAG} sdk status=${status} (available=${SdkAvailabilityStatus.SDK_AVAILABLE})`);
  if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) return false;
  const ok = await initialize();
  console.log(`${TAG} initialize() -> ${ok}`);
  return ok;
}

export async function checkPermissions(): Promise<boolean> {
  if (!(await ensureInitialized())) return false;
  try {
    const granted = await getGrantedPermissions();
    console.log(`${TAG} granted permissions:`, JSON.stringify(granted));
    // Evaluates complete permission records strictly matching required scopes
    return granted.some(p => p.recordType === 'Steps' || p.recordType === 'SleepSession');
  } catch (e) {
    reportHealthError('health_connect', 'permission_check', e);
    return false;
  }
}

export async function requestPermissions(): Promise<void> {
  if (!(await ensureInitialized())) return;
  try {
    const result = await requestPermission(HEALTH_CONNECT_PERMISSIONS);
    console.log(`${TAG} requestPermission() -> `, JSON.stringify(result));
  } catch (e) {
    reportHealthError('health_connect', 'permission_request', e);
  }
}

/**
 * For people who connected before resting heart rate was added: ask for just
 * that one permission, once. checkPermissions() deliberately doesn't require
 * it, so nobody is reported as disconnected for lacking it.
 */
export async function ensureRestingHeartRateAccess(): Promise<boolean> {
  if (!(await ensureInitialized())) return false;
  const has = (await getGrantedPermissions()).some(p => p.recordType === 'RestingHeartRate');
  if (has) return true;
  if (await AsyncStorage.getItem(RESTING_HR_PROMPTED_KEY)) return false;
  await AsyncStorage.setItem(RESTING_HR_PROMPTED_KEY, '1');
  const granted = await requestPermission([RESTING_HR_PERMISSION]);
  return granted.some(p => p.recordType === 'RestingHeartRate');
}

export async function revokePermissions(): Promise<void> {
  try {
    // revokeAllPermissions() talks to the Health Connect client, which throws
    // if initialize() hasn't run — on a cold start (account deletion, say)
    // nothing else has necessarily touched the SDK yet.
    if (await ensureInitialized()) await revokeAllPermissions();
  } finally {
    // The pinned writer is ours alone to forget, so it goes even when the
    // revoke above couldn't run — otherwise a device with Health Connect
    // uninstalled keeps scoping reads to the previous user's source.
    await setPrimaryOrigin(null);
  }
}

// ── Source of truth: primary data origin (approach "A" + "B") ──────────────────
//
// Health Connect is a shared pool that several apps write into (Fitbit, Google
// Fit, the phone's own sensors…). To get a stable source of truth we:
//   A. Let the user pin one "primary" writer (a package name such as
//      "com.fitbit.FitbitMobile"); every read is then scoped to it.
//   B. When nothing is pinned, we don't filter — so Health Connect falls back to
//      its own cross-source reconciliation (aggregate dedup + priority order).
// Pinning is persisted so the choice survives restarts.

const PRIMARY_ORIGIN_KEY = 'reviel_health_primary_origin';
let primaryOriginCache: string | null | undefined; // undefined = not yet loaded

async function loadPrimaryOrigin(): Promise<string | null> {
  if (primaryOriginCache === undefined) {
    primaryOriginCache = (await AsyncStorage.getItem(PRIMARY_ORIGIN_KEY)) ?? null;
  }
  return primaryOriginCache;
}

export async function getPrimaryOrigin(): Promise<string | null> {
  return loadPrimaryOrigin();
}

export async function setPrimaryOrigin(pkg: string | null): Promise<void> {
  primaryOriginCache = pkg;
  if (pkg) await AsyncStorage.setItem(PRIMARY_ORIGIN_KEY, pkg);
  else await AsyncStorage.removeItem(PRIMARY_ORIGIN_KEY);
  console.log(`${TAG} primary origin set to ${pkg ?? 'ALL (reconciled)'}`);
}

/**
 * The A/B switch: `[primaryOrigin]` when the user has pinned a source (A),
 * otherwise `undefined` so the platform reconciles across all sources (B).
 */
async function originFilter(): Promise<string[] | undefined> {
  const origin = await loadPrimaryOrigin();
  return origin ? [origin] : undefined;
}

/** Distinct writers that have data in the given window — powers a source picker. */
export async function listDataOrigins(days = 30): Promise<string[]> {
  if (!(await ensureInitialized())) return [];
  const { startTime, endTime } = rangeFor(days);
  const found = new Set<string>();
  for (const recordType of ['Steps', 'SleepSession', 'HeartRate'] as const) {
    try {
      const { records } = await readRecords(recordType, {
        timeRangeFilter: { operator: 'between', startTime, endTime },
      });
      for (const r of records) {
        if (r.metadata?.dataOrigin) found.add(r.metadata.dataOrigin);
      }
    } catch (e) {
      console.log(`${TAG} listDataOrigins ${recordType} failed`, e);
    }
  }
  const origins = [...found];
  console.log(`${TAG} listDataOrigins ->`, JSON.stringify(origins));
  return origins;
}

/**
 * Suggests a primary source by picking the writer that contributed the most
 * steps recently. Returns the package name (does not pin it — the caller/UI
 * decides whether to `setPrimaryOrigin`).
 */
export async function detectPrimaryOrigin(days = 14): Promise<string | null> {
  if (!(await ensureInitialized())) return null;
  const { startTime, endTime } = rangeFor(days);
  const totals = new Map<string, number>();
  try {
    const { records } = await readRecords('Steps', {
      timeRangeFilter: { operator: 'between', startTime, endTime },
    });
    for (const r of records) {
      const origin = r.metadata?.dataOrigin;
      if (origin) totals.set(origin, (totals.get(origin) ?? 0) + r.count);
    }
  } catch (e) {
    console.log(`${TAG} detectPrimaryOrigin failed`, e);
  }
  let best: string | null = null;
  let bestCount = -1;
  for (const [origin, count] of totals) {
    if (count > bestCount) { best = origin; bestCount = count; }
  }
  console.log(`${TAG} detectPrimaryOrigin -> ${best} (${bestCount} steps)`);
  return best;
}

/**
 * Builds resilient date bounds mapping precisely to the user's local day sequence
 */
function getLocalDayBounds(dateString: string) {
  // parseLocalDate, not new Date(dateString): a date-only string parses as UTC
  // midnight, which is the previous evening for anyone west of UTC.
  const start = parseLocalDate(dateString);
  start.setHours(0,0,0,0);
  const end = parseLocalDate(dateString);
  end.setHours(23,59,59,999);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

function rangeFor(daysAgo: number): { startTime: string; endTime: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - daysAgo);
  start.setHours(0, 0, 0, 0);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

/** Rolling window of the last `hours` ending now (last night's sleep / today's steps). */
function rollingRange(hours: number): { startTime: string; endTime: string } {
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3_600_000);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

export async function readHRV(date: string): Promise<HRVData | null> {
  if (!(await ensureInitialized())) return null;
  const { startTime, endTime } = getLocalDayBounds(date);
  const dataOriginFilter = await originFilter();
  console.log(`${TAG} readHRV range=${startTime} -> ${endTime} origin=${dataOriginFilter?.[0] ?? 'ALL'}`);

  try {
    // No aggregate API exists for HRV, so we read raw records (scoped to the
    // pinned source when set). Note: Fitbit does not export HRV to Health Connect.
    const { records } = await readRecords('HeartRateVariabilityRmssd', {
      timeRangeFilter: { operator: 'between', startTime, endTime },
      dataOriginFilter,
    });
    console.log(`${TAG} readHRV records=${records?.length ?? 0}`, JSON.stringify(records));

    if (!records || !records.length) return null;
    const avg = records.reduce((s, r) => s + r.heartRateVariabilityMillis, 0) / records.length;
    const result = { date, value: Math.round(avg) };
    console.log(`${TAG} readHRV result=`, JSON.stringify(result));
    return result;
  } catch (e) {
    reportHealthError('health_connect', 'hrv', e);
    return null;
  }
}

export async function readSteps(days: number = 7): Promise<StepsData | null> {
  if (!(await ensureInitialized())) return null;
  // "Today" (days <= 1) → the local calendar day, midnight→23:59:59.999 in the
  // device's time zone; multi-day history → midnight-anchored range.
  const { startTime, endTime } = days <= 1 ? getLocalDayBounds(localDateKey()) : rangeFor(days);
  const dataOriginFilter = await originFilter();
  console.log(`${TAG} readSteps range=${startTime} -> ${endTime} origin=${dataOriginFilter?.[0] ?? 'ALL'}`);

  let total: number;
  try {
    // Aggregate (B): Health Connect de-duplicates overlapping step records across
    // sources so a single walk isn't double-counted. Scoped to the pinned source
    // (A) when one is set.
    const agg = await aggregateRecord({
      recordType: 'Steps',
      timeRangeFilter: { operator: 'between', startTime, endTime },
      dataOriginFilter,
    });
    total = agg.COUNT_TOTAL;
    console.log(`${TAG} readSteps total=${total} sources=`, JSON.stringify(agg.dataOrigins));
  } catch (e) {
    reportHealthError('health_connect', 'steps', e);
    return null;
  }

  // Per-day breakdown for multi-day history (bucketed by local calendar day).
  let daily: DailySteps[] = [];
  if (days > 1) {
    try {
      const groups = await aggregateGroupByPeriod({
        recordType: 'Steps',
        timeRangeFilter: { operator: 'between', startTime, endTime },
        timeRangeSlicer: { period: 'DAYS', length: 1 },
        dataOriginFilter,
      });
      // startTime may be a zoned instant or a bare local date-time; parsing it
      // as a Date and formatting locally is right for both, splitting the
      // string is only right when it already happens to be local.
      daily = groups.map(g => ({ date: localDateKey(new Date(g.startTime)), steps: g.result.COUNT_TOTAL }));
    } catch (e) {
      console.log(`${TAG} readSteps group-by-period failed`, e);
      reportHealthError('health_connect', 'steps_daily', e);
    }
  }

  if (total === 0 && daily.length === 0) return null;
  const result = { days, total_steps: total, daily };
  console.log(`${TAG} readSteps result=`, JSON.stringify(result));
  return result;
}

// Health Connect sleep stage constants → our buckets. 1 AWAKE, 2 SLEEPING
// (generic), 3 OUT_OF_BED, 4 LIGHT, 5 DEEP, 6 REM, 7 AWAKE_IN_BED.
const STAGE_KEY: Record<number, keyof SleepStageMinutes> = {
  1: 'awake', 2: 'sleep', 3: 'out_of_bed', 4: 'light', 5: 'deep', 6: 'rem', 7: 'awake',
};
// Stages that count as "time asleep" (excludes awake / out-of-bed).
const ASLEEP_STAGES: (keyof SleepStageMinutes)[] = ['sleep', 'light', 'deep', 'rem'];

export async function readSleep(days: number = 1): Promise<SleepData | null> {
  if (!(await ensureInitialized())) return null;
  // "Last night" (days <= 1) → rolling last 24h; multi-day history → midnight-anchored.
  const { startTime, endTime } = days <= 1 ? rollingRange(24) : rangeFor(days);
  const dataOriginFilter = await originFilter();
  console.log(`${TAG} readSleep range=${startTime} -> ${endTime} origin=${dataOriginFilter?.[0] ?? 'ALL'}`);

  let sleepResult;
  try {
    // Aggregate can't return the stage breakdown, so we read raw sessions (scoped
    // to the pinned source when set) and compute stages ourselves.
    sleepResult = await readRecords('SleepSession', {
      timeRangeFilter: { operator: 'between', startTime, endTime },
      dataOriginFilter,
    });
    console.log(`${TAG} readSleep records=${sleepResult.records?.length ?? 0}`, JSON.stringify(sleepResult.records));
  } catch (e) {
    reportHealthError('health_connect', 'sleep', e);
    return null;
  }
  const { records } = sleepResult;

  if (!records || !records.length) return null;

  const stage_minutes: SleepStageMinutes = { awake: 0, sleep: 0, out_of_bed: 0, light: 0, deep: 0, rem: 0 };
  const origins = new Set<string>();

  for (const session of records) {
    if (session.metadata?.dataOrigin) origins.add(session.metadata.dataOrigin);
    const stages = session.stages ?? [];
    if (stages.length) {
      for (const stage of stages) {
        const key = STAGE_KEY[stage.stage];
        if (key) {
          stage_minutes[key] += (new Date(stage.endTime).getTime() - new Date(stage.startTime).getTime()) / 60_000;
        }
      }
    } else {
      // Unstaged session (some sources only write the sleep window): count the
      // whole session as generic sleep so its duration isn't lost.
      stage_minutes.sleep += (new Date(session.endTime).getTime() - new Date(session.startTime).getTime()) / 60_000;
    }
  }

  // "Time asleep" — excludes awake / out-of-bed. This is the headline sleep
  // figure wearables (Fitbit et al.) report, not raw time in bed (B semantics).
  const totalMinutes = ASLEEP_STAGES.reduce((sum, k) => sum + stage_minutes[k], 0);
  for (const k of Object.keys(stage_minutes) as (keyof SleepStageMinutes)[]) {
    stage_minutes[k] = Math.round(stage_minutes[k]);
  }

  const result = {
    days,
    total_sleep_minutes: Math.round(totalMinutes),
    stage_minutes,
    segments_count: records.length,
    sources_found: origins.size,
  };
  console.log(`${TAG} readSleep result=`, JSON.stringify(result));
  return result;
}

export async function readHeartRate(hours: number = 24): Promise<HeartRateData | null> {
  if (!(await ensureInitialized())) return null;
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3_600_000);
  const dataOriginFilter = await originFilter();
  console.log(`${TAG} readHeartRate range=${start.toISOString()} -> ${end.toISOString()} origin=${dataOriginFilter?.[0] ?? 'ALL'}`);

  let heartRateResult;
  try {
    // Raw samples power the chart, so we read records rather than aggregate,
    // scoped to the pinned source when set.
    heartRateResult = await readRecords('HeartRate', {
      timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
      dataOriginFilter,
      pageSize: 1000, // Prevents large data sizes from blocking the JS bridge threads
    });
    console.log(`${TAG} readHeartRate records=${heartRateResult.records?.length ?? 0}`, JSON.stringify(heartRateResult.records));
  } catch (e) {
    reportHealthError('health_connect', 'heart_rate', e);
    return null;
  }
  const { records } = heartRateResult;

  if (!records || !records.length) return null;
  const readings = records.flatMap(r =>
    (r.samples ?? []).map(s => ({
      time: new Date(s.time).toISOString(),
      bpm: s.beatsPerMinute
    }))
  );
  console.log(`${TAG} readHeartRate readings=${readings.length}`);
  return { readings };
}

// ─── Range readers (one query instead of one-per-day) ────────────────────────

function daysWindow(days: number, extraBack = 0): { start: Date; end: Date } {
  return { start: startOfLocalDay(addLocalDays(new Date(), -(days - 1 + extraBack))), end: new Date() };
}

/** Average HRV per local day for the last `days` days, oldest first. */
export async function readHRVDaily(days: number): Promise<HRVData[]> {
  if (!(await ensureInitialized())) return [];
  const { start, end } = daysWindow(days);
  const { records } = await readRecords('HeartRateVariabilityRmssd', {
    timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
    dataOriginFilter: await originFilter(),
    pageSize: 1000,
  });
  const byDay = new Map<string, number[]>();
  (records ?? []).forEach(r => {
    const key = localDateKey(new Date(r.time));
    byDay.set(key, [...(byDay.get(key) ?? []), r.heartRateVariabilityMillis]);
  });
  return [...byDay.entries()]
    .map(([date, values]) => ({ date, value: Math.round(values.reduce((a, b) => a + b, 0) / values.length) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Resting heart rate per local day. Empty when the permission isn't granted. */
export async function readRestingHeartRateDaily(days: number): Promise<RestingHRDay[]> {
  if (!(await ensureRestingHeartRateAccess())) return [];
  const { start, end } = daysWindow(days);
  const { records } = await readRecords('RestingHeartRate', {
    timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
    dataOriginFilter: await originFilter(),
    pageSize: 1000,
  });
  const byDay = new Map<string, number[]>();
  (records ?? []).forEach(r => {
    const key = localDateKey(new Date(r.time));
    byDay.set(key, [...(byDay.get(key) ?? []), r.beatsPerMinute]);
  });
  return [...byDay.entries()]
    .map(([date, values]) => ({ date, bpm: Math.round(values.reduce((a, b) => a + b, 0) / values.length) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Per-night sleep, keyed by the local date each session ended (i.e. woke up). */
export async function readSleepDaily(days: number): Promise<SleepDay[]> {
  if (!(await ensureInitialized())) return [];
  // One extra day back so a night that began the evening before the window isn't clipped.
  const { start, end } = daysWindow(days, 1);
  const { records } = await readRecords('SleepSession', {
    timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
    dataOriginFilter: await originFilter(),
  });

  const nights = new Map<string, SleepStageMinutes>();
  (records ?? []).forEach(session => {
    const night = localDateKey(new Date(session.endTime));
    const stages = nights.get(night) ?? { awake: 0, sleep: 0, out_of_bed: 0, light: 0, deep: 0, rem: 0 };
    const staged = session.stages ?? [];
    if (staged.length) {
      staged.forEach(stage => {
        const key = STAGE_KEY[stage.stage];
        if (key) stages[key] += (new Date(stage.endTime).getTime() - new Date(stage.startTime).getTime()) / 60_000;
      });
    } else {
      stages.sleep += (new Date(session.endTime).getTime() - new Date(session.startTime).getTime()) / 60_000;
    }
    nights.set(night, stages);
  });

  const earliest = localDateKey(addLocalDays(new Date(), -(days - 1)));
  return [...nights.entries()]
    .map(([date, stages]) => {
      const total = ASLEEP_STAGES.reduce((sum, k) => sum + stages[k], 0);
      const rounded = { ...stages };
      (Object.keys(rounded) as (keyof SleepStageMinutes)[]).forEach(k => { rounded[k] = Math.round(rounded[k]); });
      return { date, total_minutes: Math.round(total), stage_minutes: rounded };
    })
    .filter(n => n.date >= earliest && n.total_minutes > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * For each of the previous `days` days: steps up to this same time of day, and
 * the full-day total. One hourly aggregate query covers the whole range.
 */
export async function readStepCurve(days: number): Promise<StepDayCurve[]> {
  if (!(await ensureInitialized())) return [];
  const now = new Date();
  const start = startOfLocalDay(addLocalDays(now, -days));
  const groups = await aggregateGroupByDuration({
    recordType: 'Steps',
    timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: now.toISOString() },
    timeRangeSlicer: { duration: 'HOURS', length: 1 },
    dataOriginFilter: await originFilter(),
  });

  const todayKey = localDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const byDay = new Map<string, { by_now: number; total: number }>();
  groups.forEach(g => {
    const bucketStart = new Date(g.startTime);
    const key = localDateKey(bucketStart);
    if (key === todayKey) return;
    const steps = g.result.COUNT_TOTAL ?? 0;
    const startMinute = bucketStart.getHours() * 60;
    const entry = byDay.get(key) ?? { by_now: 0, total: 0 };
    entry.total += steps;
    if (startMinute + 60 <= nowMinutes) entry.by_now += steps;
    else if (startMinute < nowMinutes) entry.by_now += (steps * (nowMinutes - startMinute)) / 60;
    byDay.set(key, entry);
  });

  return [...byDay.entries()]
    .map(([date, v]) => ({ date, by_now: Math.round(v.by_now), total: Math.round(v.total) }))
    .filter(d => d.total > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

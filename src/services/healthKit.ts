import {
  isHealthDataAvailable,
  requestAuthorization,
  getRequestStatusForAuthorization,
  queryStatisticsForQuantity,
  queryStatisticsCollectionForQuantity,
  queryQuantitySamples,
  queryCategorySamples,
  AuthorizationRequestStatus,
  CategoryValueSleepAnalysis,
} from '@kingstinct/react-native-healthkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  HRVData, StepsData, SleepData, HeartRateData, SleepStageMinutes, DailySteps,
  SleepDay, RestingHRDay, StepDayCurve,
} from '../types/api';
import { addLocalDays, localDateKey, parseLocalDate, startOfLocalDay } from '../utils/dates';
import { reportHealthError } from '../lib/sentry';

const HEALTHKIT_READ_TYPES = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierHeartRate',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKCategoryTypeIdentifierSleepAnalysis',
] as const;

// Requested separately from the core set above: adding a type to
// HEALTHKIT_READ_TYPES would make checkPermissions() report "not connected"
// for everyone who already granted access, since HealthKit sees a type it
// hasn't been asked about yet.
const HEALTHKIT_EXTRA_READ_TYPES = ['HKQuantityTypeIdentifierRestingHeartRate'] as const;
const RESTING_HR_PROMPTED_KEY = 'reviel_hk_resting_hr_prompted';

const TAG = '[HealthKit]';

/**
 * HealthKit's own `errorDatabaseInaccessible` — the Health store sits behind
 * Data Protection and throws this with the device locked (or not yet unlocked
 * since reboot). The headless presence check-in (see services/presence.ts)
 * runs on the OS's schedule, phone-locked included, so this is routine there,
 * not a bug: the read comes back empty and the next check-in tries again.
 * There's no error code on what reaches JS, only this fixed, Apple-owned
 * message text, so that's what's matched on.
 */
function isProtectedDataInaccessible(e: unknown): boolean {
  const message = (e as { message?: unknown })?.message;
  return typeof message === 'string' && message.includes('Protected health data is inaccessible');
}

export async function checkPermissions(): Promise<boolean> {
  if (!isHealthDataAvailable()) return false;
  try {
    // HealthKit never reveals whether read access was granted or denied — by
    // design, to protect user privacy — only whether the request prompt has
    // already been shown. `unnecessary` (already asked) is the closest thing to
    // "connected" this platform exposes.
    const status = await getRequestStatusForAuthorization({ toRead: HEALTHKIT_READ_TYPES });
    console.log(`${TAG} request status=${status} (unnecessary=${AuthorizationRequestStatus.unnecessary})`);
    return status === AuthorizationRequestStatus.unnecessary;
  } catch (e) {
    reportHealthError('healthkit', 'permission_check', e);
    return false;
  }
}

export async function requestPermissions(): Promise<void> {
  if (!isHealthDataAvailable()) return;
  try {
    const result = await requestAuthorization({ toRead: [...HEALTHKIT_READ_TYPES, ...HEALTHKIT_EXTRA_READ_TYPES] });
    console.log(`${TAG} requestAuthorization() -> ${result}`);
  } catch (e) {
    reportHealthError('healthkit', 'permission_request', e);
  }
}

/**
 * For people who connected before resting heart rate was added: ask for just
 * that one type, once. Never re-prompts after the first attempt — HealthKit
 * won't tell us whether it was granted or denied, so an empty read simply
 * means "no resting HR available".
 */
export async function ensureRestingHeartRateAccess(): Promise<void> {
  if (!isHealthDataAvailable()) return;
  const status = await getRequestStatusForAuthorization({ toRead: HEALTHKIT_EXTRA_READ_TYPES });
  if (status !== AuthorizationRequestStatus.shouldRequest) return;
  if (await AsyncStorage.getItem(RESTING_HR_PROMPTED_KEY)) return;
  await AsyncStorage.setItem(RESTING_HR_PROMPTED_KEY, '1');
  await requestAuthorization({ toRead: HEALTHKIT_EXTRA_READ_TYPES });
}

export async function revokePermissions(): Promise<void> {
  // HealthKit has no programmatic revoke API — the user has to remove access
  // via iOS Settings > Health > Data Access & Devices. Nothing to call here;
  // the caller is responsible for forgetting the connection locally.
}

function getLocalDayBounds(dateString: string): { startDate: Date; endDate: Date } {
  // parseLocalDate, not new Date(dateString): a date-only string parses as UTC
  // midnight, which is the previous evening for anyone west of UTC.
  const startDate = parseLocalDate(dateString);
  startDate.setHours(0, 0, 0, 0);
  const endDate = parseLocalDate(dateString);
  endDate.setHours(23, 59, 59, 999);
  return { startDate, endDate };
}

function rangeFor(daysAgo: number): { startDate: Date; endDate: Date } {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - daysAgo);
  startDate.setHours(0, 0, 0, 0);
  return { startDate, endDate };
}

/** Rolling window of the last `hours` ending now (last night's sleep / today's steps). */
function rollingRange(hours: number): { startDate: Date; endDate: Date } {
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - hours * 3_600_000);
  return { startDate, endDate };
}

export async function readHRV(date: string): Promise<HRVData | null> {
  if (!isHealthDataAvailable()) return null;
  const { startDate, endDate } = getLocalDayBounds(date);
  console.log(`${TAG} readHRV range=${startDate.toISOString()} -> ${endDate.toISOString()}`);

  try {
    const stats = await queryStatisticsForQuantity(
      'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
      ['discreteAverage'],
      { filter: { date: { startDate, endDate } }, unit: 'ms' },
    );
    console.log(`${TAG} readHRV stats=`, JSON.stringify(stats));

    if (stats.averageQuantity == null) return null;
    return { date, value: Math.round(stats.averageQuantity.quantity) };
  } catch (e) {
    if (isProtectedDataInaccessible(e)) {
      console.log(`${TAG} readHRV: health store inaccessible (device locked)`);
      return null;
    }
    // Fails silently from the UI's point of view (reads as "no HRV data"),
    // so this is the only place a real sync failure here is ever visible.
    reportHealthError('healthkit', 'hrv', e);
    return null;
  }
}

export async function readSteps(days: number = 7): Promise<StepsData | null> {
  if (!isHealthDataAvailable()) return null;
  // "Today" (days <= 1) → the local calendar day; multi-day history → midnight-anchored range.
  const { startDate, endDate } = days <= 1 ? getLocalDayBounds(localDateKey()) : rangeFor(days);
  console.log(`${TAG} readSteps range=${startDate.toISOString()} -> ${endDate.toISOString()}`);

  let total: number;
  try {
    const stats = await queryStatisticsForQuantity(
      'HKQuantityTypeIdentifierStepCount',
      ['cumulativeSum'],
      { filter: { date: { startDate, endDate } }, unit: 'count' },
    );
    total = Math.round(stats.sumQuantity?.quantity ?? 0);
    console.log(`${TAG} readSteps total=${total}`);
  } catch (e) {
    if (isProtectedDataInaccessible(e)) {
      console.log(`${TAG} readSteps: health store inaccessible (device locked)`);
      return null;
    }
    reportHealthError('healthkit', 'steps', e);
    return null;
  }

  // Per-day breakdown for multi-day history (bucketed by local calendar day).
  let daily: DailySteps[] = [];
  if (days > 1) {
    try {
      const collection = await queryStatisticsCollectionForQuantity(
        'HKQuantityTypeIdentifierStepCount',
        ['cumulativeSum'],
        startDate,
        { day: 1 },
        { filter: { date: { startDate, endDate } }, unit: 'count' },
      );
      daily = collection
        .filter(bucket => bucket.startDate)
        .map(bucket => ({
          date: localDateKey(bucket.startDate!),
          steps: Math.round(bucket.sumQuantity?.quantity ?? 0),
        }));
    } catch (e) {
      if (isProtectedDataInaccessible(e)) {
        console.log(`${TAG} readSteps collection: health store inaccessible (device locked)`);
      } else {
        console.log(`${TAG} readSteps collection failed`, e);
        reportHealthError('healthkit', 'steps_daily', e);
      }
    }
  }

  if (total === 0 && daily.length === 0) return null;
  const result = { days, total_steps: total, daily };
  console.log(`${TAG} readSteps result=`, JSON.stringify(result));
  return result;
}

// HealthKit sleep-analysis values → our buckets. `asleepUnspecified` and
// `asleep` share the same numeric value (1) in HealthKit's enum.
const STAGE_KEY: Partial<Record<CategoryValueSleepAnalysis, keyof SleepStageMinutes>> = {
  [CategoryValueSleepAnalysis.inBed]: 'out_of_bed',
  [CategoryValueSleepAnalysis.awake]: 'awake',
  [CategoryValueSleepAnalysis.asleepUnspecified]: 'sleep',
  [CategoryValueSleepAnalysis.asleepCore]: 'light',
  [CategoryValueSleepAnalysis.asleepDeep]: 'deep',
  [CategoryValueSleepAnalysis.asleepREM]: 'rem',
};
// Stages that count as "time asleep" (excludes awake / out-of-bed).
const ASLEEP_STAGES: (keyof SleepStageMinutes)[] = ['sleep', 'light', 'deep', 'rem'];

export async function readSleep(days: number = 1): Promise<SleepData | null> {
  if (!isHealthDataAvailable()) return null;
  // "Last night" (days <= 1) → rolling last 24h; multi-day history → midnight-anchored.
  const { startDate, endDate } = days <= 1 ? rollingRange(24) : rangeFor(days);
  console.log(`${TAG} readSleep range=${startDate.toISOString()} -> ${endDate.toISOString()}`);

  let samples;
  try {
    samples = await queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
      filter: { date: { startDate, endDate } },
      limit: 0,
    });
    console.log(`${TAG} readSleep samples=${samples.length}`);
  } catch (e) {
    if (isProtectedDataInaccessible(e)) {
      console.log(`${TAG} readSleep: health store inaccessible (device locked)`);
      return null;
    }
    reportHealthError('healthkit', 'sleep', e);
    return null;
  }

  if (!samples.length) return null;

  const stage_minutes: SleepStageMinutes = { awake: 0, sleep: 0, out_of_bed: 0, light: 0, deep: 0, rem: 0 };
  const sources = new Set<string>();

  for (const sample of samples) {
    if (sample.sourceRevision?.source?.bundleIdentifier) {
      sources.add(sample.sourceRevision.source.bundleIdentifier);
    }
    const key = STAGE_KEY[sample.value as CategoryValueSleepAnalysis];
    if (key) {
      stage_minutes[key] += (sample.endDate.getTime() - sample.startDate.getTime()) / 60_000;
    }
  }

  // "Time asleep" — excludes awake / out-of-bed, matching the headline sleep
  // figure wearables report, not raw time in bed.
  const totalMinutes = ASLEEP_STAGES.reduce((sum, k) => sum + stage_minutes[k], 0);
  for (const k of Object.keys(stage_minutes) as (keyof SleepStageMinutes)[]) {
    stage_minutes[k] = Math.round(stage_minutes[k]);
  }

  const result = {
    days,
    total_sleep_minutes: Math.round(totalMinutes),
    stage_minutes,
    segments_count: samples.length,
    sources_found: sources.size,
  };
  console.log(`${TAG} readSleep result=`, JSON.stringify(result));
  return result;
}

export async function readHeartRate(hours: number = 24): Promise<HeartRateData | null> {
  if (!isHealthDataAvailable()) return null;
  const { startDate, endDate } = rollingRange(hours);
  console.log(`${TAG} readHeartRate range=${startDate.toISOString()} -> ${endDate.toISOString()}`);

  let samples;
  try {
    samples = await queryQuantitySamples('HKQuantityTypeIdentifierHeartRate', {
      filter: { date: { startDate, endDate } },
      unit: 'count/min',
      limit: 0,
      ascending: true,
    });
    console.log(`${TAG} readHeartRate samples=${samples.length}`);
  } catch (e) {
    if (isProtectedDataInaccessible(e)) {
      console.log(`${TAG} readHeartRate: health store inaccessible (device locked)`);
      return null;
    }
    reportHealthError('healthkit', 'heart_rate', e);
    return null;
  }

  if (!samples.length) return null;
  const readings = samples.map(s => ({ time: s.startDate.toISOString(), bpm: Math.round(s.quantity) }));
  return { readings };
}

// ─── Range readers (one query instead of one-per-day) ────────────────────────

/** Average HRV per local day for the last `days` days, oldest first. */
export async function readHRVDaily(days: number): Promise<HRVData[]> {
  if (!isHealthDataAvailable()) return [];
  const startDate = startOfLocalDay(addLocalDays(new Date(), -(days - 1)));
  const endDate = new Date();
  const collection = await queryStatisticsCollectionForQuantity(
    'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
    ['discreteAverage'],
    startDate,
    { day: 1 },
    { filter: { date: { startDate, endDate } }, unit: 'ms' },
  );
  return collection
    .filter(b => b.startDate && b.averageQuantity != null)
    .map(b => ({ date: localDateKey(b.startDate!), value: Math.round(b.averageQuantity!.quantity) }));
}

/** Resting heart rate per local day (HealthKit writes one estimate a day). */
export async function readRestingHeartRateDaily(days: number): Promise<RestingHRDay[]> {
  if (!isHealthDataAvailable()) return [];
  const startDate = startOfLocalDay(addLocalDays(new Date(), -(days - 1)));
  const endDate = new Date();
  const samples = await queryQuantitySamples('HKQuantityTypeIdentifierRestingHeartRate', {
    filter: { date: { startDate, endDate } },
    unit: 'count/min',
    limit: 0,
    ascending: true,
  });
  const byDay = new Map<string, number[]>();
  samples.forEach(s => {
    const key = localDateKey(s.startDate);
    byDay.set(key, [...(byDay.get(key) ?? []), s.quantity]);
  });
  return [...byDay.entries()]
    .map(([date, values]) => ({ date, bpm: Math.round(values.reduce((a, b) => a + b, 0) / values.length) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// A night is keyed by the local date you woke up on. Shifting a sample's start
// by 6 hours lands 22:00–03:00 bedtimes on the following morning's date.
const NIGHT_SHIFT_MS = 6 * 3_600_000;

/** Per-night sleep (time asleep + stage breakdown) for the last `days` days. */
export async function readSleepDaily(days: number): Promise<SleepDay[]> {
  if (!isHealthDataAvailable()) return [];
  // One extra day back so a night that began the evening before the window isn't clipped.
  const startDate = startOfLocalDay(addLocalDays(new Date(), -days));
  const endDate = new Date();
  const samples = await queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
    filter: { date: { startDate, endDate } },
    limit: 0,
  });

  const nights = new Map<string, SleepStageMinutes>();
  samples.forEach(sample => {
    const key = STAGE_KEY[sample.value as CategoryValueSleepAnalysis];
    if (!key) return;
    const night = localDateKey(new Date(sample.startDate.getTime() + NIGHT_SHIFT_MS));
    const stages = nights.get(night) ?? { awake: 0, sleep: 0, out_of_bed: 0, light: 0, deep: 0, rem: 0 };
    stages[key] += (sample.endDate.getTime() - sample.startDate.getTime()) / 60_000;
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
 * the full-day total. Built from one hourly collection, so it costs a single
 * query.
 */
export async function readStepCurve(days: number): Promise<StepDayCurve[]> {
  if (!isHealthDataAvailable()) return [];
  const now = new Date();
  const startDate = startOfLocalDay(addLocalDays(now, -days));
  const collection = await queryStatisticsCollectionForQuantity(
    'HKQuantityTypeIdentifierStepCount',
    ['cumulativeSum'],
    startDate,
    { hour: 1 },
    { filter: { date: { startDate, endDate: now } }, unit: 'count' },
  );

  const todayKey = localDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const byDay = new Map<string, { by_now: number; total: number }>();
  collection.forEach(bucket => {
    if (!bucket.startDate) return;
    const key = localDateKey(bucket.startDate);
    if (key === todayKey) return;
    const steps = bucket.sumQuantity?.quantity ?? 0;
    const startMinute = bucket.startDate.getHours() * 60;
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

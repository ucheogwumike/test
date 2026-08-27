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
import type {
  HRVData, StepsData, SleepData, HeartRateData, SleepStageMinutes, DailySteps,
} from '../types/api';

const HEALTHKIT_READ_TYPES = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierHeartRate',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKCategoryTypeIdentifierSleepAnalysis',
] as const;

const TAG = '[HealthKit]';

export async function checkPermissions(): Promise<boolean> {
  if (!isHealthDataAvailable()) return false;
  // HealthKit never reveals whether read access was granted or denied — by
  // design, to protect user privacy — only whether the request prompt has
  // already been shown. `unnecessary` (already asked) is the closest thing to
  // "connected" this platform exposes.
  const status = await getRequestStatusForAuthorization({ toRead: HEALTHKIT_READ_TYPES });
  console.log(`${TAG} request status=${status} (unnecessary=${AuthorizationRequestStatus.unnecessary})`);
  return status === AuthorizationRequestStatus.unnecessary;
}

export async function requestPermissions(): Promise<void> {
  if (!isHealthDataAvailable()) return;
  const result = await requestAuthorization({ toRead: HEALTHKIT_READ_TYPES });
  console.log(`${TAG} requestAuthorization() -> ${result}`);
}

export async function revokePermissions(): Promise<void> {
  // HealthKit has no programmatic revoke API — the user has to remove access
  // via iOS Settings > Health > Data Access & Devices. Nothing to call here;
  // the caller is responsible for forgetting the connection locally.
}

function getLocalDayBounds(dateString: string): { startDate: Date; endDate: Date } {
  const startDate = new Date(dateString);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(dateString);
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

  const stats = await queryStatisticsForQuantity(
    'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
    ['discreteAverage'],
    { filter: { date: { startDate, endDate } }, unit: 'ms' },
  );
  console.log(`${TAG} readHRV stats=`, JSON.stringify(stats));

  if (stats.averageQuantity == null) return null;
  return { date, value: Math.round(stats.averageQuantity.quantity) };
}

export async function readSteps(days: number = 7): Promise<StepsData | null> {
  if (!isHealthDataAvailable()) return null;
  // "Today" (days <= 1) → the local calendar day; multi-day history → midnight-anchored range.
  const { startDate, endDate } = days <= 1 ? getLocalDayBounds(new Date().toISOString()) : rangeFor(days);
  console.log(`${TAG} readSteps range=${startDate.toISOString()} -> ${endDate.toISOString()}`);

  const stats = await queryStatisticsForQuantity(
    'HKQuantityTypeIdentifierStepCount',
    ['cumulativeSum'],
    { filter: { date: { startDate, endDate } }, unit: 'count' },
  );
  const total = Math.round(stats.sumQuantity?.quantity ?? 0);
  console.log(`${TAG} readSteps total=${total}`);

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
          date: bucket.startDate!.toISOString().split('T')[0],
          steps: Math.round(bucket.sumQuantity?.quantity ?? 0),
        }));
    } catch (e) {
      console.log(`${TAG} readSteps collection failed`, e);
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

  const samples = await queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
    filter: { date: { startDate, endDate } },
    limit: 0,
  });
  console.log(`${TAG} readSleep samples=${samples.length}`);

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

  const samples = await queryQuantitySamples('HKQuantityTypeIdentifierHeartRate', {
    filter: { date: { startDate, endDate } },
    unit: 'count/min',
    limit: 0,
    ascending: true,
  });
  console.log(`${TAG} readHeartRate samples=${samples.length}`);

  if (!samples.length) return null;
  const readings = samples.map(s => ({ time: s.startDate.toISOString(), bpm: Math.round(s.quantity) }));
  return { readings };
}

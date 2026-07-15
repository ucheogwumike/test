import {
  initialize,
  readRecords,
  getSdkStatus,
  SdkAvailabilityStatus,
  getGrantedPermissions,
  requestPermission,
  revokeAllPermissions,
} from 'react-native-health-connect';
import type { HRVData, StepsData, SleepData, HeartRateData, SleepStageMinutes } from '../types/api';

const HEALTH_CONNECT_PERMISSIONS = [
  { accessType: 'read' as const, recordType: 'Steps' as const },
  { accessType: 'read' as const, recordType: 'SleepSession' as const },
  { accessType: 'read' as const, recordType: 'HeartRate' as const },
  { accessType: 'read' as const, recordType: 'HeartRateVariabilityRmssd' as const },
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
  const granted = await getGrantedPermissions();
  console.log(`${TAG} granted permissions:`, JSON.stringify(granted));
  // Evaluates complete permission records strictly matching required scopes
  return granted.some(p => p.recordType === 'Steps' || p.recordType === 'SleepSession');
}

export async function requestPermissions(): Promise<void> {
  if (!(await ensureInitialized())) return;
  const result = await requestPermission(HEALTH_CONNECT_PERMISSIONS);
  console.log(`${TAG} requestPermission() -> `, JSON.stringify(result));
}

export async function revokePermissions(): Promise<void> { 
  await revokeAllPermissions(); 
} 

/**
 * Builds resilient date bounds mapping precisely to the user's local day sequence
 */
function getLocalDayBounds(dateString: string) {
  const start = new Date(dateString);
  start.setHours(0,0,0,0);
  const end = new Date(dateString);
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
  console.log(`${TAG} readHRV range=${startTime} -> ${endTime}`);

  const { records } = await readRecords('HeartRateVariabilityRmssd', {
    timeRangeFilter: { operator: 'between', startTime, endTime },
  });
  console.log(`${TAG} readHRV records=${records?.length ?? 0}`, JSON.stringify(records));

  if (!records || !records.length) return null;
  const avg = records.reduce((s, r) => s + r.heartRateVariabilityMillis, 0) / records.length;
  const result = { date, value: Math.round(avg) };
  console.log(`${TAG} readHRV result=`, JSON.stringify(result));
  return result;
}

export async function readSteps(days: number = 7): Promise<StepsData | null> {
  if (!(await ensureInitialized())) return null;
  // "Today" (days <= 1) → the local calendar day, midnight→23:59:59.999 in the
  // device's time zone; multi-day history → midnight-anchored range.
  const { startTime, endTime } = days <= 1 ? getLocalDayBounds(new Date().toISOString()) : rangeFor(days);
  console.log(`${TAG} readSteps range=${startTime} -> ${endTime}`);

  const { records } = await readRecords('Steps', {
    timeRangeFilter: { operator: 'between', startTime, endTime },
  });
  console.log(`${TAG} readSteps records=${records?.length ?? 0}`, JSON.stringify(records));

  if (!records || !records.length) return null;
  const total = records.reduce((s, r) => s + r.count, 0);
  const result = { days, total_steps: total, daily: [] };
  console.log(`${TAG} readSteps result=`, JSON.stringify(result));
  return result;
}

const STAGE_KEY: Record<number, keyof SleepStageMinutes> = { 
  1: 'awake', 2: 'sleep', 3: 'out_of_bed', 4: 'light', 5: 'deep', 6: 'rem', 
}; 

export async function readSleep(days: number = 1): Promise<SleepData | null> {
  if (!(await ensureInitialized())) return null;
  // "Last night" (days <= 1) → rolling last 24h; multi-day history → midnight-anchored.
  const { startTime, endTime } = days <= 1 ? rollingRange(24) : rangeFor(days);
  console.log(`${TAG} readSleep range=${startTime} -> ${endTime}`);

  const { records } = await readRecords('SleepSession', {
    timeRangeFilter: { operator: 'between', startTime, endTime },
  });
  console.log(`${TAG} readSleep records=${records?.length ?? 0}`, JSON.stringify(records));

  if (!records || !records.length) return null;

  let totalMinutes = 0; 
  const stage_minutes: SleepStageMinutes = { awake: 0, sleep: 0, out_of_bed: 0, light: 0, deep: 0, rem: 0 }; 

  for (const session of records) { 
    totalMinutes += (new Date(session.endTime).getTime() - new Date(session.startTime).getTime()) / 60_000; 
    
    // Defensive check: handle embedded stages or cross-query standalone SleepStage records if empty
    const stages = session.stages ?? [];
    for (const stage of stages) { 
      const key = STAGE_KEY[stage.stage]; 
      if (key) { 
        stage_minutes[key] += (new Date(stage.endTime).getTime() - new Date(stage.startTime).getTime()) / 60_000; 
      } 
    } 
  } 

  const result = {
    days,
    total_sleep_minutes: Math.round(totalMinutes),
    stage_minutes,
    segments_count: records.length,
    sources_found: 1,
  };
  console.log(`${TAG} readSleep result=`, JSON.stringify(result));
  return result;
}

export async function readHeartRate(hours: number = 24): Promise<HeartRateData | null> {
  if (!(await ensureInitialized())) return null;
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3_600_000);
  console.log(`${TAG} readHeartRate range=${start.toISOString()} -> ${end.toISOString()}`);

  const { records } = await readRecords('HeartRate', {
    timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
    pageSize: 1000 // Prevents large data sizes from blocking the JS bridge threads
  });
  console.log(`${TAG} readHeartRate records=${records?.length ?? 0}`, JSON.stringify(records));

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

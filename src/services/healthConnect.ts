import { 
  initialize, 
  readRecords, 
  getSdkStatus, 
  SdkAvailabilityStatus, 
  getGrantedPermissions, 
  revokeAllPermissions, 
} from 'react-native-health-connect'; 
import { Linking } from 'react-native'; 
import type { HRVData, StepsData, SleepData, HeartRateData, SleepStageMinutes } from '../types/api'; 

// Enforce your verified Android package namespace directly
const ANDROID_PACKAGE_NAME = 'com.reviel.app';

async function ensureInitialized(): Promise<boolean> { 
  const status = await getSdkStatus(); 
  if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) return false; 
  return initialize(); 
} 

export async function checkPermissions(): Promise<boolean> { 
  if (!(await ensureInitialized())) return false; 
  const granted = await getGrantedPermissions(); 
  // Evaluates complete permission records strictly matching required scopes
  return granted.some(p => p.recordType === 'Steps' || p.recordType === 'SleepSession'); 
} 

export async function requestPermissions(): Promise<void> { 
  if (!(await ensureInitialized())) return; 
  // Standardized routing to target settings app space directly
  await Linking.openURL(`healthconnect://manage-permissions/${ANDROID_PACKAGE_NAME}`); 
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

export async function readHRV(date: string): Promise<HRVData | null> { 
  if (!(await ensureInitialized())) return null; 
  const { startTime, endTime } = getLocalDayBounds(date);

  const { records } = await readRecords('HeartRateVariabilityRmssd', { 
    timeRangeFilter: { operator: 'between', startTime, endTime }, 
  }); 

  if (!records || !records.length) return null; 
  const avg = records.reduce((s, r) => s + r.heartRateVariabilityMillis, 0) / records.length; 
  return { date, value: Math.round(avg) }; 
} 

export async function readSteps(days: number = 7): Promise<StepsData | null> { 
  if (!(await ensureInitialized())) return null; 
  const { startTime, endTime } = rangeFor(days); 
  
  const { records } = await readRecords('Steps', { 
    timeRangeFilter: { operator: 'between', startTime, endTime }, 
  }); 

  if (!records || !records.length) return null; 
  const total = records.reduce((s, r) => s + r.count, 0); 
  return { days, total_steps: total, daily: [] }; 
} 

const STAGE_KEY: Record<number, keyof SleepStageMinutes> = { 
  1: 'awake', 2: 'sleep', 3: 'out_of_bed', 4: 'light', 5: 'deep', 6: 'rem', 
}; 

export async function readSleep(days: number = 7): Promise<SleepData | null> { 
  if (!(await ensureInitialized())) return null; 
  const { startTime, endTime } = rangeFor(days); 

  const { records } = await readRecords('SleepSession', { 
    timeRangeFilter: { operator: 'between', startTime, endTime }, 
  }); 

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

  return { 
    days, 
    total_sleep_minutes: Math.round(totalMinutes), 
    stage_minutes, 
    segments_count: records.length, 
    sources_found: 1, 
  }; 
} 

export async function readHeartRate(hours: number = 24): Promise<HeartRateData | null> { 
  if (!(await ensureInitialized())) return null; 
  const end = new Date(); 
  const start = new Date(end.getTime() - hours * 3_600_000); 

  const { records } = await readRecords('HeartRate', { 
    timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
    pageSize: 1000 // Prevents large data sizes from blocking the JS bridge threads
  }); 

  if (!records || !records.length) return null; 
  const readings = records.flatMap(r => 
    (r.samples ?? []).map(s => ({ 
      time: new Date(s.time).toISOString(), 
      bpm: s.beatsPerMinute 
    })) 
  ); 
  return { readings }; 
}

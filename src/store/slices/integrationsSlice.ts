import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  googleHealthApi,
  spotifyApi,
  calendarApi,
  appleCalendarApi,
  outlookCalendarApi,
  calendarsAggregatorApi,
  itunesApi,
  youtubeMusicApi,
  weatherApi,
  notificationsApi,
} from '../../api/account';
import * as healthConnect from '../../services/healthConnect';
import * as healthKit from '../../services/healthKit';
import * as appleCalendar from '../../services/appleCalendar';
import { syncIntegrationMeta } from './authSlice';
import { addLocalDays, localDateKey } from '../../utils/dates';
import { capture } from '../../lib/analytics/posthog';
import {
  calendarApiFor,
  calendarAccountsApiFor,
  availableCalendarSources,
} from '../../lib/calendarSources';
import type { CalendarSource, MultiAccountCalendarSource, CalendarAccount } from '../../lib/calendarSources';
import type {
  HRVData,
  HeartRateData,
  StepsData,
  SleepData,
  SleepDay,
  RestingHRDay,
  StepDayCurve,
  Meeting,
  WorkDetails,
  MeetingDensity,
  WeatherData,
  SpotifyListeningData,
  AppleMusicListeningData,
} from '../../types/api';

const HEALTH_SOURCE_KEY = 'reviel_health_source';
export type HealthSource = 'api' | 'health_connect' | 'healthkit';

// Apple Music's native module (modules/apple-music) is iOS-only — requiring it
// statically at module load time would crash Android (expo-module.config.json
// scopes it to platforms: ["ios"], so the module simply doesn't exist there).
// Lazy + defensive, same pattern as src/lib/music/playback.ts's requireNative().
function requireAppleMusicNative(): typeof import('../../../modules/apple-music/src') | null {
  if (Platform.OS !== 'ios') return null;
  try {
    return require('../../../modules/apple-music/src');
  } catch {
    return null;
  }
}

export type { CalendarSource, CalendarAccount };

// ─── State ────────────────────────────────────────────────────────────────────

interface ServiceState {
  connected: boolean;
  isLoading: boolean;
  error: string | null;
}

interface IntegrationsState {
  googleHealth: ServiceState & {
    hrv: HRVData | null;
    heartRate: HeartRateData | null;
    steps: StepsData | null;
    todaySteps: StepsData | null;
    sleep: SleepData | null;
    // Longer-window aggregate ("your usual") and per-day HRV — used by Patterns
    // for real baselines; kept separate so they never clobber `sleep`/`hrv`.
    sleepBaseline: SleepData | null;
    hrvHistory: HRVData[];
    // Per-day series read straight from Apple Health / Health Connect. Empty
    // for the Fitbit-API source, which has no per-day endpoint yet.
    restingHRHistory: RestingHRDay[];
    sleepDaily: SleepDay[];
    stepCurve: StepDayCurve[];
    source: HealthSource | null;
    // Health Connect writers seen on-device, and the one pinned as source of truth.
    dataOrigins: string[];
    primaryOrigin: string | null;
  };
  spotify: ServiceState & {
    listening: SpotifyListeningData | null;
  };
  calendar: ServiceState & {
    meetings: Meeting[];
    todayMeetings: Meeting[];
    workDetails: WorkDetails | null;
    meetingDensity: MeetingDensity | null;
    afterHours: Meeting[];
    todayAfterHours: Meeting[];
    sources: CalendarSource[];
    // Per-account detail (email, connected_at) for the multi-account providers —
    // populated on demand by fetchCalendarAccounts, not on every status check.
    accounts: Record<MultiAccountCalendarSource, CalendarAccount[]>;
  };
  itunes: ServiceState & {
    developerToken: string | null;
    listening: AppleMusicListeningData | null;
  };
  youtubeMusic: ServiceState & {
    channelTitle: string | null;
  };
  weather: {
    current: WeatherData | null;
    cached: WeatherData | null;
    isLoading: boolean;
    error: string | null;
  };
}

const serviceBase = (): ServiceState => ({
  connected: false,
  isLoading: false,
  error: null,
});

const initialState: IntegrationsState = {
  googleHealth: { ...serviceBase(), hrv: null, heartRate: null, steps: null, todaySteps: null, sleep: null, sleepBaseline: null, hrvHistory: [], restingHRHistory: [], sleepDaily: [], stepCurve: [], source: null, dataOrigins: [], primaryOrigin: null },
  spotify:      { ...serviceBase(), listening: null },
  calendar:     { ...serviceBase(), meetings: [], todayMeetings: [], workDetails: null, meetingDensity: null, afterHours: [], todayAfterHours: [], sources: [], accounts: { api: [], outlook_calendar: [] } },
  itunes:       { ...serviceBase(), developerToken: null, listening: null },
  youtubeMusic: { ...serviceBase(), channelTitle: null },
  weather:      { current: null, cached: null, isLoading: false, error: null },
};

// ─── Google Health thunks ─────────────────────────────────────────────────────

export const fetchGoogleHealthStatus = createAsyncThunk<{ connected: boolean; source: HealthSource | null }>(
  'integrations/googleHealth/status',
  async (_, { getState, rejectWithValue }) => {
    try {
      let source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
      if (!source) {
        const stored = await AsyncStorage.getItem(HEALTH_SOURCE_KEY);
        source = (stored as HealthSource) ?? null;
      }
      // Health Connect doesn't exist on iOS — a 'health_connect' value can only be
      // stale state left over from before this device's build supported iOS Health.
      if (Platform.OS === 'ios' && source === 'health_connect') source = null;
      if (!source) return { connected: false, source: null };

      if (source === 'health_connect') {
        const connected = await healthConnect.checkPermissions();
        return { connected, source };
      }

      if (source === 'healthkit') {
        const connected = await healthKit.checkPermissions();
        return { connected, source };
      }

      // source === 'api'
      const { data } = await googleHealthApi.getStatus();
      const connected = (data.data as any)?.is_connected ?? false;
      return { connected, source };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectGoogleHealth = createAsyncThunk(
  'integrations/googleHealth/disconnect',
  async (_, { getState, dispatch }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    await AsyncStorage.removeItem(HEALTH_SOURCE_KEY);
    await healthConnect.setPrimaryOrigin(null);
    if (source === 'api') {
      try { await googleHealthApi.disconnect(); } catch {}
    } else if (source === 'health_connect') {
      try { await healthConnect.revokePermissions(); } catch {}
    } else if (source === 'healthkit') {
      try { await healthKit.revokePermissions(); } catch {}
    }
    notificationsApi.trigger('integration_disconnected', 'health').catch(() => {});
    dispatch(syncIntegrationMeta({ health: { connected: false, source: null } }));
  },
);

export const fetchHRV = createAsyncThunk<HRVData, { date: string }>(
  'integrations/googleHealth/hrv',
  async ({ date }, { getState, rejectWithValue }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'health_connect') {
        const result = await healthConnect.readHRV(date);
        if (!result) return rejectWithValue('No HRV data');
        return result;
      }
      if (source === 'healthkit') {
        const result = await healthKit.readHRV(date);
        if (!result) return rejectWithValue('No HRV data');
        return result;
      }
      // api
      const { data } = await googleHealthApi.getHRV(date);
      const raw = data.data as any;
      if (raw?.avg_hrv_rmssd_ms == null) return rejectWithValue('No HRV data');
      return { date: raw.date as string, value: raw.avg_hrv_rmssd_ms as number };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchRecentHeartRate = createAsyncThunk<HeartRateData, { hours?: number }>(
  'integrations/googleHealth/heartRate',
  async ({ hours }, { getState, rejectWithValue }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'health_connect') {
        const result = await healthConnect.readHeartRate(hours ?? 24);
        if (!result) return rejectWithValue('No heart rate data');
        return result;
      }
      if (source === 'healthkit') {
        const result = await healthKit.readHeartRate(hours ?? 24);
        if (!result) return rejectWithValue('No heart rate data');
        return result;
      }
      // api
      const { data } = await googleHealthApi.getRecentHeartRate(hours);
      const raw = data.data as unknown as Record<string, { avg_heart_rate_bpm: number | null }>;
      const readings = Object.values(raw)
        .filter(h => h.avg_heart_rate_bpm !== null)
        .map(h => ({ time: '', bpm: h.avg_heart_rate_bpm! }));
      return { readings };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchSteps = createAsyncThunk<StepsData, { days?: number }>(
  'integrations/googleHealth/steps',
  async ({ days }, { getState, rejectWithValue }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'health_connect') {
        const result = await healthConnect.readSteps(days ?? 7);
        if (!result) return rejectWithValue('No steps data');
        return result;
      }
      if (source === 'healthkit') {
        const result = await healthKit.readSteps(days ?? 7);
        if (!result) return rejectWithValue('No steps data');
        return result;
      }
      // api
      const { data } = await googleHealthApi.getSteps(days);
      return data.data as unknown as StepsData;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchTodaySteps = createAsyncThunk<StepsData>(
  'integrations/googleHealth/todaySteps',
  async (_, { getState, rejectWithValue }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'health_connect') {
        const result = await healthConnect.readSteps(1);
        if (!result) return rejectWithValue('No steps data');
        return result;
      }
      if (source === 'healthkit') {
        const result = await healthKit.readSteps(1);
        if (!result) return rejectWithValue('No steps data');
        return result;
      }
      // api
      const { data } = await googleHealthApi.getSteps(1);
      return data.data as unknown as StepsData;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchSleep = createAsyncThunk<SleepData, { days?: number }>(
  'integrations/googleHealth/sleep',
  async ({ days }, { getState, rejectWithValue }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'health_connect') {
        const result = await healthConnect.readSleep(days ?? 1);
        if (!result) return rejectWithValue('No sleep data');
        return result;
      }
      if (source === 'healthkit') {
        const result = await healthKit.readSleep(days ?? 1);
        if (!result) return rejectWithValue('No sleep data');
        return result;
      }
      // api
      const { data } = await googleHealthApi.getSleep(days);
      return data.data as unknown as SleepData;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// Multi-night aggregate used as "your usual" for last night's sleep. Same
// per-source read as fetchSleep, stored separately so it can't overwrite it.
export const fetchSleepBaseline = createAsyncThunk<SleepData, { days: number }>(
  'integrations/googleHealth/sleepBaseline',
  async ({ days }, { getState, rejectWithValue }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'health_connect') {
        const result = await healthConnect.readSleep(days);
        if (!result) return rejectWithValue('No sleep data');
        return result;
      }
      if (source === 'healthkit') {
        const result = await healthKit.readSleep(days);
        if (!result) return rejectWithValue('No sleep data');
        return result;
      }
      const { data } = await googleHealthApi.getSleep(days);
      return data.data as unknown as SleepData;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// One HRV reading per day for the last `days` days (oldest first), skipping
// days with no data. Powers the Patterns HRV trend and its real baseline.
// Apple Health / Health Connect answer with a single range query; only the
// Fitbit-API source still needs one request per day until the backend grows a
// range endpoint.
export const fetchHRVHistory = createAsyncThunk<HRVData[], { days: number }>(
  'integrations/googleHealth/hrvHistory',
  async ({ days }, { getState }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    if (source === 'health_connect') return healthConnect.readHRVDaily(days);
    if (source === 'healthkit') return healthKit.readHRVDaily(days);

    const dates = Array.from({ length: days }, (_, i) => localDateKey(addLocalDays(new Date(), -(days - 1 - i))));
    const readOne = async (date: string): Promise<HRVData | null> => {
      const { data } = await googleHealthApi.getHRV(date);
      const raw = data.data as any;
      if (raw?.avg_hrv_rmssd_ms == null) return null;
      return { date: (raw.date as string) ?? date, value: raw.avg_hrv_rmssd_ms as number };
    };
    const settled = await Promise.allSettled(dates.map(readOne));
    return settled.flatMap(r => (r.status === 'fulfilled' && r.value ? [r.value] : []));
  },
);

// True resting heart rate per day (not a 24h average). Apple Health and Health
// Connect only — the Fitbit-API source has no per-day endpoint, so it stays empty.
export const fetchRestingHRHistory = createAsyncThunk<RestingHRDay[], { days: number }>(
  'integrations/googleHealth/restingHRHistory',
  async ({ days }, { getState }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'healthkit') {
        await healthKit.ensureRestingHeartRateAccess();
        return await healthKit.readRestingHeartRateDaily(days);
      }
      if (source === 'health_connect') return await healthConnect.readRestingHeartRateDaily(days);
    } catch (e) {
      console.log('[Patterns] resting HR read failed', e);
    }
    return [];
  },
);

// Per-night sleep for the last `days` days (Apple Health / Health Connect only).
export const fetchSleepDaily = createAsyncThunk<SleepDay[], { days: number }>(
  'integrations/googleHealth/sleepDaily',
  async ({ days }, { getState }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'healthkit') return await healthKit.readSleepDaily(days);
      if (source === 'health_connect') return await healthConnect.readSleepDaily(days);
    } catch (e) {
      console.log('[Patterns] sleep history read failed', e);
    }
    return [];
  },
);

// Previous days' steps at this same time of day, plus full-day totals
// (Apple Health / Health Connect only).
export const fetchStepCurve = createAsyncThunk<StepDayCurve[], { days: number }>(
  'integrations/googleHealth/stepCurve',
  async ({ days }, { getState }) => {
    const source = (getState() as any).integrations.googleHealth.source as HealthSource | null;
    try {
      if (source === 'healthkit') return await healthKit.readStepCurve(days);
      if (source === 'health_connect') return await healthConnect.readStepCurve(days);
    } catch (e) {
      console.log('[Patterns] step curve read failed', e);
    }
    return [];
  },
);

// Lists the Health Connect writers present on-device plus the currently pinned
// source of truth, and suggests one (highest-volume) for first-time setup.
export const fetchHealthDataOrigins = createAsyncThunk<
  { origins: string[]; primary: string | null; suggested: string | null }
>(
  'integrations/googleHealth/dataOrigins',
  async (_, { rejectWithValue }) => {
    try {
      const [origins, primary, suggested] = await Promise.all([
        healthConnect.listDataOrigins(),
        healthConnect.getPrimaryOrigin(),
        healthConnect.detectPrimaryOrigin(),
      ]);
      return { origins, primary, suggested };
    } catch (e: any) {
      return rejectWithValue(e?.message ?? 'Failed to list data sources');
    }
  },
);

// Pins (or clears, with null) the primary Health Connect source. Once pinned,
// every read is scoped to it; cleared, Health Connect reconciles across sources.
export const setHealthPrimaryOrigin = createAsyncThunk<string | null, string | null>(
  'integrations/googleHealth/setPrimaryOrigin',
  async (pkg) => {
    await healthConnect.setPrimaryOrigin(pkg);
    return pkg;
  },
);

// ─── Spotify thunks ───────────────────────────────────────────────────────────

export const fetchSpotifyStatus = createAsyncThunk(
  'integrations/spotify/status',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await spotifyApi.getStatus();
      console.log('[Spotify] status response:', JSON.stringify(data, null, 2));
      return (data.data as any)?.is_connected ?? false;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectSpotify = createAsyncThunk(
  'integrations/spotify/disconnect',
  async (_, { rejectWithValue, dispatch }) => {
    try {
      await spotifyApi.disconnect();
      notificationsApi.trigger('integration_disconnected', 'spotify').catch(() => {});
      dispatch(syncIntegrationMeta({ spotify: { connected: false } }));
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchSpotifyListening = createAsyncThunk<SpotifyListeningData>(
  'integrations/spotify/listening',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await spotifyApi.getListeningData();
      console.log('[DEBUG-LISTENING]', JSON.stringify(data));
      return data.data as SpotifyListeningData;
    } catch (e: any) {
      console.log('[DEBUG-LISTENING] error', JSON.stringify(e?.response?.data ?? e?.message ?? e));
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── Calendar thunks ──────────────────────────────────────────────────────────

// Apple Calendar has no OAuth/backend-side sync — the client re-reads
// on-device events and pushes them before every backend read, so the
// analytics below (meetings, density, after-hours) reflect what's actually
// on the phone. `null` means permission isn't granted; skip rather than wipe
// whatever was synced previously.
async function syncAppleCalendarEvents(): Promise<void> {
  const events = await appleCalendar.readEvents();
  if (events === null) return;
  await appleCalendarApi.sync(events);
}

function getCalendarSources(getState: () => unknown): CalendarSource[] {
  return (getState() as any).integrations.calendar.sources as CalendarSource[];
}

export const fetchCalendarStatus = createAsyncThunk<{ connected: boolean; sources: CalendarSource[] }>(
  'integrations/calendar/status',
  async (_, { rejectWithValue }) => {
    try {
      const candidates = availableCalendarSources(Platform.OS);
      const results = await Promise.allSettled(
        candidates.map(async (source) => {
          const { data } = await calendarApiFor(source).getStatus();
          return { source, connected: (data.data as any)?.is_connected ?? false };
        }),
      );
      const sources = results
        .filter((r): r is PromiseFulfilledResult<{ source: CalendarSource; connected: boolean }> =>
          r.status === 'fulfilled' && r.value.connected)
        .map(r => r.value.source);

      return { connected: sources.length > 0, sources };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectCalendar = createAsyncThunk<CalendarSource, { source: CalendarSource }>(
  'integrations/calendar/disconnect',
  async ({ source }, { getState, rejectWithValue, dispatch }) => {
    try {
      await calendarApiFor(source).disconnect();
      const remaining = getCalendarSources(getState).filter(s => s !== source);
      notificationsApi.trigger('integration_disconnected', 'calendar').catch(() => {});
      dispatch(syncIntegrationMeta({ calendar: { connected: remaining.length > 0, sources: remaining } }));
      return source;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchCalendarAccounts = createAsyncThunk<Record<MultiAccountCalendarSource, CalendarAccount[]>>(
  'integrations/calendar/accounts',
  async (_, { rejectWithValue }) => {
    try {
      // BaseCalendarHandler.get_status() IS the accounts listing — there's no
      // separate /accounts route.
      const [google, outlook] = await Promise.allSettled([
        calendarApi.getStatus(),
        outlookCalendarApi.getStatus(),
      ]);
      return {
        api: google.status === 'fulfilled' ? (google.value.data.data?.accounts ?? []) : [],
        outlook_calendar: outlook.status === 'fulfilled' ? (outlook.value.data.data?.accounts ?? []) : [],
      };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectCalendarAccount = createAsyncThunk<
  { source: MultiAccountCalendarSource; accountId: string },
  { source: MultiAccountCalendarSource; accountId: string }
>(
  'integrations/calendar/disconnectAccount',
  async ({ source, accountId }, { getState, rejectWithValue, dispatch }) => {
    try {
      await calendarAccountsApiFor(source).disconnect(accountId);
      notificationsApi.trigger('integration_disconnected', 'calendar').catch(() => {});
      // Re-sync the coarse `sources` mirror in case that was this provider's
      // last remaining account.
      const existingAccounts = (getState() as any).integrations.calendar.accounts[source] as CalendarAccount[];
      const stillHasAccount = existingAccounts.some(a => a.account_id !== accountId);
      if (!stillHasAccount) {
        const remaining = getCalendarSources(getState).filter(s => s !== source);
        dispatch(syncIntegrationMeta({ calendar: { connected: remaining.length > 0, sources: remaining } }));
      }
      return { source, accountId };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchMeetings = createAsyncThunk<Meeting[], { start_date: string; end_date: string }>(
  'integrations/calendar/meetings',
  async ({ start_date, end_date }, { getState, rejectWithValue }) => {
    try {
      const sources = getCalendarSources(getState);
      if (sources.length === 0) return [];
      if (sources.includes('apple_calendar')) await syncAppleCalendarEvents();
      const { data } = await calendarsAggregatorApi.getMeetings(start_date, end_date);
      return (data.data as any)?.events ?? [];
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchTodayMeetings = createAsyncThunk<Meeting[]>(
  'integrations/calendar/todayMeetings',
  async (_, { getState, rejectWithValue }) => {
    try {
      const sources = getCalendarSources(getState);
      if (sources.length === 0) return [];
      if (sources.includes('apple_calendar')) await syncAppleCalendarEvents();
      const today = new Date().toISOString().split('T')[0];
      const { data } = await calendarsAggregatorApi.getMeetings(today, today);
      return (data.data as any)?.events ?? [];
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchMeetingDensity = createAsyncThunk<MeetingDensity, { date: string }>(
  'integrations/calendar/meetingDensity',
  async ({ date }, { getState, rejectWithValue }) => {
    try {
      const sources = getCalendarSources(getState);
      const empty: MeetingDensity = {
        date, total_meeting_count: 0, total_duration_minutes: 0,
        after_hours_meeting_count: 0, after_hours_duration_minutes: 0, hourly_meeting_counts: {},
      };
      if (sources.length === 0) return empty;
      if (sources.includes('apple_calendar')) await syncAppleCalendarEvents();
      const { data } = await calendarsAggregatorApi.getMeetingDensity(date);
      return (data.data as unknown as MeetingDensity) ?? empty;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);


export const saveWorkDetails = createAsyncThunk<void, WorkDetails>(
  'integrations/calendar/saveWorkDetails',
  async (payload, { getState, rejectWithValue }) => {
    try {
      const sources = getCalendarSources(getState);
      await Promise.all(sources.map(source => calendarApiFor(source).saveWorkDetails(payload)));
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchWorkDetails = createAsyncThunk<WorkDetails>(
  'integrations/calendar/workDetails',
  async (_, { getState, rejectWithValue }) => {
    try {
      const sources = getCalendarSources(getState);
      const results = await Promise.allSettled(sources.map(source => calendarApiFor(source).getWorkDetails()));
      const first = results.find((r): r is PromiseFulfilledResult<any> =>
        r.status === 'fulfilled' && !!r.value.data.data?.work_details);
      if (!first) return rejectWithValue('Failed');
      return first.value.data.data!.work_details;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchAfterHours = createAsyncThunk<Meeting[], { start_date: string; end_date: string }>(
  'integrations/calendar/afterHours',
  async ({ start_date, end_date }, { getState, rejectWithValue }) => {
    try {
      const sources = getCalendarSources(getState);
      if (sources.length === 0) return [];
      if (sources.includes('apple_calendar')) await syncAppleCalendarEvents();
      const { data } = await calendarsAggregatorApi.getAfterHours(start_date, end_date);
      return (data.data as any)?.after_hours_meetings ?? [];
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchTodayAfterHours = createAsyncThunk<Meeting[]>(
  'integrations/calendar/todayAfterHours',
  async (_, { getState, rejectWithValue }) => {
    try {
      const sources = getCalendarSources(getState);
      if (sources.length === 0) return [];
      if (sources.includes('apple_calendar')) await syncAppleCalendarEvents();
      // The after-hours endpoint treats a same-day start/end range as an
      // empty window, so widen it to [today, tomorrow] and filter client-side.
      const now = new Date();
      const today = now.toISOString().split('T')[0];
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const { data } = await calendarsAggregatorApi.getAfterHours(today, tomorrow);
      const meetings = (data.data as any)?.after_hours_meetings ?? [];
      return (meetings as Meeting[]).filter(m => m.start?.startsWith(today));
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── iTunes thunks ────────────────────────────────────────────────────────────

export const fetchItunesStatus = createAsyncThunk(
  'integrations/itunes/status',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await itunesApi.getStatus();
      return (data.data as any)?.is_connected ?? false;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchItunesDeveloperToken = createAsyncThunk<string>(
  'integrations/itunes/developerToken',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await itunesApi.getDeveloperToken();
      return data.data!.developer_token;
    } catch (e: any) {
      // Logged in full for backend tickets — this endpoint's errors (e.g.
      // "Apple Music credentials not configured") originate server-side.
      console.error('[Reviel][music] GET /v2/connect/itunes/developer-token failed', {
        url: e.config?.url,
        status: e.response?.status,
        data: e.response?.data,
        message: e.message,
      });
      console.log('[Reviel][music] developer-token response:', JSON.stringify(e.response?.data));
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const connectItunes = createAsyncThunk<void, { user_token: string }>(
  'integrations/itunes/connect',
  async ({ user_token }, { rejectWithValue, dispatch }) => {
    try {
      await itunesApi.connect(user_token);
      dispatch(syncIntegrationMeta({ itunes: { connected: true } }));
    } catch (e: any) {
      console.error('[Reviel][music] POST /v2/connect/itunes/connect failed', {
        url: e.config?.url,
        status: e.response?.status,
        data: e.response?.data,
        message: e.message,
      });
      console.log('[Reviel][music] itunes/connect response:', JSON.stringify(e.response?.data));
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectItunes = createAsyncThunk(
  'integrations/itunes/disconnect',
  async (_, { rejectWithValue, dispatch }) => {
    try {
      await itunesApi.disconnect();
      dispatch(syncIntegrationMeta({ itunes: { connected: false } }));
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchItunesListening = createAsyncThunk<AppleMusicListeningData>(
  'integrations/itunes/listening',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await itunesApi.getListeningData();
      return data.data as AppleMusicListeningData;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// Orchestrates the full Apple Music connect flow — request MusicKit
// authorization, fetch the backend's developer token, trade it for a user
// token on-device (SKCloudServiceController, modules/apple-music), then hand
// that user token to the backend (connectItunes). iOS only.
export const connectAppleMusic = createAsyncThunk(
  'integrations/itunes/connectAppleMusic',
  async (_, { dispatch, rejectWithValue }) => {
    const native = requireAppleMusicNative();
    if (!native) return rejectWithValue('Apple Music is only available on iOS');
    try {
      const authorized = await native.requestAuthorization();
      if (!authorized) return rejectWithValue('Apple Music access was not granted');

      const devTokenResult = await dispatch(fetchItunesDeveloperToken());
      if (fetchItunesDeveloperToken.rejected.match(devTokenResult)) {
        return rejectWithValue(devTokenResult.payload as string);
      }
      const developerToken = devTokenResult.payload as string;

      const userToken = await native.requestUserToken(developerToken);
      const connectResult = await dispatch(connectItunes({ user_token: userToken }));
      if (connectItunes.rejected.match(connectResult)) {
        return rejectWithValue(connectResult.payload as string);
      }
      // No 'apple_music' tag in notificationsApi.trigger's integration enum yet
      // (calendar | health | spotify) — omitting rather than mislabeling it.
      notificationsApi.trigger('integration_connected').catch(() => {});
    } catch (e: any) {
      return rejectWithValue(e?.message ?? 'Failed to connect Apple Music');
    }
  },
);

// ─── YouTube Music thunks ─────────────────────────────────────────────────────
// Google OAuth, same Linking-based pattern as Calendar/Health's 'api' source —
// no native module needed. No listening-history API (see youtubeMusicApi's
// comment in account.ts): numbers only ever arrive via the shared
// POST /music/sync the on-device engine already pushes to.

export const fetchYoutubeMusicStatus = createAsyncThunk<{ connected: boolean; channelTitle: string | null }>(
  'integrations/youtubeMusic/status',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await youtubeMusicApi.getStatus();
      return {
        connected: data.data?.is_connected ?? false,
        channelTitle: data.data?.channel_title ?? null,
      };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const connectYoutubeMusic = createAsyncThunk(
  'integrations/youtubeMusic/connect',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await youtubeMusicApi.initiate();
      await Linking.openURL(data.data!.auth_url);
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to open YouTube Music auth');
    }
  },
);

export const disconnectYoutubeMusic = createAsyncThunk(
  'integrations/youtubeMusic/disconnect',
  async (_, { rejectWithValue, dispatch }) => {
    try {
      await youtubeMusicApi.disconnect();
      // No 'youtube_music' tag in notificationsApi.trigger's integration enum yet
      // (calendar | health | spotify) — omitting rather than mislabeling it.
      notificationsApi.trigger('integration_disconnected').catch(() => {});
      dispatch(syncIntegrationMeta({ youtube_music: { connected: false } }));
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── Weather thunks ───────────────────────────────────────────────────────────

export const fetchCurrentWeather = createAsyncThunk<WeatherData, { lat: number; lon: number }>(
  'integrations/weather/current',
  async ({ lat, lon }, { rejectWithValue }) => {
    try {
      const { data } = await weatherApi.getCurrent(lat, lon);
      console.log('[Weather] current response:', JSON.stringify(data, null, 2));
      return data.data!;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchCachedWeather = createAsyncThunk<WeatherData>(
  'integrations/weather/cached',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await weatherApi.getCached();
      console.log('[Weather] cached response:', JSON.stringify(data, null, 2));
      return data.data!;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── Integration OAuth thunks ─────────────────────────────────────────────────

export const connectGoogleHealth = createAsyncThunk<void, { source: HealthSource }>(
  'integrations/googleHealth/connect',
  async ({ source }, { rejectWithValue, dispatch }) => {
    try {
      await AsyncStorage.setItem(HEALTH_SOURCE_KEY, source);
      if (source === 'api') {
        // Connected confirmation fires later, from the OAuth deep-link callback
        // (see navigation/index.tsx parseIntegrationUrl) — opening the auth URL
        // here isn't a completed connection yet.
        const { data } = await googleHealthApi.getAuthUrl('reviel://integrations/callback?service=health');
        await Linking.openURL(data.data!.auth_url);
      } else if (source === 'health_connect') {
        // Health Connect has no OAuth redirect — permissions granted here IS
        // the completed connection, so fire the confirmation immediately.
        capture('health_permission_prompted', { provider: 'health_connect' });
        await healthConnect.requestPermissions();
        console.log('Health Connect permissions granted');
        capture('health_permission_result', { provider: 'health_connect', granted: true });
        notificationsApi.trigger('integration_connected', 'health').catch(() => {});
        dispatch(syncIntegrationMeta({ health: { connected: true, source: 'health_connect' } }));
      } else {
        // HealthKit: same as Health Connect, no OAuth redirect — the system
        // permission sheet resolves here. Note this only tells us the user
        // answered it, not what they chose (HealthKit never exposes read grants),
        // so granted:true below only means "the sheet was answered", not "allowed".
        capture('health_permission_prompted', { provider: 'healthkit' });
        await healthKit.requestPermissions();
        console.log('HealthKit permissions requested');
        capture('health_permission_result', { provider: 'healthkit', granted: true });
        notificationsApi.trigger('integration_connected', 'health').catch(() => {});
        dispatch(syncIntegrationMeta({ health: { connected: true, source: 'healthkit' } }));
      }
    } catch (e: any) {
      if (source !== 'api') capture('health_permission_result', { provider: source, granted: false });
      return rejectWithValue(
        source === 'api'
          ? (e.response?.data?.message ?? 'Failed to open Google Health auth')
          : source === 'health_connect'
            ? 'Failed to request Health Connect permissions'
            : 'Failed to request Health access',
      );
    }
  },
);

export const connectCalendar = createAsyncThunk<void, { source: CalendarSource }>(
  'integrations/calendar/connect',
  async ({ source }, { getState, rejectWithValue, dispatch }) => {
    try {
      const existing = getCalendarSources(getState);
      const updated = existing.includes(source) ? existing : [...existing, source];

      if (source === 'apple_calendar') {
        // Connected confirmation fires immediately: EventKit's permission
        // sheet resolves inline, unlike the OAuth redirect below.
        const granted = await appleCalendar.requestPermissions();
        if (!granted) return rejectWithValue('Calendar access was not granted');
        const events = await appleCalendar.readEvents();
        await appleCalendarApi.sync(events ?? []);
        notificationsApi.trigger('integration_connected', 'calendar').catch(() => {});
        dispatch(syncIntegrationMeta({ calendar: { connected: true, sources: updated } }));
        return;
      }

      if (source === 'outlook_calendar') {
        const { data } = await outlookCalendarApi.getAuthUrl('reviel://integrations/callback?service=calendar');
        const authUrl = data.data?.auth_url;
        if (!authUrl) throw new Error(`Outlook calendar initiate returned no auth_url (data: ${JSON.stringify(data)})`);
        await Linking.openURL(authUrl);
        return;
      }

      // source === 'api': Connected confirmation fires later, from the OAuth
      // deep-link callback (see navigation/index.tsx parseIntegrationUrl).
      const { data } = await calendarApi.getAuthUrl('reviel://integrations/callback?service=calendar');
      await Linking.openURL(data.data!.auth_url);
    } catch (e: any) {
      return rejectWithValue(
        source === 'apple_calendar'
          ? 'Failed to sync Apple Calendar'
          : source === 'outlook_calendar'
            ? (e.response?.data?.message ?? 'Failed to open Outlook Calendar auth')
            : (e.response?.data?.message ?? 'Failed to open Calendar auth'),
      );
    }
  },
);

export const connectSpotify = createAsyncThunk(
  'integrations/spotify/connect',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await spotifyApi.initiate();
      console.log('[Spotify] auth_url:', data.data!.auth_url);
      await Linking.openURL(data.data!.auth_url);
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to open Spotify auth');
    }
  },
);

// ─── Slice ────────────────────────────────────────────────────────────────────

const integrationsSlice = createSlice({
  name: 'integrations',
  initialState,
  reducers: {
    clearIntegrationError: (
      state,
      action: PayloadAction<'googleHealth' | 'spotify' | 'calendar' | 'itunes' | 'youtubeMusic' | 'weather'>,
    ) => {
      state[action.payload].error = null;
    },
    setGoogleHealthSource: (state, action: PayloadAction<HealthSource | null>) => {
      state.googleHealth.source = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Google Health ──────────────────────────────────────────────────────
      .addCase(fetchGoogleHealthStatus.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchGoogleHealthStatus.fulfilled, (s, a) => {
        s.googleHealth.isLoading = false;
        s.googleHealth.connected = a.payload.connected;
        if (a.payload.source) s.googleHealth.source = a.payload.source;
      })
      .addCase(fetchGoogleHealthStatus.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(disconnectGoogleHealth.fulfilled, (s) => {
        s.googleHealth.connected = false;
        s.googleHealth.source = null;
        s.googleHealth.dataOrigins = [];
        s.googleHealth.primaryOrigin = null;
        s.googleHealth.sleepBaseline = null;
        s.googleHealth.hrvHistory = [];
        s.googleHealth.restingHRHistory = [];
        s.googleHealth.sleepDaily = [];
        s.googleHealth.stepCurve = [];
      })

      .addCase(fetchHealthDataOrigins.fulfilled, (s, a) => {
        s.googleHealth.dataOrigins = a.payload.origins;
        s.googleHealth.primaryOrigin = a.payload.primary;
      })
      .addCase(setHealthPrimaryOrigin.fulfilled, (s, a) => {
        s.googleHealth.primaryOrigin = a.payload;
      })

      .addCase(fetchHRV.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchHRV.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.hrv = a.payload; })
      .addCase(fetchHRV.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(fetchRecentHeartRate.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchRecentHeartRate.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.heartRate = a.payload; })
      .addCase(fetchRecentHeartRate.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(fetchSteps.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchSteps.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.steps = a.payload; })
      .addCase(fetchSteps.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(fetchTodaySteps.fulfilled, (s, a) => { s.googleHealth.todaySteps = a.payload; })
      .addCase(fetchTodaySteps.rejected,  (s) =>    { s.googleHealth.todaySteps = null; })

      .addCase(fetchSleep.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchSleep.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.sleep = a.payload; })
      .addCase(fetchSleep.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(fetchSleepBaseline.fulfilled, (s, a) => { s.googleHealth.sleepBaseline = a.payload; })
      .addCase(fetchSleepBaseline.rejected,  (s) =>    { s.googleHealth.sleepBaseline = null; })
      .addCase(fetchHRVHistory.fulfilled,    (s, a) => { s.googleHealth.hrvHistory = a.payload; })
      .addCase(fetchHRVHistory.rejected,     (s) =>    { s.googleHealth.hrvHistory = []; })
      .addCase(fetchRestingHRHistory.fulfilled, (s, a) => { s.googleHealth.restingHRHistory = a.payload; })
      .addCase(fetchRestingHRHistory.rejected,  (s) =>    { s.googleHealth.restingHRHistory = []; })
      .addCase(fetchSleepDaily.fulfilled,       (s, a) => { s.googleHealth.sleepDaily = a.payload; })
      .addCase(fetchSleepDaily.rejected,        (s) =>    { s.googleHealth.sleepDaily = []; })
      .addCase(fetchStepCurve.fulfilled,        (s, a) => { s.googleHealth.stepCurve = a.payload; })
      .addCase(fetchStepCurve.rejected,         (s) =>    { s.googleHealth.stepCurve = []; })

      // ── Spotify ────────────────────────────────────────────────────────────
      .addCase(fetchSpotifyStatus.pending,   (s) => { s.spotify.isLoading = true;  s.spotify.error = null; })
      .addCase(fetchSpotifyStatus.fulfilled, (s, a) => { s.spotify.isLoading = false; s.spotify.connected = a.payload; })
      .addCase(fetchSpotifyStatus.rejected,  (s, a) => { s.spotify.isLoading = false; s.spotify.error = a.payload as string; })

      .addCase(disconnectSpotify.fulfilled, (s) => { s.spotify.connected = false; s.spotify.listening = null; })

      .addCase(fetchSpotifyListening.pending,   (s) => { s.spotify.isLoading = true;  s.spotify.error = null; })
      .addCase(fetchSpotifyListening.fulfilled, (s, a) => { s.spotify.isLoading = false; s.spotify.listening = a.payload; })
      .addCase(fetchSpotifyListening.rejected,  (s, a) => { s.spotify.isLoading = false; s.spotify.error = a.payload as string; })

      // ── Calendar ───────────────────────────────────────────────────────────
      .addCase(fetchCalendarStatus.pending,   (s) => { s.calendar.isLoading = true;  s.calendar.error = null; })
      .addCase(fetchCalendarStatus.fulfilled, (s, a) => {
        s.calendar.isLoading = false;
        s.calendar.connected = a.payload.connected;
        s.calendar.sources = a.payload.sources;
      })
      .addCase(fetchCalendarStatus.rejected,  (s, a) => { s.calendar.isLoading = false; s.calendar.error = a.payload as string; })

      .addCase(disconnectCalendar.fulfilled, (s, a) => {
        s.calendar.sources = s.calendar.sources.filter(source => source !== a.payload);
        s.calendar.connected = s.calendar.sources.length > 0;
      })

      .addCase(fetchCalendarAccounts.fulfilled, (s, a) => { s.calendar.accounts = a.payload; })

      .addCase(disconnectCalendarAccount.fulfilled, (s, a) => {
        const { source, accountId } = a.payload;
        s.calendar.accounts[source] = s.calendar.accounts[source].filter(acc => acc.account_id !== accountId);
        if (s.calendar.accounts[source].length === 0) {
          s.calendar.sources = s.calendar.sources.filter(src => src !== source);
          s.calendar.connected = s.calendar.sources.length > 0;
        }
      })

      .addCase(fetchMeetings.pending,   (s) => { s.calendar.isLoading = true;  s.calendar.error = null; })
      .addCase(fetchMeetings.fulfilled, (s, a) => { s.calendar.isLoading = false; s.calendar.meetings = a.payload; })
      .addCase(fetchMeetings.rejected,  (s, a) => { s.calendar.isLoading = false; s.calendar.error = a.payload as string; })

      .addCase(fetchTodayMeetings.fulfilled, (s, a) => { s.calendar.todayMeetings = a.payload; })
      .addCase(fetchTodayMeetings.rejected,  (s) =>    { s.calendar.todayMeetings = []; })

      .addCase(fetchMeetingDensity.pending,   (s) => { s.calendar.isLoading = true;  s.calendar.error = null; })
      .addCase(fetchMeetingDensity.fulfilled, (s, a) => { s.calendar.isLoading = false; s.calendar.meetingDensity = a.payload; })
      .addCase(fetchMeetingDensity.rejected,  (s, a) => { s.calendar.isLoading = false; s.calendar.error = a.payload as string; })

      .addCase(fetchWorkDetails.pending,   (s) => { s.calendar.isLoading = true;  s.calendar.error = null; })
      .addCase(fetchWorkDetails.fulfilled, (s, a) => { s.calendar.isLoading = false; s.calendar.workDetails = a.payload; })
      .addCase(fetchWorkDetails.rejected,  (s, a) => { s.calendar.isLoading = false; s.calendar.error = a.payload as string; })

      .addCase(fetchAfterHours.pending,   (s) => { s.calendar.isLoading = true;  s.calendar.error = null; })
      .addCase(fetchAfterHours.fulfilled, (s, a) => { s.calendar.isLoading = false; s.calendar.afterHours = a.payload; })
      .addCase(fetchAfterHours.rejected,  (s, a) => { s.calendar.isLoading = false; s.calendar.error = a.payload as string; })

      .addCase(fetchTodayAfterHours.fulfilled, (s, a) => { s.calendar.todayAfterHours = a.payload; })
      .addCase(fetchTodayAfterHours.rejected,  (s) =>    { s.calendar.todayAfterHours = []; })

      // ── iTunes ─────────────────────────────────────────────────────────────
      .addCase(fetchItunesStatus.pending,   (s) => { s.itunes.isLoading = true;  s.itunes.error = null; })
      .addCase(fetchItunesStatus.fulfilled, (s, a) => { s.itunes.isLoading = false; s.itunes.connected = a.payload; })
      .addCase(fetchItunesStatus.rejected,  (s, a) => { s.itunes.isLoading = false; s.itunes.error = a.payload as string; })

      .addCase(fetchItunesDeveloperToken.fulfilled, (s, a) => { s.itunes.developerToken = a.payload; })
      .addCase(connectItunes.fulfilled,             (s) => { s.itunes.connected = true; })
      .addCase(disconnectItunes.fulfilled,          (s) => { s.itunes.connected = false; s.itunes.developerToken = null; s.itunes.listening = null; })

      .addCase(fetchItunesListening.pending,   (s) => { s.itunes.isLoading = true;  s.itunes.error = null; })
      .addCase(fetchItunesListening.fulfilled, (s, a) => { s.itunes.isLoading = false; s.itunes.listening = a.payload; })
      .addCase(fetchItunesListening.rejected,  (s, a) => { s.itunes.isLoading = false; s.itunes.error = a.payload as string; })

      .addCase(connectAppleMusic.pending,   (s) => { s.itunes.isLoading = true;  s.itunes.error = null; })
      .addCase(connectAppleMusic.fulfilled, (s) => { s.itunes.isLoading = false; s.itunes.connected = true; })
      .addCase(connectAppleMusic.rejected,  (s, a) => { s.itunes.isLoading = false; s.itunes.error = a.payload as string; })

      // ── YouTube Music ──────────────────────────────────────────────────────
      .addCase(fetchYoutubeMusicStatus.pending,   (s) => { s.youtubeMusic.isLoading = true;  s.youtubeMusic.error = null; })
      .addCase(fetchYoutubeMusicStatus.fulfilled, (s, a) => {
        s.youtubeMusic.isLoading = false;
        s.youtubeMusic.connected = a.payload.connected;
        s.youtubeMusic.channelTitle = a.payload.channelTitle;
      })
      .addCase(fetchYoutubeMusicStatus.rejected,  (s, a) => { s.youtubeMusic.isLoading = false; s.youtubeMusic.error = a.payload as string; })

      .addCase(connectYoutubeMusic.rejected, (s, a) => { s.youtubeMusic.error = a.payload as string; })
      .addCase(disconnectYoutubeMusic.fulfilled, (s) => { s.youtubeMusic.connected = false; s.youtubeMusic.channelTitle = null; })

      // ── Weather ────────────────────────────────────────────────────────────
      .addCase(fetchCurrentWeather.pending,   (s) => { s.weather.isLoading = true;  s.weather.error = null; })
      .addCase(fetchCurrentWeather.fulfilled, (s, a) => { s.weather.isLoading = false; s.weather.current = a.payload; })
      .addCase(fetchCurrentWeather.rejected,  (s, a) => { s.weather.isLoading = false; s.weather.error = a.payload as string; })

      .addCase(fetchCachedWeather.pending,   (s) => { s.weather.isLoading = true;  s.weather.error = null; })
      .addCase(fetchCachedWeather.fulfilled, (s, a) => { s.weather.isLoading = false; s.weather.cached = a.payload; })
      .addCase(fetchCachedWeather.rejected,  (s, a) => { s.weather.isLoading = false; s.weather.error = a.payload as string; });
  },
});

export const { clearIntegrationError, setGoogleHealthSource } = integrationsSlice.actions;
export default integrationsSlice.reducer;

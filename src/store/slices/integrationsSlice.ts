import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { Linking } from 'react-native';
import {
  googleHealthApi,
  spotifyApi,
  calendarApi,
  itunesApi,
  weatherApi,
} from '../../api/account';
import type {
  HRVData,
  HeartRateData,
  StepsData,
  SleepData,
  Meeting,
  WorkDetails,
  MeetingDensity,
  WeatherData,
} from '../../types/api';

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
    sleep: SleepData | null;
  };
  spotify: ServiceState;
  calendar: ServiceState & {
    meetings: Meeting[];
    todayMeetings: Meeting[];
    workDetails: WorkDetails | null;
    meetingDensity: MeetingDensity | null;
    afterHours: Meeting[];
  };
  itunes: ServiceState & {
    developerToken: string | null;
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
  googleHealth: { ...serviceBase(), hrv: null, heartRate: null, steps: null, sleep: null },
  spotify:      { ...serviceBase() },
  calendar:     { ...serviceBase(), meetings: [], todayMeetings: [], workDetails: null, meetingDensity: null, afterHours: [] },
  itunes:       { ...serviceBase(), developerToken: null },
  weather:      { current: null, cached: null, isLoading: false, error: null },
};

// ─── Google Health thunks ─────────────────────────────────────────────────────

export const fetchGoogleHealthStatus = createAsyncThunk(
  'integrations/googleHealth/status',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await googleHealthApi.getStatus();
      return (data.data as any)?.is_connected ?? false;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectGoogleHealth = createAsyncThunk(
  'integrations/googleHealth/disconnect',
  async (_, { rejectWithValue }) => {
    try {
      await googleHealthApi.disconnect();
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchHRV = createAsyncThunk<HRVData, { date: string }>(
  'integrations/googleHealth/hrv',
  async ({ date }, { rejectWithValue }) => {
    try {
      const { data } = await googleHealthApi.getHRV(date);
      const raw = data.data as any;
      // Server returns avg_hrv_rmssd_ms; reject when no wearable data exists
      if (raw?.avg_hrv_rmssd_ms == null) return rejectWithValue('No HRV data');
      return { date: raw.date as string, value: raw.avg_hrv_rmssd_ms as number };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchRecentHeartRate = createAsyncThunk<HeartRateData, { hours?: number }>(
  'integrations/googleHealth/heartRate',
  async ({ hours }, { rejectWithValue }) => {
    try {
      const { data } = await googleHealthApi.getRecentHeartRate(hours);
      // Server returns { "1_hour_ago": { avg_heart_rate_bpm, ... }, ... }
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
  async ({ days }, { rejectWithValue }) => {
    try {
      const { data } = await googleHealthApi.getSteps(days);
      return data.data as unknown as StepsData;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchSleep = createAsyncThunk<SleepData, { days?: number }>(
  'integrations/googleHealth/sleep',
  async ({ days }, { rejectWithValue }) => {
    try {
      const { data } = await googleHealthApi.getSleep(days);
      return data.data as unknown as SleepData;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── Spotify thunks ───────────────────────────────────────────────────────────

export const fetchSpotifyStatus = createAsyncThunk(
  'integrations/spotify/status',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await spotifyApi.getStatus();
      return (data.data as any)?.is_connected ?? false;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectSpotify = createAsyncThunk(
  'integrations/spotify/disconnect',
  async (_, { rejectWithValue }) => {
    try {
      await spotifyApi.disconnect();
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── Calendar thunks ──────────────────────────────────────────────────────────

export const fetchCalendarStatus = createAsyncThunk(
  'integrations/calendar/status',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await calendarApi.getStatus();
      return (data.data as any)?.is_connected ?? false;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectCalendar = createAsyncThunk(
  'integrations/calendar/disconnect',
  async (_, { rejectWithValue }) => {
    try {
      await calendarApi.disconnect();
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchMeetings = createAsyncThunk<Meeting[], { start_date: string; end_date: string }>(
  'integrations/calendar/meetings',
  async ({ start_date, end_date }, { rejectWithValue }) => {
    try {
      const { data } = await calendarApi.getMeetings(start_date, end_date);
      return (data.data as any)?.events ?? [];
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchTodayMeetings = createAsyncThunk<Meeting[]>(
  'integrations/calendar/todayMeetings',
  async (_, { rejectWithValue }) => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const { data } = await calendarApi.getMeetings(today, today);
      return (data.data as any)?.events ?? [];
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchMeetingDensity = createAsyncThunk<MeetingDensity, { date: string }>(
  'integrations/calendar/meetingDensity',
  async ({ date }, { rejectWithValue }) => {
    try {
      const { data } = await calendarApi.getMeetingDensity(date);
      return data.data as unknown as MeetingDensity;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);


export const saveWorkDetails = createAsyncThunk<void, WorkDetails>(
  'integrations/calendar/saveWorkDetails',
  async (payload, { rejectWithValue }) => {
    try {
      await calendarApi.saveWorkDetails(payload);
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchWorkDetails = createAsyncThunk<WorkDetails>(
  'integrations/calendar/workDetails',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await calendarApi.getWorkDetails();
      return data.data!.work_details;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const fetchAfterHours = createAsyncThunk<Meeting[], { start_date: string; end_date: string }>(
  'integrations/calendar/afterHours',
  async ({ start_date, end_date }, { rejectWithValue }) => {
    try {
      const { data } = await calendarApi.getAfterHours(start_date, end_date);
      return (data.data as any)?.after_hours_meetings ?? [];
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
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const connectItunes = createAsyncThunk<void, { user_token: string }>(
  'integrations/itunes/connect',
  async ({ user_token }, { rejectWithValue }) => {
    try {
      await itunesApi.connect(user_token);
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const disconnectItunes = createAsyncThunk(
  'integrations/itunes/disconnect',
  async (_, { rejectWithValue }) => {
    try {
      await itunesApi.disconnect();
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
      return data.data!;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── Integration OAuth thunks ─────────────────────────────────────────────────

export const connectGoogleHealth = createAsyncThunk(
  'integrations/googleHealth/connect',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await googleHealthApi.getAuthUrl('reviel://integrations/callback?service=health');
      await Linking.openURL(data.data!.auth_url);
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to open Google Health auth');
    }
  },
);

export const connectCalendar = createAsyncThunk(
  'integrations/calendar/connect',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await calendarApi.getAuthUrl('reviel://integrations/callback?service=calendar');
      await Linking.openURL(data.data!.auth_url);
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to open Calendar auth');
    }
  },
);

export const connectSpotify = createAsyncThunk(
  'integrations/spotify/connect',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await spotifyApi.getAuthUrl('reviel://integrations/callback?service=spotify');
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
      action: { payload: 'googleHealth' | 'spotify' | 'calendar' | 'itunes' | 'weather' },
    ) => {
      state[action.payload].error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Google Health ──────────────────────────────────────────────────────
      .addCase(fetchGoogleHealthStatus.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchGoogleHealthStatus.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.connected = a.payload; })
      .addCase(fetchGoogleHealthStatus.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(disconnectGoogleHealth.fulfilled, (s) => { s.googleHealth.connected = false; })

      .addCase(fetchHRV.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchHRV.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.hrv = a.payload; })
      .addCase(fetchHRV.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(fetchRecentHeartRate.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchRecentHeartRate.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.heartRate = a.payload; })
      .addCase(fetchRecentHeartRate.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(fetchSteps.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchSteps.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.steps = a.payload; })
      .addCase(fetchSteps.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      .addCase(fetchSleep.pending,   (s) => { s.googleHealth.isLoading = true;  s.googleHealth.error = null; })
      .addCase(fetchSleep.fulfilled, (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.sleep = a.payload; })
      .addCase(fetchSleep.rejected,  (s, a) => { s.googleHealth.isLoading = false; s.googleHealth.error = a.payload as string; })

      // ── Spotify ────────────────────────────────────────────────────────────
      .addCase(fetchSpotifyStatus.pending,   (s) => { s.spotify.isLoading = true;  s.spotify.error = null; })
      .addCase(fetchSpotifyStatus.fulfilled, (s, a) => { s.spotify.isLoading = false; s.spotify.connected = a.payload; })
      .addCase(fetchSpotifyStatus.rejected,  (s, a) => { s.spotify.isLoading = false; s.spotify.error = a.payload as string; })

      .addCase(disconnectSpotify.fulfilled, (s) => { s.spotify.connected = false; })

      // ── Calendar ───────────────────────────────────────────────────────────
      .addCase(fetchCalendarStatus.pending,   (s) => { s.calendar.isLoading = true;  s.calendar.error = null; })
      .addCase(fetchCalendarStatus.fulfilled, (s, a) => { s.calendar.isLoading = false; s.calendar.connected = a.payload; })
      .addCase(fetchCalendarStatus.rejected,  (s, a) => { s.calendar.isLoading = false; s.calendar.error = a.payload as string; })

      .addCase(disconnectCalendar.fulfilled, (s) => { s.calendar.connected = false; })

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

      // ── iTunes ─────────────────────────────────────────────────────────────
      .addCase(fetchItunesStatus.pending,   (s) => { s.itunes.isLoading = true;  s.itunes.error = null; })
      .addCase(fetchItunesStatus.fulfilled, (s, a) => { s.itunes.isLoading = false; s.itunes.connected = a.payload; })
      .addCase(fetchItunesStatus.rejected,  (s, a) => { s.itunes.isLoading = false; s.itunes.error = a.payload as string; })

      .addCase(fetchItunesDeveloperToken.fulfilled, (s, a) => { s.itunes.developerToken = a.payload; })
      .addCase(connectItunes.fulfilled,             (s) => { s.itunes.connected = true; })
      .addCase(disconnectItunes.fulfilled,          (s) => { s.itunes.connected = false; s.itunes.developerToken = null; })

      // ── Weather ────────────────────────────────────────────────────────────
      .addCase(fetchCurrentWeather.pending,   (s) => { s.weather.isLoading = true;  s.weather.error = null; })
      .addCase(fetchCurrentWeather.fulfilled, (s, a) => { s.weather.isLoading = false; s.weather.current = a.payload; })
      .addCase(fetchCurrentWeather.rejected,  (s, a) => { s.weather.isLoading = false; s.weather.error = a.payload as string; })

      .addCase(fetchCachedWeather.pending,   (s) => { s.weather.isLoading = true;  s.weather.error = null; })
      .addCase(fetchCachedWeather.fulfilled, (s, a) => { s.weather.isLoading = false; s.weather.cached = a.payload; })
      .addCase(fetchCachedWeather.rejected,  (s, a) => { s.weather.isLoading = false; s.weather.error = a.payload as string; });
  },
});

export const { clearIntegrationError } = integrationsSlice.actions;
export default integrationsSlice.reducer;

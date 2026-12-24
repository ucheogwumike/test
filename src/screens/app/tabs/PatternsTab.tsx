import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, RefreshControl,
  Animated, AccessibilityInfo, ActivityIndicator, Platform,
} from 'react-native';
import {
  CalendarBlank, CaretRight, ArrowRight, ChatCircleDots, DeviceMobile, Heartbeat,
  LinkSimple, MusicNotes, SunHorizon, Users,
} from 'phosphor-react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../../../types/navigation';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchGoogleHealthStatus,
  fetchHRV,
  fetchHRVHistory,
  fetchRecentHeartRate,
  fetchTodaySteps,
  fetchSteps,
  fetchSleep,
  fetchSleepBaseline,
  fetchRestingHRHistory,
  fetchSleepDaily,
  fetchStepCurve,
  fetchCalendarStatus,
  fetchMeetings,
  fetchTodayMeetings,
  fetchMeetingDensity,
  fetchAfterHours,
  fetchTodayAfterHours,
  fetchWorkDetails,
  fetchSpotifyStatus,
  fetchSpotifyListening,
} from '../../../store/slices/integrationsSlice';
import { addLocalDays, localDateKey, localWeekBounds } from '../../../utils/dates';
import { useScreenTime } from '../../../hooks/useScreenTime';
import { useWeather } from '../../../hooks/useWeather';
import { intelligenceApi } from '../../../api/intelligence';
import type { PatternsData, PatternsSignal, PatternsRequest, Meeting } from '../../../types/api';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsScreenName } from '../settings/types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import { buildDailySignals } from './patterns/buildSignals';
import { buildReflections, formatClock } from './patterns/buildReflections';
import { CampaignEntry } from './patterns/CampaignEntry';
import {
  getMusicPatternsInsight, useMusicEngineSync, resolveActiveProvider,
  fromSpotifyListeningData, fromAppleMusicListeningData, emptyProviderData,
  type MusicPatternsInsight, type ProviderListeningData,
} from '../../../lib/music';
import {
  InsightTab, SignalsTab, ReflectionsTab, LearningPatterns, TabSwitcher, Reveal,
  type PatternsTabId, type SourceItem,
} from './patterns/PatternsSections';

// ── Date helpers ──────────────────────────────────────────────────────────────

const HISTORY_DAYS = 28;
const FETCH_TTL_MS = 5 * 60 * 1000;

function calcAvgBPM(readings: { bpm: number }[]): number | null {
  if (!readings.length) return null;
  return Math.round(readings.reduce((s, r) => s + r.bpm, 0) / readings.length);
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(v => { if (active) setReduced(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', v => setReduced(v));
    return () => { active = false; sub.remove(); };
  }, []);
  return reduced;
}

// ── Patterns request builder ──────────────────────────────────────────────────

/** Spreads `total` across hours 6..currentHour (inclusive), rest 0. */
function spreadHourly(total: number, currentHour: number): number[] {
  const arr = new Array(24).fill(0);
  const start = 6;
  const end = Math.max(start, currentHour);
  const span = end - start + 1;
  const perHour = span > 0 ? Math.floor(total / span) : 0;
  let remaining = total;
  for (let h = start; h <= end; h++) {
    const v = h === end ? remaining : perHour;
    arr[h] = v;
    remaining -= perHour;
  }
  return arr;
}

interface BuildPatternsInput {
  now: Date;
  health: {
    source: string | null;
    hrv: { value: number } | null;
    restingHRHistory: { bpm: number; date: string }[];
    sleep: { total_sleep_minutes: number; stage_minutes: { light: number; deep: number; rem: number; awake: number; sleep: number; out_of_bed: number } | null } | null;
    todaySteps: { total_steps: number } | null;
  };
  screenTime: {
    enabled: boolean;
    totalMinutes: number | null;
    lateNightMinutes: number | null;
    doomscrollingEpisodes: number | null;
    doomscrollingMinutes: number | null;
    doomscrollSessions: { start: number; end: number; minutes: number }[];
  };
  calendar: {
    todayMeetings: Meeting[];
  };
}

function buildPatternsRequest(input: BuildPatternsInput): PatternsRequest {
  const { now, health, screenTime, calendar } = input;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const currentHour = now.getHours();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const sources: PatternsRequest['sources'] = {};
  if (health.source === 'healthkit') sources.health = 'healthkit';
  else if (health.source === 'health_connect') sources.health = 'health_connect';
  if (screenTime.enabled) sources.screen_time = 'android_usage_stats';

  const latestResting = health.restingHRHistory.filter(d => d.bpm > 0).slice(-1)[0];

  const metrics: PatternsRequest['metrics'] = {};

  if (health.hrv?.value) metrics.hrv_ms = Math.round(health.hrv.value);
  if (latestResting && latestResting.date === todayKey) metrics.resting_hr_bpm = Math.round(latestResting.bpm);
  if (health.sleep && health.sleep.total_sleep_minutes > 0) {
    metrics.sleep = {
      total_minutes: Math.round(health.sleep.total_sleep_minutes),
      stage_minutes: health.sleep.stage_minutes,
    };
  }
  if (health.todaySteps && health.todaySteps.total_steps >= 0) {
    metrics.steps = {
      total: health.todaySteps.total_steps,
      by_hour: spreadHourly(health.todaySteps.total_steps, currentHour),
    };
  }
  if (screenTime.enabled && screenTime.totalMinutes !== null) {
    const sessions = screenTime.doomscrollSessions.map(s => ({
      start: new Date(s.start).toISOString(),
      end: new Date(s.end).toISOString(),
      minutes: s.minutes,
    }));
    metrics.screen_time = {
      total_minutes: screenTime.totalMinutes,
      late_night_minutes: screenTime.lateNightMinutes ?? 0,
      by_hour_minutes: spreadHourly(screenTime.totalMinutes, currentHour),
      doomscroll: {
        episodes: screenTime.doomscrollingEpisodes ?? 0,
        minutes: screenTime.doomscrollingMinutes ?? 0,
        sessions,
      },
    };
  }

  const todayMeetings = calendar.todayMeetings
    .filter(m => m.id && m.summary)
    .map(m => ({
      id: m.id,
      summary: m.summary,
      is_all_day: m.is_all_day,
      start: m.start,
      end: m.end,
    }));

  return {
    tz,
    sources: Object.keys(sources).length ? sources : undefined,
    metrics,
    meetings: todayMeetings.length ? todayMeetings : undefined,
  };
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface Props {
  onOpenSettings: (screen?: SettingsScreenName) => void;
  onGoToReachOut: () => void;
  onGoToPresence?: () => void;
  onGoToPlanYourDay: () => void;
}

interface AIPatterns {
  narrative: string;
  insights: Array<{ category: string; text: string }>;
}

export type PatternsCallStatus = 'idle' | 'loading' | 'ok' | 'error_502' | 'error_other';

interface PatternsState {
  status: PatternsCallStatus;
  data: PatternsData | null;
  /** Signals returned even on 502 when the writer stage failed. */
  errorSignals: PatternsSignal[] | null;
}

const PATTERNS_CACHE_TTL_MS = 30 * 60 * 1000;

const REACH_OUT_KEYWORDS = [
  'text someone i trust',
  'reach out to someone',
  'call someone',
  'text someone you trust',
];

// ── Main component ────────────────────────────────────────────────────────────

export default function PatternsTab({ onOpenSettings, onGoToReachOut, onGoToPresence, onGoToPlanYourDay }: Props) {
  const dispatch    = useAppDispatch();
  const navigation  = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const screenTime  = useScreenTime();
  const reducedMotion = useReducedMotion();
  const [activeTab, setActiveTab]   = useState<PatternsTabId>('insight');
  const [refreshing, setRefreshing] = useState(false);
  const [aiPatterns, setAiPatterns] = useState<AIPatterns | null>(null);
  const [aiRefreshKey, setAiRefreshKey] = useState(0);
  const aiCallActive = useRef(false);

  const [patternsState, setPatternsState] = useState<PatternsState>({ status: 'idle', data: null, errorSignals: null });
  const patternsFetchedAt = useRef<number>(0);
  const patternsCallActive = useRef(false);

  const [musicInsight, setMusicInsight] = useState<MusicPatternsInsight | null>(null);

  const entryProgress = useRef(new Animated.Value(0)).current;

  const user         = useAppSelector(s => s.auth.user);
  const health       = useAppSelector(s => s.integrations.googleHealth);
  const calendar     = useAppSelector(s => s.integrations.calendar);
  const spotify      = useAppSelector(s => s.integrations.spotify);
  const itunes       = useAppSelector(s => s.integrations.itunes);
  const youtubeMusic = useAppSelector(s => s.integrations.youtubeMusic);
  const activeMusicProvider = resolveActiveProvider({ spotify, itunes, youtubeMusic });
  const musicProviderListening = useMemo<ProviderListeningData | null>(() => {
    if (activeMusicProvider === 'spotify') return spotify.listening ? fromSpotifyListeningData(spotify.listening) : null;
    if (activeMusicProvider === 'apple_music') return itunes.listening ? fromAppleMusicListeningData(itunes.listening) : null;
    if (activeMusicProvider === 'youtube_music') return emptyProviderData('youtube_music');
    return null;
  }, [activeMusicProvider, spotify.listening, itunes.listening]);
  const lastResponse = useAppSelector(s => s.intelligence.lastResponse);

  // Drives src/lib/music's local event store — without this mounted
  // somewhere, snapshotStore.ts never records anything, so getMusicPatternsInsight's
  // genre breakdown (which has no snapshot-only fallback, unlike the top-artist
  // pick) stays permanently empty. This is the only place in the app that
  // consumes that engine data, so it's mounted here rather than globally.
  useMusicEngineSync();

  const isCrisis          = lastResponse?.state === 'CRISIS';
  const isHighDepRisk     = (lastResponse?.scores?.dependency_risk ?? 0) >= 60;
  const reachOutOptions   = lastResponse?.options?.filter(
    o => REACH_OUT_KEYWORDS.includes(o.toLowerCase()),
  ) ?? [];
  const showReachOutCTA   = isCrisis || isHighDepRisk || reachOutOptions.length > 0;

  const healthConnected   = health.connected;
  const calendarConnected = calendar.connected;
  const spotifyConnected  = spotify.connected;
  // Screen time counts as a live source once the user has opted in. Permission is
  // handled separately (a grant prompt shows in-page) and can flake transiently, so
  // it must not gate the whole page back to the empty state.
  const screenTimeConnected = screenTime.enabled;
  const anyConnected      = healthConnected || calendarConnected || spotifyConnected || screenTimeConnected;

  const weather = useWeather();

  // still waiting for first status response
  const isCheckingStatus = (health.isLoading && health.hrv === null && !healthConnected)
                        || (calendar.isLoading && calendar.meetings.length === 0 && !calendarConnected)
                        || (spotify.isLoading && spotify.listening === null && !spotifyConnected);

  // ── Data fetchers ─────────────────────────────────────────────────────────

  const fetchStatuses = useCallback(() => {
    dispatch(fetchGoogleHealthStatus());
    dispatch(fetchCalendarStatus());
    dispatch(fetchSpotifyStatus());
  }, [dispatch]);

  // Per-source last-fetch times so focusing the tab doesn't refire ~20 requests
  // every time; pull-to-refresh bypasses the TTL.
  const lastFetch = useRef<Record<string, number>>({});
  const fresh = (key: string, force: boolean) => {
    const t = Date.now();
    if (!force && t - (lastFetch.current[key] ?? 0) < FETCH_TTL_MS) return false;
    lastFetch.current[key] = t;
    return true;
  };

  const fetchHealthData = useCallback((force = false) => {
    if (!fresh('health', force)) return;
    dispatch(fetchHRV({ date: localDateKey() }));
    dispatch(fetchHRVHistory({ days: 14 }));
    dispatch(fetchRestingHRHistory({ days: 14 }));
    dispatch(fetchRecentHeartRate({ hours: 24 }));
    dispatch(fetchTodaySteps());
    dispatch(fetchSteps({ days: 7 }));
    dispatch(fetchStepCurve({ days: 7 }));
    dispatch(fetchSleep({}));
    dispatch(fetchSleepBaseline({ days: 14 }));
    dispatch(fetchSleepDaily({ days: 14 }));
  }, [dispatch]);

  const fetchSpotifyData = useCallback((force = false) => {
    if (!fresh('spotify', force)) return;
    dispatch(fetchSpotifyListening());
  }, [dispatch]);

  const fetchCalendarData = useCallback((force = false) => {
    if (!fresh('calendar', force)) return;
    const { end } = localWeekBounds();
    const start = localDateKey(addLocalDays(new Date(), -HISTORY_DAYS));
    dispatch(fetchWorkDetails());
    dispatch(fetchTodayMeetings());
    dispatch(fetchMeetingDensity({ date: localDateKey() }));
    dispatch(fetchMeetings({ start_date: start, end_date: end }));
    dispatch(fetchAfterHours({ start_date: start, end_date: end }));
    dispatch(fetchTodayAfterHours());
  }, [dispatch]);

  const callPatternsApi = useCallback(async (force = false) => {
    if (patternsCallActive.current) return;
    const age = Date.now() - patternsFetchedAt.current;
    if (!force && age < PATTERNS_CACHE_TTL_MS && patternsState.status !== 'idle') return;

    patternsCallActive.current = true;
    setPatternsState(s => ({ ...s, status: 'loading' }));
    try {
      const body = buildPatternsRequest({
        now: new Date(),
        health: {
          source: health.source,
          hrv: health.hrv,
          restingHRHistory: health.restingHRHistory,
          sleep: health.sleep,
          todaySteps: health.todaySteps,
        },
        screenTime: {
          enabled: screenTimeConnected,
          totalMinutes: screenTime.totalMinutes,
          lateNightMinutes: screenTime.lateNightMinutes,
          doomscrollingEpisodes: screenTime.doomscrollingEpisodes,
          doomscrollingMinutes: screenTime.doomscrollingMinutes,
          doomscrollSessions: screenTime.doomscrollSessions,
        },
        calendar: { todayMeetings: calendar.todayMeetings },
      });
      console.log('[patterns] calling /v2/reviel/patterns with body:', body);
      const { data: res } = await intelligenceApi.getPatterns(body);
      console.log('[patterns] /v2/reviel/patterns response:', res);
      patternsFetchedAt.current = Date.now();
      setPatternsState({ status: 'ok', data: res.data, errorSignals: null });
    } catch (err: any) {
      patternsFetchedAt.current = Date.now();
      const status = err?.response?.status;
      console.log('[patterns] /v2/reviel/patterns error:', status, err?.response?.data ?? err?.message ?? err);
      if (status === 401 || status === 403) {
        // 401/403 handled by global auth interceptor; just reset state
        setPatternsState({ status: 'idle', data: null, errorSignals: null });
      } else if (status === 502) {
        const errorSignals = err?.response?.data?.data?.signals ?? null;
        setPatternsState({ status: 'error_502', data: null, errorSignals });
      } else {
        setPatternsState({ status: 'error_other', data: null, errorSignals: null });
      }
    } finally {
      patternsCallActive.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [health.source, health.hrv, health.restingHRHistory, health.sleep, health.todaySteps,
      screenTimeConnected, screenTime.totalMinutes, screenTime.lateNightMinutes,
      screenTime.doomscrollingEpisodes, screenTime.doomscrollingMinutes, screenTime.doomscrollSessions,
      calendar.todayMeetings]);

  // callPatternsApi (and screenTime.refresh) change identity whenever the data
  // they read (health.hrv, health.sleep, ...) is updated — which happens
  // *inside* this very effect. useFocusEffect re-runs its callback immediately
  // when the callback's identity changes while the screen is still focused, so
  // listing them as deps below turned every fetch completion into another
  // round of fetches. Routing through a ref keeps the effect's identity tied
  // only to the connection flags, so it no longer retriggers itself.
  const latestFetchers = useRef({ fetchHealthData, fetchCalendarData, fetchSpotifyData, callPatternsApi, refreshScreenTime: screenTime.refresh });
  latestFetchers.current = { fetchHealthData, fetchCalendarData, fetchSpotifyData, callPatternsApi, refreshScreenTime: screenTime.refresh };

  // Statuses always refresh on focus (cheap); data refetches once stale, and as
  // soon as a source flips to connected.
  useFocusEffect(
    useCallback(() => {
      dispatch(fetchGoogleHealthStatus());
      dispatch(fetchCalendarStatus());
      dispatch(fetchSpotifyStatus());
      if (healthConnected)   latestFetchers.current.fetchHealthData();
      if (calendarConnected) latestFetchers.current.fetchCalendarData();
      if (spotifyConnected)  latestFetchers.current.fetchSpotifyData();
      latestFetchers.current.refreshScreenTime();
      latestFetchers.current.callPatternsApi();
    }, [healthConnected, calendarConnected, spotifyConnected, dispatch]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setAiPatterns(null);
    setAiRefreshKey(k => k + 1);
    setPatternsState({ status: 'idle', data: null, errorSignals: null });
    patternsFetchedAt.current = 0;
    fetchStatuses();
    if (healthConnected)   fetchHealthData(true);
    if (calendarConnected) fetchCalendarData(true);
    if (spotifyConnected)  fetchSpotifyData(true);
    await Promise.all([
      screenTime.refresh(),
      weather.refresh(),
    ]);
    await callPatternsApi(true);
    setRefreshing(false);
  }, [healthConnected, calendarConnected, spotifyConnected, fetchStatuses, fetchHealthData, fetchCalendarData, fetchSpotifyData, screenTime.refresh, weather.refresh, callPatternsApi]);

  // Fade/rise-in on focus and whenever the tab changes.
  useFocusEffect(
    useCallback(() => {
      entryProgress.setValue(reducedMotion ? 1 : 0);
      if (reducedMotion) return undefined;
      const a = Animated.timing(entryProgress, { toValue: 1, duration: 680, useNativeDriver: true });
      a.start();
      return () => a.stop();
    }, [entryProgress, reducedMotion]),
  );
  useEffect(() => {
    entryProgress.stopAnimation();
    entryProgress.setValue(reducedMotion ? 1 : 0);
    if (reducedMotion) return;
    const a = Animated.timing(entryProgress, { toValue: 1, duration: 620, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [activeTab, reducedMotion]);

  // ── Derived values ────────────────────────────────────────────────────────

  const now = new Date();
  const heartRateAvg = health.heartRate ? calcAvgBPM(health.heartRate.readings) : null;

  const signals = buildDailySignals({
    now,
    firstName: user?.first_name?.trim() ?? '',
    health: {
      connected: healthConnected,
      hrv: health.hrv,
      hrvHistory: health.hrvHistory,
      heartRateAvg,
      sleep: health.sleep,
      sleepBaseline: health.sleepBaseline,
      sleepDaily: health.sleepDaily,
      restingHRHistory: health.restingHRHistory,
      stepCurve: health.stepCurve,
      todaySteps: health.todaySteps,
      weeklySteps: health.steps?.daily ?? [],
    },
    calendar: {
      connected: calendarConnected,
      todayMeetings: calendar.todayMeetings,
      weekMeetings: calendar.meetings,
      meetingDensity: calendar.meetingDensity,
      afterHours: calendar.afterHours,
      todayAfterHours: calendar.todayAfterHours,
      workDetails: calendar.workDetails,
    },
    screenTime: {
      enabled: screenTimeConnected,
      totalMinutes: screenTime.totalMinutes,
      lateNightMinutes: screenTime.lateNightMinutes,
      doomscrollingEpisodes: screenTime.doomscrollingEpisodes,
      doomscrollingMinutes: screenTime.doomscrollingMinutes,
      doomscrollSessions: screenTime.doomscrollSessions,
      usual: screenTime.usual,
    },
    weather: weather.weatherSignal
      ? { temp: weather.weatherSignal.temp, condition: weather.weatherSignal.condition, uvIndex: weather.weatherSignal.uvIndex }
      : null,
  });

  // ── AI-generated narrative (used in Reflections) ──────────────────────────

  const hrv         = health.hrv;
  const sleep       = health.sleep;
  const todaySteps  = health.todaySteps;
  const weekRange   = localWeekBounds();
  const meetings    = calendar.meetings.filter(m => {
    const k = localDateKey(new Date(m.start));
    return k >= weekRange.start && k <= weekRange.end;
  });
  const todayMeetings = calendar.meetingDensity?.total_meeting_count ?? null;
  const afterHoursCount = calendar.afterHours.filter(m => {
    const k = localDateKey(new Date(m.start));
    return k >= weekRange.start && k <= weekRange.end;
  }).length;

  const signalDataReady = anyConnected && (
    hrv !== null || todaySteps !== null || sleep !== null || todayMeetings !== null ||
    screenTime.totalMinutes !== null
  );

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!signalDataReady || !user?.user_id || aiCallActive.current) return;
    aiCallActive.current = true;

    const lines: string[] = [];
    if (hrv?.value)              lines.push(`HRV: ${Math.round(hrv.value)} ms (${hrv.value >= 60 ? 'good' : hrv.value >= 50 ? 'moderate' : 'low'})`);
    if (heartRateAvg)            lines.push(`Resting heart rate: ${heartRateAvg} bpm`);
    if (sleep)                   lines.push(`Sleep: ${(sleep.total_sleep_minutes / 60).toFixed(1)} hrs`);
    if (todaySteps)              lines.push(`Steps: ${todaySteps.total_steps.toLocaleString()}`);
    if (todayMeetings !== null)  lines.push(`Meetings today: ${todayMeetings}`);
    if (afterHoursCount > 0)     lines.push(`After-hours meetings this week: ${afterHoursCount}`);
    if (meetings.length > 0)     lines.push(`Total meetings this week: ${meetings.length}`);
    if (screenTime.lateNightMinutes !== null && screenTime.lateNightMinutes > 0)
      lines.push(`Late-night screen time: ${screenTime.lateNightMinutes} min`);
    if (screenTime.doomscrollingEpisodes !== null && screenTime.doomscrollingEpisodes > 0)
      lines.push(`App-switching sessions: ${screenTime.doomscrollingEpisodes}`);
    if (weather.weatherSignal)
      lines.push(`Weather: ${weather.weatherSignal.condition}, UV index ${weather.weatherSignal.uvIndex}`);
    if (musicProviderListening?.top_artists?.[0])
      lines.push(`Listening to: ${musicProviderListening.top_artists[0].name}`);

    if (!lines.length) { aiCallActive.current = false; return; }

    const prompt = `[PATTERNS] Today is ${new Date().toDateString()}.

User signals:
${lines.join('\n')}

Return only this JSON, no other text:
{"narrative":"2-3 warm, grounded sentences reflecting the user's actual week using the numbers above","insights":[{"category":"health|calendar|screen|music|weather","text":"specific observation referencing actual values"}]}

Rules: max 4 insights, only include insights for signals provided, no generic wellness advice, reference real numbers.`;

    intelligenceApi.sendMessage(prompt, user.user_id)
      .then(({ data }) => {
        const raw = data.message.replace(/<[^>]*>/g, '').trim();
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            const parsed = JSON.parse(match[0]) as AIPatterns;
            if (parsed?.narrative && Array.isArray(parsed?.insights)) setAiPatterns(parsed);
          } catch {}
        }
      })
      .catch(() => {})
      .finally(() => { aiCallActive.current = false; });
  }, [signalDataReady, user?.user_id, aiRefreshKey]); // signal values captured at effect-run time

  // Reads the on-device music engine's own multi-day aggregation (src/lib/music) —
  // feeds both the Signals tab's "YOUR MUSIC" card and the Insight tab's genre chart.
  useEffect(() => {
    if (!musicProviderListening) { setMusicInsight(null); return; }
    let cancelled = false;
    getMusicPatternsInsight(musicProviderListening).then(insight => { if (!cancelled) setMusicInsight(insight); });
    return () => { cancelled = true; };
  }, [musicProviderListening]);

  // ── Sources + music (Signals tab) ─────────────────────────────────────────

  const healthSourceName = health.source === 'healthkit' ? 'Apple Health'
    : health.source === 'health_connect' ? 'Health Connect' : 'Fitbit';

  const sources: SourceItem[] = [
    { name: 'Your check ins', detail: 'Always part of Patterns', status: 'Daily', Icon: ChatCircleDots },
    ...(healthConnected ? [{ name: healthSourceName, detail: 'HRV, resting heart rate, sleep and steps', status: 'Connected', Icon: Heartbeat }] : []),
    ...(calendarConnected ? [{ name: 'Calendar', detail: 'Meeting density and after hours meetings', status: 'Connected', Icon: CalendarBlank }] : []),
    ...(screenTimeConnected ? [{ name: 'Screen Time', detail: 'Usage, late night activity and long scrolls', status: 'Connected', Icon: DeviceMobile }] : []),
    ...(weather.weatherSignal ? [{ name: 'Weather', detail: 'Temperature and local UV index', status: 'Connected', Icon: SunHorizon }] : []),
    ...(activeMusicProvider ? [{ name: 'Music', detail: 'Listening context, kept separate from daily core signals', status: 'Connected', Icon: MusicNotes }] : []),
  ];
  // Screen Time now has a real implementation on both mobile platforms, so
  // both have to actually connect it; only non-mobile (web) still bypasses.
  const allSourcesConnected = healthConnected && calendarConnected && spotifyConnected
    && (screenTimeConnected || (Platform.OS !== 'android' && Platform.OS !== 'ios'));

  const music = (() => {
    const body = 'Listening can add context to your reflections. It is not a score or one of today’s core signals.';
    // Prefer the on-device engine's multi-day pick once it's loaded; falls
    // back to this snapshot's own top artist so the card isn't blank on first render.
    const name = musicInsight?.topArtistName ?? musicProviderListening?.top_artists?.[0]?.name ?? null;
    if (musicInsight?.topGenreName) return { title: `${musicInsight.topGenreName} is what you return to most`, body };
    if (name) return { title: `${name} is what you return to most`, body };
    return null;
  })();

  const reflections = buildReflections({ signals, firstName: user?.first_name?.trim() ?? '', aiNarrative: aiPatterns?.narrative ?? null, now });
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
  const goConnect = () => onOpenSettings('connected-services');

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <GlassHeader>
        <Reveal index={0} progress={entryProgress}>
          <View style={styles.header}>
            <View>
              <Text style={styles.headerKicker}>{`${weekday} · ${formatClock(now)}`}</Text>
              <Text style={styles.title}>Your Patterns</Text>
            </View>
            <View style={[styles.livePill, { backgroundColor: colors.notificationInfoSurface }]}>
              <View style={[styles.liveDot, { backgroundColor: colors.notificationInfo }]} />
              <Text style={styles.liveText}>Today</Text>
            </View>
          </View>
        </Reveal>
      </GlassHeader>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.muted} />}
      >
        <Reveal index={0.5} progress={entryProgress}>
          <TabSwitcher active={activeTab} onChange={setActiveTab} />
        </Reveal>

        {/* Always visible here, regardless of which sub-tab is active or
            whether any signals have loaded yet — campaigns don't depend on
            connected data sources, so they shouldn't be hidden behind the
            "still learning" placeholder below. */}
        <View style={styles.campaignEntryWrap}>
          <CampaignEntry />
        </View>

        {/* Screen time permission banner, shown until granted (Android: usage
            access in system Settings; iOS: Screen Time/Family Controls authorization) */}
        {screenTime.supported && screenTime.enabled && !screenTime.hasPermission && (
          <TouchableOpacity style={styles.permissionBanner} onPress={goConnect} activeOpacity={0.8}>
            <DeviceMobile size={18} color={colors.paper} weight="regular" />
            <View style={styles.permissionBannerBody}>
              <Text style={styles.permissionBannerTitle}>Screen Time signals are off</Text>
              <Text style={styles.permissionBannerSub}>
                {Platform.OS === 'ios'
                  ? 'Open Screen Time settings and allow access so Reviel can watch for late-night use and doomscrolling'
                  : "Go to your phone's Settings > Apps > Special access > Usage access, then enable it for Reviel"}
              </Text>
            </View>
            <CaretRight size={16} color={colors.frostText} weight="bold" />
          </TouchableOpacity>
        )}

        {signals.length === 0 ? (
          isCheckingStatus || (anyConnected && (health.isLoading || calendar.isLoading || spotify.isLoading || screenTime.isLoading)) ? (
            <ActivityIndicator style={styles.loading} color={colors.cloud} />
          ) : (
            <LearningPatterns
              activeTab={activeTab}
              onConnect={goConnect}
              onTalk={() => (onGoToPresence ? onGoToPresence() : onGoToReachOut())}
            />
          )
        ) : (
          <>
            {activeTab === 'insight' && (
              <InsightTab signals={signals} reducedMotion={reducedMotion} genreBreakdown={musicInsight?.genreBreakdown ?? []} progress={entryProgress} />
            )}
            {activeTab === 'signals' && <SignalsTab signals={signals} sources={sources} music={music} onManage={goConnect} />}
            {activeTab === 'reflections' && (
              <ReflectionsTab
                reflections={reflections}
                progress={entryProgress}
                weekday={weekday}
                patternsStatus={patternsState.status}
                patternsData={patternsState.data}
                patternsErrorSignals={patternsState.errorSignals}
                onGoToPlanYourDay={onGoToPlanYourDay}
                onRetryPatterns={() => {
                  setPatternsState({ status: 'idle', data: null, errorSignals: null });
                  patternsFetchedAt.current = 0;
                  callPatternsApi(true);
                }}
              />
            )}
          </>
        )}

        {anyConnected && !allSourcesConnected && (
          <TouchableOpacity onPress={goConnect} activeOpacity={0.85} style={[styles.addSourceCard, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
            <LinkSimple size={19} color={colors.notificationInfo} weight="bold" />
            <View style={styles.flex1}>
              <Text style={styles.addSourceTitle}>Connect another source</Text>
              <Text style={styles.addSourceDetail}>Add another part of your day when you are ready</Text>
            </View>
            <ArrowRight size={18} color={colors.cloud} />
          </TouchableOpacity>
        )}

        {/* ── Reach Out CTA ─────────────────────────────────────────────── */}
        {showReachOutCTA && (
          <TouchableOpacity
            style={[styles.reachOutCard, isCrisis && styles.reachOutCardCrisis]}
            onPress={onGoToReachOut}
            activeOpacity={0.82}
          >
            <View style={styles.reachOutIconWrap}>
              <Users size={20} color={isCrisis ? colors.notificationDanger : colors.paper} weight="regular" />
            </View>
            <View style={styles.reachOutBody}>
              <Text style={[styles.reachOutTitle, isCrisis && styles.reachOutTitleCrisis]}>
                {isCrisis ? 'You don\'t have to carry this alone' : 'Would talking to someone help?'}
              </Text>
              <Text style={styles.reachOutSub}>
                {isCrisis
                  ? 'Reach out to someone you trust — we\'ll help you find the words.'
                  : reachOutOptions.length > 0
                    ? reachOutOptions[0]
                    : 'Your patterns suggest real-world connection could help right now.'}
              </Text>
            </View>
            <CaretRight size={16} color={isCrisis ? colors.notificationDanger : colors.frostText} weight="bold" />
          </TouchableOpacity>
        )}

        <Reveal index={5} progress={entryProgress}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open your animated weekly Patterns report"
            onPress={() => navigation.navigate('WeeklyRecap')}
            activeOpacity={0.85}
            style={[styles.weeklyDoorway, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}
          >
            <View style={[styles.weeklyDoorwayIcon, { backgroundColor: colors.notificationInfoSurface }]}>
              <CalendarBlank size={18} color={colors.notificationInfo} weight="duotone" />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.weeklyDoorwayKicker}>WEEKLY REPORT</Text>
              <Text style={styles.weeklyDoorwayTitle}>Your week, as one story</Text>
              <Text style={styles.weeklyDoorwayBody}>See what shaped your energy, your hardest day, and your return to rest.</Text>
            </View>
            <ArrowRight size={18} color={colors.frostText} />
          </TouchableOpacity>
        </Reveal>
      </ScrollView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex1: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingTop: 4, paddingBottom: 32 },
  campaignEntryWrap: { marginHorizontal: 16, marginTop: 16 },
  loading: { marginTop: 48 },

  header: {
    minHeight: 62,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerKicker: {
    marginBottom: 3,
    fontFamily: Archivo.SemiBold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.1,
    color: colors.mutedForeground,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: colors.paper,
  },
  livePill: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveText: { fontFamily: Archivo.SemiBold, fontSize: 11, color: colors.notificationInfo },

  weeklyDoorway: {
    minHeight: 82,
    marginHorizontal: 16,
    marginTop: 24,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  weeklyDoorwayIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  weeklyDoorwayKicker: { fontFamily: Archivo.Bold, fontSize: 9, lineHeight: 13, letterSpacing: 1, color: colors.notificationInfo },
  weeklyDoorwayTitle: { marginTop: 2, fontFamily: CanelaText.Medium, fontSize: 14, lineHeight: 19, color: colors.paper },
  weeklyDoorwayBody: { marginTop: 1, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 15, color: colors.mutedForeground },

  addSourceCard: {
    minHeight: 70,
    marginHorizontal: 16,
    marginTop: 24,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  addSourceTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19, color: colors.paper },
  addSourceDetail: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, color: colors.cloud },

  // ── Reach Out CTA ──
  reachOutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 16,
    padding: 16,
    marginTop: 24,
  },
  reachOutCardCrisis: {
    backgroundColor: colors.notificationDangerSurface,
    borderColor: colors.notificationDanger,
  },
  reachOutIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.glassStrong,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reachOutBody: { flex: 1, gap: 3 },
  reachOutTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },
  reachOutTitleCrisis: { color: colors.notificationDanger },
  reachOutSub: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud, lineHeight: 18 },

  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginHorizontal: 16,
    marginTop: 16,
  },
  permissionBannerBody: { flex: 1 },
  permissionBannerTitle: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.paper },
  permissionBannerSub:   { fontFamily: Archivo.Regular, fontSize: 11, color: colors.frostText, marginTop: 2 },
});

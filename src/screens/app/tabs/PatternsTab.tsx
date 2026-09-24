import React, { useEffect, useState, useCallback, useRef } from 'react';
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
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsScreenName } from '../settings/types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import { buildDailySignals } from './patterns/buildSignals';
import { buildReflections, formatClock } from './patterns/buildReflections';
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

// ── Types ─────────────────────────────────────────────────────────────────────

interface Props {
  onOpenSettings: (screen?: SettingsScreenName) => void;
  onGoToReachOut: () => void;
  onGoToPresence?: () => void;
}

interface AIPatterns {
  narrative: string;
  insights: Array<{ category: string; text: string }>;
}

const REACH_OUT_KEYWORDS = [
  'text someone i trust',
  'reach out to someone',
  'call someone',
  'text someone you trust',
];

// ── Main component ────────────────────────────────────────────────────────────

export default function PatternsTab({ onOpenSettings, onGoToReachOut, onGoToPresence }: Props) {
  const dispatch    = useAppDispatch();
  const navigation  = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const screenTime  = useScreenTime();
  const reducedMotion = useReducedMotion();
  const [activeTab, setActiveTab]   = useState<PatternsTabId>('insight');
  const [refreshing, setRefreshing] = useState(false);
  const [aiPatterns, setAiPatterns] = useState<AIPatterns | null>(null);
  const [aiRefreshKey, setAiRefreshKey] = useState(0);
  const aiCallActive = useRef(false);

  const entryProgress = useRef(new Animated.Value(0)).current;

  const user         = useAppSelector(s => s.auth.user);
  const health       = useAppSelector(s => s.integrations.googleHealth);
  const calendar     = useAppSelector(s => s.integrations.calendar);
  const spotify      = useAppSelector(s => s.integrations.spotify);
  const lastResponse = useAppSelector(s => s.intelligence.lastResponse);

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

  // Statuses always refresh on focus (cheap); data refetches once stale, and as
  // soon as a source flips to connected.
  useFocusEffect(
    useCallback(() => {
      dispatch(fetchGoogleHealthStatus());
      dispatch(fetchCalendarStatus());
      dispatch(fetchSpotifyStatus());
      if (healthConnected)   fetchHealthData();
      if (calendarConnected) fetchCalendarData();
      if (spotifyConnected)  fetchSpotifyData();
      screenTime.refresh();
    }, [healthConnected, calendarConnected, spotifyConnected, fetchHealthData, fetchCalendarData, fetchSpotifyData, screenTime.refresh, dispatch]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setAiPatterns(null);
    setAiRefreshKey(k => k + 1);
    fetchStatuses();
    if (healthConnected)   fetchHealthData(true);
    if (calendarConnected) fetchCalendarData(true);
    if (spotifyConnected)  fetchSpotifyData(true);
    await Promise.all([
      screenTime.refresh(),
      weather.refresh(),
    ]);
    setRefreshing(false);
  }, [healthConnected, calendarConnected, spotifyConnected, fetchStatuses, fetchHealthData, fetchCalendarData, fetchSpotifyData, screenTime.refresh, weather.refresh]);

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
    if (spotify.listening?.top_artists?.[0])
      lines.push(`Listening to: ${spotify.listening.top_artists[0].name}`);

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

  // ── Sources + music (Signals tab) ─────────────────────────────────────────

  const healthSourceName = health.source === 'healthkit' ? 'Apple Health'
    : health.source === 'health_connect' ? 'Health Connect' : 'Fitbit';

  const sources: SourceItem[] = [
    { name: 'Your check ins', detail: 'Always part of Patterns', status: 'Daily', Icon: ChatCircleDots },
    ...(healthConnected ? [{ name: healthSourceName, detail: 'HRV, resting heart rate, sleep and steps', status: 'Connected', Icon: Heartbeat }] : []),
    ...(calendarConnected ? [{ name: 'Calendar', detail: 'Meeting density and after hours meetings', status: 'Connected', Icon: CalendarBlank }] : []),
    ...(screenTimeConnected ? [{ name: 'Screen Time', detail: 'Usage, late night activity and long scrolls', status: 'Connected', Icon: DeviceMobile }] : []),
    ...(weather.weatherSignal ? [{ name: 'Weather', detail: 'Temperature and local UV index', status: 'Connected', Icon: SunHorizon }] : []),
    ...(spotifyConnected ? [{ name: 'Music', detail: 'Listening context, kept separate from daily core signals', status: 'Connected', Icon: MusicNotes }] : []),
  ];
  const allSourcesConnected = healthConnected && calendarConnected && spotifyConnected && (screenTimeConnected || Platform.OS !== 'android');

  const music = (() => {
    const artists = spotify.listening?.top_artists ?? [];
    const counts = new Map<string, number>();
    artists.forEach(a => (a.genres ?? []).forEach(g => counts.set(g, (counts.get(g) ?? 0) + 1)));
    const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    const body = 'Listening can add context to your reflections. It is not a score or one of today’s core signals.';
    if (top) return { title: `${top.replace(/\b\w/g, c => c.toUpperCase())} is what you return to most`, body };
    if (artists[0]) return { title: `${artists[0].name} is what you return to most`, body };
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

        {/* Screen time permission banner (Android only, shown until granted) */}
        {screenTime.supported && screenTime.enabled && !screenTime.hasPermission && (
          <TouchableOpacity style={styles.permissionBanner} onPress={goConnect} activeOpacity={0.8}>
            <DeviceMobile size={18} color={colors.paper} weight="regular" />
            <View style={styles.permissionBannerBody}>
              <Text style={styles.permissionBannerTitle}>Screen Time signals are off</Text>
              <Text style={styles.permissionBannerSub}>
                Go to your phone's Settings {'>'} Apps {'>'} Special access {'>'} Usage access, then enable it for Reviel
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
            {activeTab === 'insight' && <InsightTab signals={signals} reducedMotion={reducedMotion} />}
            {activeTab === 'signals' && <SignalsTab signals={signals} sources={sources} music={music} onManage={goConnect} />}
            {activeTab === 'reflections' && <ReflectionsTab reflections={reflections} progress={entryProgress} weekday={weekday} />}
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

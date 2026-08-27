import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../../../types/navigation';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchGoogleHealthStatus,
  fetchHRV,
  fetchRecentHeartRate,
  fetchTodaySteps,
  fetchSleep,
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
import { useScreenTime, fmtMinutes } from '../../../hooks/useScreenTime';
import { useWeather } from '../../../hooks/useWeather';
import { intelligenceApi } from '../../../api/intelligence';
import type { SettingsScreenName } from '../settings/types';

// ── Date helpers ──────────────────────────────────────────────────────────────

function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

function weekBounds(): { start: string; end: string } {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    start: monday.toISOString().split('T')[0],
    end:   sunday.toISOString().split('T')[0],
  };
}

function calcAvgBPM(readings: { bpm: number }[]): number | null {
  if (!readings.length) return null;
  return Math.round(readings.reduce((s, r) => s + r.bpm, 0) / readings.length);
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface Signal {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string | null;
  unit: string;
  connected?: boolean;
}

interface Insight {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}

interface Props {
  onOpenSettings: (screen?: SettingsScreenName) => void;
  onGoToReachOut: () => void;
}

const REACH_OUT_KEYWORDS = [
  'text someone i trust',
  'reach out to someone',
  'call someone',
  'text someone you trust',
];

// ── Signals expanded view ─────────────────────────────────────────────────────

function SignalsView({ signals, onBack }: { signals: Signal[]; onBack: () => void }) {
  return (
    <View style={styles.container}>
      <View style={styles.navHeader}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Today's Signals</Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.signalsScrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionLabel}>TODAY'S SIGNALS</Text>
        <View style={styles.signalGrid}>
          {signals.map(sig => {
            const dim = !sig.value && !sig.connected;
            return (
              <View key={sig.id} style={[styles.signalCard, dim && styles.signalCardDim]}>
                <Ionicons
                  name={sig.icon}
                  size={20}
                  color={dim ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.75)'}
                />
                <Text style={[styles.signalValue, dim && styles.signalValueDim]}>
                  {sig.value ?? '—'}
                  {sig.value && sig.unit
                    ? <Text style={styles.signalUnit}> {sig.unit}</Text>
                    : null}
                </Text>
                <Text style={[styles.signalLabel, dim && styles.signalLabelDim]}>
                  {sig.label}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────

const INTEGRATION_CARDS = [
  { icon: 'heart-outline'          as const, title: 'Health & Fitness', sub: 'Fitbit, Apple HealthKit'     },
  { icon: 'calendar-outline'       as const, title: 'Calendar',         sub: 'Google Calendar'             },
  { icon: 'phone-portrait-outline' as const, title: 'Screen & Usage',   sub: 'Screen time, app activity'   },
  { icon: 'musical-notes-outline'  as const, title: 'Music App',        sub: 'Spotify, Apple Music e.t.c'  },
];

function EmptyState({ onOpenSettings }: { onOpenSettings: (screen?: SettingsScreenName) => void }) {
  return (
    <ScrollView contentContainerStyle={styles.emptyContainer} showsVerticalScrollIndicator={false}>
      <Text style={styles.emptyTitle}>Your patterns will appear here</Text>
      <Text style={styles.emptySubtitle}>
        Once you connect your health and calendar apps, Reviel starts recognizing patterns in your energy, sleep, stress and focus.
      </Text>

      <View style={styles.integrationGrid}>
        {INTEGRATION_CARDS.map(card => (
          <View key={card.title} style={styles.integrationCard}>
            <Ionicons name={card.icon} size={26} color="rgba(255,255,255,0.75)" />
            <Text style={styles.integrationTitle}>{card.title}</Text>
            <Text style={styles.integrationSub}>{card.sub}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity style={styles.goButton} onPress={() => onOpenSettings('connected-services')} activeOpacity={0.85}>
        <Text style={styles.goButtonText}>Go to Integrations</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ── AI patterns types ─────────────────────────────────────────────────────────

interface AIPatterns {
  narrative: string;
  insights: Array<{ category: string; text: string }>;
}

const CATEGORY_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  health:   'heart-outline',
  calendar: 'calendar-outline',
  screen:   'phone-portrait-outline',
  music:    'musical-notes-outline',
  weather:  'sunny-outline',
};

// ── Main component ────────────────────────────────────────────────────────────

export default function PatternsTab({ onOpenSettings, onGoToReachOut }: Props) {
  const dispatch    = useAppDispatch();
  const navigation  = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const screenTime  = useScreenTime();
  const [view, setView]             = useState<'main' | 'signals'>('main');
  const [refreshing, setRefreshing] = useState(false);
  const [aiPatterns, setAiPatterns] = useState<AIPatterns | null>(null);
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const [aiRefreshKey, setAiRefreshKey] = useState(0);
  const aiCallActive = useRef(false);

  const user         = useAppSelector(s => s.auth.user);
  useEffect(() => { console.log('[user profile]', JSON.stringify(user, null, 2)); }, [user]);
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

  const fetchHealthData = useCallback(() => {
    dispatch(fetchHRV({ date: todayISO() }));
    dispatch(fetchRecentHeartRate({ hours: 24 }));
    dispatch(fetchTodaySteps());
    dispatch(fetchSleep({}));
  }, [dispatch]);

  const fetchSpotifyData = useCallback(() => {
    dispatch(fetchSpotifyListening());
  }, [dispatch]);

  const fetchCalendarData = useCallback(() => {
    const { start, end } = weekBounds();
    dispatch(fetchWorkDetails());
    dispatch(fetchTodayMeetings());
    dispatch(fetchMeetingDensity({ date: todayISO() }));
    dispatch(fetchMeetings({ start_date: start, end_date: end }));
    dispatch(fetchAfterHours({ start_date: start, end_date: end }));
    dispatch(fetchTodayAfterHours());
  }, [dispatch]);

  // Refetch everything each time the screen is focused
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

  // Initial load: when status flips to connected for the first time, fetch data
  useEffect(() => { if (healthConnected)   fetchHealthData();   }, [healthConnected]);
  useEffect(() => { if (calendarConnected) fetchCalendarData(); }, [calendarConnected]);
  useEffect(() => { if (spotifyConnected)  fetchSpotifyData();  }, [spotifyConnected]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setAiPatterns(null);
    setAiRefreshKey(k => k + 1);
    fetchStatuses();
    if (healthConnected)   fetchHealthData();
    if (calendarConnected) fetchCalendarData();
    if (spotifyConnected)  fetchSpotifyData();
    await Promise.all([
      screenTime.refresh(),
      weather.refresh(),
    ]);
    setRefreshing(false);
  }, [healthConnected, calendarConnected, fetchStatuses, fetchHealthData, fetchCalendarData, screenTime.refresh]);

  // ── Derived values ────────────────────────────────────────────────────────

  const hrv            = health.hrv;
  const heartRate      = health.heartRate;
  const todaySteps     = health.todaySteps;
  const sleep          = health.sleep;
  const meetings       = calendar.meetings;
  const todayMeetingsList = calendar.todayMeetings;
  const workDetails    = calendar.workDetails;
  const meetingDensity = calendar.meetingDensity;
  const afterHours      = calendar.afterHours;
  const todayAfterHours = calendar.todayAfterHours;

  const heartRateAvg        = heartRate ? calcAvgBPM(heartRate.readings) : null;
  const todayMeetings       = meetingDensity?.total_meeting_count ?? null;
  const afterHoursCount     = afterHours.length;
  const todayAfterHoursCount = todayAfterHours.length;

  // ── Signals list ──────────────────────────────────────────────────────────

  const ALL_SIGNALS: Signal[] = [
    { id: 'hrv',        icon: 'heart-outline',          label: 'HRV',                 value: hrv?.value        ? `${Math.round(hrv.value)}`   : null,  unit: 'ms',  connected: healthConnected },
    { id: 'hr',         icon: 'heart',                  label: 'Resting HR',           value: heartRateAvg      ? `${heartRateAvg}`            : null,  unit: 'bpm', connected: healthConnected },
    { id: 'sleep',      icon: 'moon-outline',           label: 'Sleep',                value: sleep             ? `${(sleep.total_sleep_minutes / 60).toFixed(1)}` : null, unit: 'hrs', connected: healthConnected },
    { id: 'steps',      icon: 'walk-outline',           label: 'Steps',                value: todaySteps        ? `${todaySteps.total_steps.toLocaleString()}` : null, unit: '', connected: healthConnected },
    { id: 'meetings',   icon: 'calendar-outline',       label: 'Meeting Density',      value: todayMeetings    !== null ? `${todayMeetings}`    : null,  unit: '',    connected: calendarConnected },
    { id: 'afterhours', icon: 'time-outline',           label: 'After hours meetings', value: calendarConnected ? `${todayAfterHoursCount}`     : null,  unit: '',    connected: calendarConnected },
    { id: 'screentime', icon: 'phone-portrait-outline', label: 'Screen Time',          value: screenTime.totalMinutes          !== null ? fmtMinutes(screenTime.totalMinutes)          : null, unit: '' },
    { id: 'latenight',  icon: 'eye-outline',            label: 'Late night usage',     value: screenTime.lateNightMinutes      !== null ? fmtMinutes(screenTime.lateNightMinutes)      : null, unit: '' },
    { id: 'doomscroll', icon: 'infinite-outline',       label: 'Doomscrolling',        value: screenTime.doomscrollingEpisodes !== null ? `${screenTime.doomscrollingEpisodes}`        : null, unit: screenTime.doomscrollingEpisodes === 1 ? 'session' : 'sessions' },
    { id: 'doomscrolltime', icon: 'hourglass-outline',  label: 'Doomscroll time',      value: screenTime.doomscrollingMinutes  !== null ? fmtMinutes(screenTime.doomscrollingMinutes)   : null, unit: '' },
    { id: 'weather',    icon: (weather.weatherSignal?.icon ?? 'partly-sunny-outline') as any, label: 'Weather', value: weather.weatherSignal ? `${weather.weatherSignal.temp}  ${weather.weatherSignal.condition}` : null, unit: '' },
    { id: 'spotify',   icon: 'musical-notes-outline',  label: 'Top Artist',   value: spotify.listening?.top_artists?.[0]?.name ?? null,  unit: '', connected: spotifyConnected },
    { id: 'spotify2',  icon: 'headset-outline',         label: 'Recent Track', value: spotify.listening?.recently_played?.[0]?.name ?? null, unit: '', connected: spotifyConnected },
  ];

  const summarySignals = ALL_SIGNALS.filter(s => s.value !== null).slice(0, 4);

  // ── Insights ──────────────────────────────────────────────────────────────

  const insights: Insight[] = [];

  if (hrv?.value && hrv.value < 55) {
    insights.push({ icon: 'heart-outline', text: "Your energy this week has been running quieter than last week's." });
  }
  if (todayMeetings !== null && todayMeetings >= 3) {
    insights.push({ icon: 'calendar-outline', text: "Yesterday had a high meeting load — more back-to-backs than usual." });
  }
  if (afterHoursCount > 0) {
    insights.push({ icon: 'time-outline', text: "You had meetings outside your usual work hours this week." });
  }
  if (heartRateAvg && heartRateAvg > 70) {
    insights.push({ icon: 'pulse-outline', text: "Your resting heart rate has been slightly elevated recently." });
  }
  if (screenTime.lateNightMinutes !== null && screenTime.lateNightMinutes > 30) {
    insights.push({ icon: 'phone-portrait-outline', text: "Late-night screen time has been higher than your recent average." });
  }
  if (screenTime.doomscrollingEpisodes !== null && screenTime.doomscrollingEpisodes > 3) {
    insights.push({ icon: 'infinite-outline', text: "You've had several short app-switching sessions today — a sign of restlessness." });
  }
  if (weather.weatherSignal && weather.weatherSignal.uvIndex >= 6) {
    insights.push({ icon: 'sunny-outline', text: `UV index is ${weather.weatherSignal.uvIndex} today — consider sunscreen if you're heading outside.` });
  }
  if (anyConnected && insights.length === 0) {
    insights.push({ icon: 'checkmark-circle-outline', text: "Your signals look balanced today. Keep building on it." });
  }

  // ── Weekly narrative ──────────────────────────────────────────────────────

  const weeklyNarrative = (() => {
    const parts: string[] = [];
    if (meetings.length > 8 || (meetingDensity?.total_meeting_count ?? 0) >= 3) parts.push("This week carried more than most.");
    if (afterHoursCount > 1)                                     parts.push("Your evenings have been extending into work territory.");
    if (hrv?.value && hrv.value < 55)                           parts.push("Your HRV has been quieter — a natural response to sustained effort.");
    if (!parts.length) {
      return anyConnected
        ? "Your signals this week look steady. A good week to build on."
        : "Connect your apps to see your weekly story here.";
    }
    return parts.join(" ") + " You've been here before. You know how to find your way back.";
  })();

  // ── AI-generated observations ─────────────────────────────────────────────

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
    if (todaySteps)               lines.push(`Steps: ${todaySteps.total_steps.toLocaleString()}`);
    if (todayMeetings !== null)  lines.push(`Meetings today: ${todayMeetings}`);
    if (afterHoursCount > 0)     lines.push(`After-hours meetings this week: ${afterHoursCount}`);
    if (meetings.length > 0)     lines.push(`Total meetings this week: ${meetings.length}`);
    if (screenTime.lateNightMinutes !== null && screenTime.lateNightMinutes > 0)
      lines.push(`Late-night screen time: ${fmtMinutes(screenTime.lateNightMinutes)}`);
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

    setIsLoadingAI(true);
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
      .finally(() => { setIsLoadingAI(false); aiCallActive.current = false; });
  }, [signalDataReady, user?.user_id, aiRefreshKey]); // signal values captured at effect-run time

  const displayInsights = aiPatterns
    ? aiPatterns.insights.map(({ category, text }) => ({
        icon: (CATEGORY_ICON[category] ?? 'information-circle-outline') as keyof typeof Ionicons.glyphMap,
        text,
      }))
    : insights;

  // ── Render ────────────────────────────────────────────────────────────────

  if (view === 'signals') {
    return <SignalsView signals={ALL_SIGNALS} onBack={() => setView('main')} />;
  }

  if (!anyConnected && !isCheckingStatus) {
    return <EmptyState onOpenSettings={onOpenSettings} />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="rgba(255,255,255,0.45)"
        />
      }
    >
      <Text style={styles.title}>Patterns</Text>

      {/* ── Weekly Recap CTA ──────────────────────────────────────────── */}
      <TouchableOpacity
        style={styles.recapCard}
        onPress={() => navigation.navigate('WeeklyRecap')}
        activeOpacity={0.85}
      >
        <View style={styles.recapIconWrap}>
          <Ionicons name="sparkles-outline" size={20} color="rgba(255,255,255,0.95)" />
        </View>
        <View style={styles.recapBody}>
          <Text style={styles.recapTitle}>Weekly Recap</Text>
          <Text style={styles.recapSub}>Your week, looking back — a story in a few taps</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.55)" />
      </TouchableOpacity>

      {/* ── This Week ─────────────────────────────────────────────────── */}
      <View style={styles.weekCard}>
        <Text style={styles.sectionLabel}>THIS WEEK</Text>
        <Text style={[styles.weekText, isLoadingAI && !aiPatterns && styles.weekTextLoading]}>
          {aiPatterns?.narrative ?? weeklyNarrative}
        </Text>
      </View>

      {/* ── Screen time permission banner (Android only, shown until granted) ── */}
      {screenTime.supported && !screenTime.hasPermission && (
        <TouchableOpacity
          style={styles.permissionBanner}
          onPress={() => onOpenSettings('connected-services')}
          activeOpacity={0.8}
        >
          <Ionicons name="phone-portrait-outline" size={18} color="rgba(255,255,255,0.85)" />
          <View style={styles.permissionBannerBody}>
            <Text style={styles.permissionBannerTitle}>Screen Time signals are off</Text>
            <Text style={styles.permissionBannerSub}>
              Go to your phone's Settings {'>'} Apps {'>'} Special access {'>'} Usage access, then enable it for Reviel
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.35)" />
        </TouchableOpacity>
      )}

      {/* ── Today's Signals ───────────────────────────────────────────── */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionLabel}>TODAY'S SIGNALS</Text>
        <TouchableOpacity style={styles.seeAllBtn} onPress={() => setView('signals')} activeOpacity={0.7}>
          <Text style={styles.seeAllText}>See All</Text>
          <Ionicons name="arrow-forward" size={13} color="rgba(255,255,255,0.55)" />
        </TouchableOpacity>
      </View>

      <View style={styles.signalGrid}>
        {summarySignals.length > 0
          ? summarySignals.map(sig => (
              <View key={sig.id} style={styles.signalCard}>
                <Ionicons name={sig.icon} size={20} color="rgba(255,255,255,0.7)" />
                <Text style={styles.signalValue}>
                  {sig.value}
                  {sig.unit ? <Text style={styles.signalUnit}> {sig.unit}</Text> : null}
                </Text>
                <Text style={styles.signalLabel}>{sig.label}</Text>
              </View>
            ))
          : [0, 1, 2, 3].map(i => (
              <View key={i} style={[styles.signalCard, styles.signalCardSkeleton]} />
            ))
        }
      </View>

      {/* ── Today's Meetings ──────────────────────────────────────────── */}
      {calendarConnected && (
        <>
          <Text style={[styles.sectionLabel, styles.noticesLabel]}>TODAY'S MEETINGS</Text>
          {todayMeetingsList.length === 0 ? (
            <View style={styles.emptyMeetingsCard}>
              <Ionicons name="calendar-outline" size={20} color="rgba(255,255,255,0.25)" />
              <Text style={styles.emptyMeetingsText}>No meetings scheduled for today</Text>
            </View>
          ) : (
            <View style={styles.meetingsList}>
              {todayMeetingsList.map((m, i) => (
                <View key={m.id ?? i} style={styles.meetingRow}>
                  <View style={styles.meetingDot} />
                  <View style={styles.meetingBody}>
                    <Text style={styles.meetingTitle} numberOfLines={1}>{m.summary}</Text>
                    {(m.meeting_time || m.start) ? (
                      <Text style={styles.meetingTime}>
                        {m.meeting_time ?? new Date(m.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                      </Text>
                    ) : null}
                  </View>
                  {m.reason ? (
                    <View style={styles.afterHoursBadge}>
                      <Text style={styles.afterHoursBadgeText}>After hours</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {/* ── Work Details ──────────────────────────────────────────────── */}
      {calendarConnected && workDetails && (
        <>
          <Text style={[styles.sectionLabel, styles.noticesLabel]}>WORK SCHEDULE</Text>
          <View style={styles.workCard}>
            <View style={styles.workRow}>
              <Ionicons name="time-outline" size={16} color="rgba(255,255,255,0.55)" />
              <Text style={styles.workLabel}>Start</Text>
              <Text style={styles.workValue}>{workDetails.work_start}</Text>
            </View>
            <View style={styles.workDivider} />
            <View style={styles.workRow}>
              <Ionicons name="time-outline" size={16} color="rgba(255,255,255,0.55)" />
              <Text style={styles.workLabel}>End</Text>
              <Text style={styles.workValue}>{workDetails.work_end}</Text>
            </View>
            <View style={styles.workDivider} />
            <View style={styles.workRow}>
              <Ionicons name="globe-outline" size={16} color="rgba(255,255,255,0.55)" />
              <Text style={styles.workLabel}>Timezone</Text>
              <Text style={styles.workValue}>{workDetails.timezone}</Text>
            </View>
          </View>
        </>
      )}

      {/* ── What I've Noticed ─────────────────────────────────────────── */}
      {displayInsights.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, styles.noticesLabel]}>WHAT I'VE NOTICED</Text>
          <View style={styles.insightsList}>
            {displayInsights.map((insight, i) => (
              <View key={i} style={styles.insightRow}>
                <View style={styles.insightIconWrap}>
                  <Ionicons name={insight.icon} size={16} color="rgba(255,255,255,0.75)" />
                </View>
                <Text style={styles.insightText}>{insight.text}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      {/* ── Reach Out CTA ─────────────────────────────────────────────── */}
      {showReachOutCTA && (
        <TouchableOpacity
          style={[styles.reachOutCard, isCrisis && styles.reachOutCardCrisis]}
          onPress={onGoToReachOut}
          activeOpacity={0.82}
        >
          <View style={styles.reachOutIconWrap}>
            <Ionicons name="people-outline" size={20} color={isCrisis ? '#fca5a5' : 'rgba(255,255,255,0.85)'} />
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
          <Ionicons name="chevron-forward" size={16} color={isCrisis ? '#fca5a5' : 'rgba(255,255,255,0.35)'} />
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const CARD_BG     = 'rgba(255,255,255,0.07)';
const CARD_BORDER = 'rgba(255,255,255,0.1)';

const styles = StyleSheet.create({
  container: { flex: 1 },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
  },
  signalsScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },

  // ── Signals-view header ──
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: { fontSize: 17, fontWeight: '600', color: '#fff', letterSpacing: 0.2 },
  navSpacer: { width: 38 },

  // ── Main view ──
  title: { fontSize: 28, fontWeight: '700', color: '#fff', marginBottom: 18 },

  // ── Weekly recap CTA ──
  recapCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(124,124,240,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(124,124,240,0.3)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  recapIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(124,124,240,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  recapBody: { flex: 1, gap: 3 },
  recapTitle: { fontSize: 15, fontWeight: '700', color: '#fff' },
  recapSub: { fontSize: 12, color: 'rgba(255,255,255,0.6)', lineHeight: 17 },

  // ── This week card ──
  weekCard: {
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 18,
    padding: 18,
    marginBottom: 24,
    gap: 10,
  },
  weekText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.72)',
    lineHeight: 24,
  },
  weekTextLoading: {
    color: 'rgba(255,255,255,0.35)',
  },

  // ── Section labels + row ──
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.9,
    marginBottom: 12,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  seeAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seeAllText: { fontSize: 13, color: 'rgba(255,255,255,0.55)', fontWeight: '500' },

  // ── Signal grid ──
  signalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  signalCard: {
    width: '47.5%',
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },
  signalCardDim: { opacity: 0.4 },
  signalCardSkeleton: { height: 100, opacity: 0.25 },
  signalValue: { fontSize: 26, fontWeight: '700', color: '#fff', lineHeight: 32 },
  signalValueDim: { fontSize: 22, color: 'rgba(255,255,255,0.4)' },
  signalUnit: { fontSize: 14, fontWeight: '400', color: 'rgba(255,255,255,0.55)' },
  signalLabel: { fontSize: 13, color: 'rgba(255,255,255,0.5)' },
  signalLabelDim: { color: 'rgba(255,255,255,0.3)' },

  // ── Today's meetings ──
  emptyMeetingsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  emptyMeetingsText: { fontSize: 14, color: 'rgba(255,255,255,0.35)' },
  meetingsList: {
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 24,
  },
  meetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  meetingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.45)',
    flexShrink: 0,
  },
  meetingBody: { flex: 1 },
  meetingTitle: { fontSize: 14, fontWeight: '500', color: 'rgba(255,255,255,0.85)', marginBottom: 2 },
  meetingTime: { fontSize: 12, color: 'rgba(255,255,255,0.4)' },
  afterHoursBadge: {
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  afterHoursBadgeText: { fontSize: 11, color: '#fca5a5', fontWeight: '600' },

  // ── Work schedule ──
  workCard: {
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 24,
  },
  workRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  workDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.06)', marginHorizontal: 16 },
  workLabel: { flex: 1, fontSize: 14, color: 'rgba(255,255,255,0.5)' },
  workValue: { fontSize: 14, fontWeight: '500', color: 'rgba(255,255,255,0.85)' },

  // ── Insights ──
  noticesLabel: { marginTop: 4 },
  insightsList: { gap: 10 },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    padding: 16,
  },
  insightIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  insightText: { flex: 1, fontSize: 14, color: 'rgba(255,255,255,0.78)', lineHeight: 22 },

  // ── Reach Out CTA ──
  reachOutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  reachOutCardCrisis: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderColor: 'rgba(239,68,68,0.35)',
  },
  reachOutIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reachOutBody: { flex: 1, gap: 3 },
  reachOutTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.9)',
  },
  reachOutTitleCrisis: { color: '#fca5a5' },
  reachOutSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 18,
  },

  // ── Empty state ──
  emptyContainer: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 12,
  },
  emptySubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  integrationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    width: '100%',
    marginBottom: 32,
  },
  integrationCard: {
    width: '47.5%',
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  integrationTitle: { fontSize: 14, fontWeight: '600', color: '#fff' },
  integrationSub: { fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 18 },
  goButton: {
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
  },
  goButtonText: { fontSize: 16, fontWeight: '600', color: '#0a1220' },

  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  permissionBannerBody: { flex: 1 },
  permissionBannerTitle: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.9)' },
  permissionBannerSub:   { fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 2 },
});

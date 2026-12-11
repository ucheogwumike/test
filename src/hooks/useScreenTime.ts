import { useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import { screenTimeApi } from '../api/account';
import { addLocalDays, median, startOfLocalDay } from '../utils/dates';
import { loadScreenTimePrefs, saveScreenTimePrefs, subscribeScreenTimePrefs } from '../lib/screenTimePrefs';
import {
  getIOSTodayPeaks, getIOSUsual, isIOSActivityAvailable, isIOSAuthorized,
  recordIOSHistory, requestIOSAuthorization, startIOSMonitoring, stopIOSMonitoring,
  subscribeIOSActivity, pollAuthorizationStatus,
} from '../lib/deviceActivity';
import { registerScreenTimeIOSTask, unregisterScreenTimeIOSTask } from '../tasks/screenTimeIOSTask';

export interface AppUsageMinutes {
  packageName: string;
  minutes: number;
}

export interface DoomscrollSession {
  start: number;   // epoch ms
  end: number;
  minutes: number;
}

/** Median of the previous days, each clipped to the same time of day as now. */
export interface ScreenTimeUsual {
  totalMinutes: number;
  lateNightMinutes: number;
  doomscrollingEpisodes: number;
  doomscrollingMinutes: number;
  days: number;
}

const HISTORY_DAYS = 7;
const MIN_USUAL_DAYS = 3;

export interface ScreenTimeData {
  supported: boolean;       // this platform has an implementation at all
  enabled: boolean;         // user opted in via settings
  hasPermission: boolean;
  totalMinutes: number | null;        // app foreground time
  screenOnMinutes: number | null;     // device screen-on time
  idleMinutes: number | null;         // screen on, no tracked app foregrounded
  unlockCount: number | null;
  lateNightMinutes: number | null;
  longestSessionMinutes: number | null;
  doomscrollingEpisodes: number | null;
  doomscrollingMinutes: number | null;
  doomscrollingScore: number | null;  // 0–100 heuristic severity
  topApps: AppUsageMinutes[];
  doomscrollSessions: DoomscrollSession[];
  usual: ScreenTimeUsual | null;
  isLoading: boolean;
}

function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export { fmtMinutes };

const EMPTY: ScreenTimeData = {
  supported: false,
  enabled: false,
  hasPermission: false,
  totalMinutes: null,
  screenOnMinutes: null,
  idleMinutes: null,
  unlockCount: null,
  lateNightMinutes: null,
  longestSessionMinutes: null,
  doomscrollingEpisodes: null,
  doomscrollingMinutes: null,
  doomscrollingScore: null,
  topApps: [],
  doomscrollSessions: [],
  usual: null,
  isLoading: false,
};

type ScreenTimeModule = typeof import('expo-screen-time').default;

// Usage-stats retention is short (about a week), so one range query covers it.
// Failing to read history must never break today's numbers.
async function computeUsual(ScreenTime: ScreenTimeModule, feedApps: string[]): Promise<ScreenTimeUsual | null> {
  try {
    const { detectDoomscroll, summarizeSessions } = await import('expo-screen-time');
    const now = new Date();
    const todayStart = startOfLocalDay(now);
    const sinceMidnight = +now - +todayStart;
    const sessions = await ScreenTime.getSessions({
      start: +addLocalDays(todayStart, -HISTORY_DAYS),
      end: +todayStart,
    });

    const perDay = [] as { total: number; late: number; eps: number; doomMs: number }[];
    for (let i = 1; i <= HISTORY_DAYS; i++) {
      const dayStart = +addLocalDays(todayStart, -i);
      const cutoff = dayStart + sinceMidnight;
      const clipped = sessions
        .filter(x => x.end > dayStart && x.start < cutoff)
        .map(x => {
          const start = Math.max(x.start, dayStart);
          const end = Math.min(x.end, cutoff);
          return { ...x, start, end, durationMs: end - start };
        });
      const sum = summarizeSessions(clipped);
      if (sum.totalScreenTimeMs <= 0) continue;
      const doom = detectDoomscroll(clipped, { feedApps });
      perDay.push({ total: sum.totalScreenTimeMs, late: sum.lateNightUsageMs, eps: doom.episodes, doomMs: doom.totalMs });
    }
    if (perDay.length < MIN_USUAL_DAYS) return null;

    const m = (f: (d: (typeof perDay)[number]) => number) => median(perDay.map(f)) ?? 0;
    return {
      totalMinutes: Math.round(m(d => d.total) / 60_000),
      lateNightMinutes: Math.round(m(d => d.late) / 60_000),
      doomscrollingEpisodes: Math.round(m(d => d.eps)),
      doomscrollingMinutes: Math.round(m(d => d.doomMs) / 60_000),
      days: perDay.length,
    };
  } catch {
    return null;
  }
}

// iOS can only ever see the apps the user picked in the FamilyActivityPicker
// (src/screens/app/settings/ScreenTimeSettingsScreen.tsx), never the whole
// device, so totalMinutes/screenOnMinutes/unlockCount/topApps stay null —
// Apple gives no API for them to a third-party app at all. Every number
// here is a coarse threshold step, not a measured minute (see
// src/lib/deviceActivity.ts for why).
async function fetchIOS(prefs: Awaited<ReturnType<typeof loadScreenTimePrefs>>): Promise<ScreenTimeData> {
  const hasPermission = isIOSAuthorized();
  if (!hasPermission || !prefs.iosFeedSelection) {
    return { ...EMPTY, supported: true, enabled: true, hasPermission };
  }

  await recordIOSHistory();
  const peaks = getIOSTodayPeaks();
  const usualRaw = await getIOSUsual();
  const usual: ScreenTimeUsual | null = usualRaw ? { totalMinutes: 0, ...usualRaw } : null;

  const episodes = peaks.dayEpisodes;
  const doomscrollingMinutes = peaks.dayMinutes;
  const doomscrollingScore = Math.min(100, Math.round(episodes * 20 + doomscrollingMinutes * 1.5));

  const data: ScreenTimeData = {
    ...EMPTY,
    supported: true,
    enabled: true,
    hasPermission: true,
    lateNightMinutes: peaks.nightMinutes,
    doomscrollingEpisodes: episodes,
    doomscrollingMinutes,
    doomscrollingScore,
    usual,
    isLoading: false,
  };

  screenTimeApi.save({
    total_screen_time_ms: 0,
    late_night_usage_ms: peaks.nightMinutes * 60_000,
    doomscrolling_sessions: episodes,
  }).catch(() => {});

  return data;
}

export function useScreenTime(): ScreenTimeData & {
  requestPermission: () => void;
  refresh: () => Promise<void>;
  /** iOS only: persists the FamilyActivityPicker selection and (re)starts monitoring against it. */
  confirmIOSSelection: (selection: string) => Promise<void>;
} {
  const [state, setState] = useState<ScreenTimeData>(EMPTY);

  const fetch = useCallback(async () => {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;

    const prefs = await loadScreenTimePrefs();
    if (!prefs.enabled) {
      // User has opted out — don't touch usage stats or sync anything.
      if (Platform.OS === 'ios') { stopIOSMonitoring(); unregisterScreenTimeIOSTask(); }
      setState({ ...EMPTY, supported: true, enabled: false });
      return;
    }

    if (Platform.OS === 'ios') {
      setState(s => ({ ...s, isLoading: true }));
      try {
        if (prefs.iosFeedSelection) registerScreenTimeIOSTask();
        setState(await fetchIOS(prefs));
      } catch {
        setState(s => ({ ...s, supported: false, isLoading: false }));
      }
      return;
    }

    setState(s => ({ ...s, isLoading: true }));
    try {
      // Dynamic import so the module error is caught gracefully on iOS / Expo Go
      const ScreenTime = (await import('expo-screen-time')).default;
      const stats = await ScreenTime.getDailyStats({
        doomscroll: { feedApps: prefs.trackedApps },
      });

      if (!stats.hasPermission) {
        // Don't wipe a previously-good read on a transient permission blip
        // (Android's AppOps check can flake to MODE_DEFAULT right after grant).
        setState(s => (s.hasPermission ? s : { ...EMPTY, supported: true, enabled: true }));
        return;
      }

      const toMin = (ms: number) => Math.round(ms / 60_000);
      const usual = await computeUsual(ScreenTime, prefs.trackedApps);
      setState({
        supported: true,
        enabled: true,
        hasPermission: true,
        totalMinutes: toMin(stats.totalScreenTimeMs),
        screenOnMinutes: toMin(stats.screenOnMs),
        idleMinutes: toMin(stats.idleMs),
        unlockCount: stats.unlockCount,
        lateNightMinutes: toMin(stats.lateNightUsageMs),
        longestSessionMinutes: toMin(stats.longestSessionMs),
        doomscrollingEpisodes: stats.doomscroll.episodes,
        doomscrollingMinutes: toMin(stats.doomscroll.totalMs),
        doomscrollingScore: stats.doomscroll.score,
        topApps: stats.topApps.map(a => ({ packageName: a.packageName, minutes: toMin(a.totalMs) })),
        doomscrollSessions: stats.doomscroll.sessions.map(x => ({
          start: x.start, end: x.end, minutes: Math.max(1, toMin(x.durationMs)),
        })),
        usual,
        isLoading: false,
      });

      screenTimeApi.save({
        total_screen_time_ms:   stats.totalScreenTimeMs,
        late_night_usage_ms:    stats.lateNightUsageMs,
        doomscrolling_sessions: stats.doomscroll.episodes,
      }).catch(() => {});
    } catch {
      setState(s => ({ ...s, supported: false, isLoading: false }));
    }
  }, []);

  useEffect(() => { fetch(); }, []);

  // Re-fetch whenever the user changes their screen-time prefs elsewhere.
  useEffect(() => subscribeScreenTimePrefs(() => { fetch(); }), [fetch]);

  // The only time Apple tells JS anything is a live DeviceActivityMonitor
  // callback while the app is open — catch it and refresh right away instead
  // of waiting for the next manual refresh or background-task run.
  useEffect(() => subscribeIOSActivity(() => { fetch(); }), [fetch]);

  const requestPermission = useCallback(async () => {
    if (Platform.OS === 'ios') {
      if (!isIOSActivityAvailable()) return;
      try {
        await requestIOSAuthorization();
        await pollAuthorizationStatus();
        fetch();
      } catch {}
      return;
    }
    if (Platform.OS !== 'android') return;
    try {
      const ScreenTime = (await import('expo-screen-time')).default;
      ScreenTime.requestPermission();
      // Poll once after a short delay so the UI updates if user grants immediately
      setTimeout(fetch, 2000);
    } catch {}
  }, [fetch]);

  const confirmIOSSelection = useCallback(async (selection: string) => {
    if (Platform.OS !== 'ios') return;
    await startIOSMonitoring(selection);
    const prefs = await loadScreenTimePrefs();
    // Triggers the subscribeScreenTimePrefs listener above, which re-fetches
    // and (since iosFeedSelection is now set) registers the background task.
    await saveScreenTimePrefs({ ...prefs, iosFeedSelection: selection });
  }, []);

  return { ...state, requestPermission, refresh: fetch, confirmIOSSelection };
}

import { useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import { screenTimeApi } from '../api/account';
import { loadScreenTimePrefs, subscribeScreenTimePrefs } from '../lib/screenTimePrefs';

export interface AppUsageMinutes {
  packageName: string;
  minutes: number;
}

export interface ScreenTimeData {
  supported: boolean;       // Android only — iOS always false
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
  isLoading: false,
};

export function useScreenTime(): ScreenTimeData & {
  requestPermission: () => void;
  refresh: () => Promise<void>;
} {
  const [state, setState] = useState<ScreenTimeData>(EMPTY);

  const fetch = useCallback(async () => {
    if (Platform.OS !== 'android') return;

    const prefs = await loadScreenTimePrefs();
    if (!prefs.enabled) {
      // User has opted out — don't touch usage stats or sync anything.
      setState({ ...EMPTY, supported: true, enabled: false });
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

  const requestPermission = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    try {
      const ScreenTime = (await import('expo-screen-time')).default;
      ScreenTime.requestPermission();
      // Poll once after a short delay so the UI updates if user grants immediately
      setTimeout(fetch, 2000);
    } catch {}
  }, [fetch]);

  return { ...state, requestPermission, refresh: fetch };
}

import { useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import { screenTimeApi } from '../api/account';

export interface ScreenTimeData {
  supported: boolean;       // Android only — iOS always false
  hasPermission: boolean;
  totalMinutes: number | null;
  lateNightMinutes: number | null;
  doomscrollingSessions: number | null;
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

export function useScreenTime(): ScreenTimeData & {
  requestPermission: () => void;
  refresh: () => Promise<void>;
} {
  const [state, setState] = useState<ScreenTimeData>({
    supported: false,
    hasPermission: false,
    totalMinutes: null,
    lateNightMinutes: null,
    doomscrollingSessions: null,
    isLoading: false,
  });

  const fetch = useCallback(async () => {
    if (Platform.OS !== 'android') return;

    setState(s => ({ ...s, isLoading: true }));
    try {
      // Dynamic import so the module error is caught gracefully on iOS / Expo Go
      const ScreenTime = (await import('expo-screen-time')).default;
      const stats = await ScreenTime.getDailyStats();

      setState({
        supported: true,
        hasPermission: stats.hasPermission,
        totalMinutes: stats.hasPermission
          ? Math.round(stats.totalScreenTimeMs / 60_000)
          : null,
        lateNightMinutes: stats.hasPermission
          ? Math.round(stats.lateNightUsageMs / 60_000)
          : null,
        doomscrollingSessions: stats.hasPermission
          ? stats.doomscrollingSessions
          : null,
        isLoading: false,
      });

      if (stats.hasPermission) {
        screenTimeApi.save({
          total_screen_time_ms:   stats.totalScreenTimeMs,
          late_night_usage_ms:    stats.lateNightUsageMs,
          doomscrolling_sessions: stats.doomscrollingSessions,
        }).catch(() => {});
      }
    } catch {
      setState(s => ({ ...s, supported: false, isLoading: false }));
    }
  }, []);

  useEffect(() => { fetch(); }, []);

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

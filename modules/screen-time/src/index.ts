import { requireNativeModule } from 'expo-modules-core';

import {
  AppInfo,
  AppUsage,
  detectDoomscroll,
  DoomscrollOptions,
  DoomscrollResult,
  Session,
  summarizeSessions,
  SummaryOptions,
} from './analytics';

export * from './analytics';

export interface ScreenSummary {
  screenOnMs: number;
  unlockCount: number;
}

export interface SessionsQuery {
  /** Epoch ms. Defaults to midnight today. */
  start?: number;
  /** Epoch ms. Defaults to now. */
  end?: number;
  /** Include system / launcher / this app in the timeline. Default false. */
  includeSystemApps?: boolean;
}

// Raw native surface — dumb data provider, no analysis.
interface ScreenTimeNativeModule {
  hasPermission(): boolean;
  requestPermission(): void;
  getSessions(query?: SessionsQuery): Promise<Session[]>;
  getScreenSummary(query?: { start?: number; end?: number }): Promise<ScreenSummary>;
  getInstalledApps(options?: { includeIcons?: boolean }): Promise<AppInfo[]>;
}

const Native = requireNativeModule<ScreenTimeNativeModule>('ExpoScreenTime');

// ── Primitives ───────────────────────────────────────────────────────────────

export const hasPermission = (): boolean => Native.hasPermission();
export const requestPermission = (): void => Native.requestPermission();
export const getSessions = (query?: SessionsQuery): Promise<Session[]> =>
  Native.getSessions(query ?? {});
export const getScreenSummary = (query?: { start?: number; end?: number }): Promise<ScreenSummary> =>
  Native.getScreenSummary(query ?? {});
export const getInstalledApps = (options?: { includeIcons?: boolean }): Promise<AppInfo[]> =>
  Native.getInstalledApps(options ?? {});

// ── Convenience: one call → analysed day ─────────────────────────────────────

export interface DailyStatsOptions {
  summary?: SummaryOptions;
  doomscroll?: DoomscrollOptions;
}

export interface DailyStats {
  hasPermission: boolean;
  totalScreenTimeMs: number;
  screenOnMs: number;
  idleMs: number;           // screen on but no tracked app in foreground
  unlockCount: number;
  lateNightUsageMs: number;
  longestSessionMs: number;
  topApps: AppUsage[];
  doomscroll: DoomscrollResult;
  sessions: Session[];
}

/**
 * Fetches today's raw timeline once and derives everything in JS. For weekly /
 * monthly reports, call getSessions/getScreenSummary with a wider range and pass
 * the result straight to summarizeSessions / detectDoomscroll — no extra native
 * call needed.
 */
export async function getDailyStats(options: DailyStatsOptions = {}): Promise<DailyStats> {
  if (!Native.hasPermission()) {
    return {
      hasPermission: false,
      totalScreenTimeMs: 0,
      screenOnMs: 0,
      idleMs: 0,
      unlockCount: 0,
      lateNightUsageMs: 0,
      longestSessionMs: 0,
      topApps: [],
      doomscroll: { episodes: 0, totalMs: 0, sessions: [], score: 0 },
      sessions: [],
    };
  }

  const [sessions, screen] = await Promise.all([Native.getSessions({}), Native.getScreenSummary({})]);
  const summary = summarizeSessions(sessions, options.summary);
  const doomscroll = detectDoomscroll(sessions, options.doomscroll);

  return {
    hasPermission: true,
    totalScreenTimeMs: summary.totalScreenTimeMs,
    screenOnMs: screen.screenOnMs,
    idleMs: Math.max(0, screen.screenOnMs - summary.totalScreenTimeMs),
    unlockCount: screen.unlockCount,
    lateNightUsageMs: summary.lateNightUsageMs,
    longestSessionMs: summary.longestSessionMs,
    topApps: summary.topApps,
    doomscroll,
    sessions,
  };
}

export default {
  hasPermission,
  requestPermission,
  getSessions,
  getScreenSummary,
  getInstalledApps,
  getDailyStats,
};

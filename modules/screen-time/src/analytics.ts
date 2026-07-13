// Pure behavioural analysis over the raw session timeline. No native imports so
// these can be unit-tested and iterated on without touching Android code.

export interface Session {
  packageName: string;
  start: number; // epoch ms
  end: number;   // epoch ms
  durationMs: number;
}

export interface AppInfo {
  packageName: string;
  appName: string;
  icon?: string; // data:image/png;base64,...
}

export interface AppUsage {
  packageName: string;
  totalMs: number;
}

/** Common feed-style / infinite-scroll apps. Override via options. */
export const DEFAULT_FEED_APPS = [
  'com.google.android.youtube',
  'com.instagram.android',
  'com.zhiliaoapp.musically',   // TikTok (global)
  'com.ss.android.ugc.trill',   // TikTok (asia)
  'com.facebook.katana',
  'com.facebook.lite',
  'com.twitter.android',        // X / Twitter
  'com.reddit.frontpage',
  'com.snapchat.android',
  'com.pinterest',
  'com.linkedin.android',
  'com.google.android.apps.magazines',
];

// ── Summary ─────────────────────────────────────────────────────────────────

export interface SummaryOptions {
  /** Hour (0–23) the night window opens. Default 22. */
  nightStartHour?: number;
  /** Hour (0–23) the night window closes the next morning. Default 6. */
  nightEndHour?: number;
  /** Max apps in the `topApps` breakdown. Default 5. */
  topAppsLimit?: number;
}

export interface SessionSummary {
  totalScreenTimeMs: number;
  lateNightUsageMs: number;
  longestSessionMs: number;
  topApps: AppUsage[];
}

export function summarizeSessions(sessions: Session[], opts: SummaryOptions = {}): SessionSummary {
  const nightStart = opts.nightStartHour ?? 22;
  const nightEnd = opts.nightEndHour ?? 6;
  const limit = opts.topAppsLimit ?? 5;

  let totalScreenTimeMs = 0;
  let lateNightUsageMs = 0;
  let longestSessionMs = 0;
  const byApp = new Map<string, number>();

  for (const s of sessions) {
    totalScreenTimeMs += s.durationMs;
    if (s.durationMs > longestSessionMs) longestSessionMs = s.durationMs;
    byApp.set(s.packageName, (byApp.get(s.packageName) ?? 0) + s.durationMs);
    lateNightUsageMs += nightOverlapMs(s.start, s.end, nightStart, nightEnd);
  }

  const topApps = [...byApp.entries()]
    .map(([packageName, totalMs]) => ({ packageName, totalMs }))
    .sort((a, b) => b.totalMs - a.totalMs)
    .slice(0, limit);

  return { totalScreenTimeMs, lateNightUsageMs, longestSessionMs, topApps };
}

/**
 * Milliseconds of [start, end] that fall inside the recurring night window.
 * Handles windows that wrap past midnight (e.g. 22:00 → 06:00).
 */
export function nightOverlapMs(start: number, end: number, nightStartHour: number, nightEndHour: number): number {
  let overlap = 0;
  // Walk each local day the session might intersect a night window on. Start a
  // day early so a session beginning after midnight still hits the prior night.
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);
  cursor.setDate(cursor.getDate() - 1);

  while (cursor.getTime() <= end) {
    const ns = new Date(cursor);
    ns.setHours(nightStartHour, 0, 0, 0);
    const ne = new Date(cursor);
    if (nightStartHour < nightEndHour) {
      ne.setHours(nightEndHour, 0, 0, 0);           // same-day window
    } else {
      ne.setDate(ne.getDate() + 1);
      ne.setHours(nightEndHour, 0, 0, 0);           // wraps past midnight
    }
    overlap += Math.max(0, Math.min(end, ne.getTime()) - Math.max(start, ns.getTime()));
    cursor.setDate(cursor.getDate() + 1);
  }
  return overlap;
}

// ── Doomscroll detection ──────────────────────────────────────────────────

export interface DoomscrollOptions {
  /** Packages treated as feed apps. Default DEFAULT_FEED_APPS. */
  feedApps?: string[];
  /** Max gap between two feed sessions to still count as one episode. Default 5 min. */
  switchWindowMs?: number;
  /** Feed sessions in a run needed to flag an episode. Default 3. */
  minEpisodeSessions?: number;
  /** A single feed session this long is a binge episode on its own. Default 15 min. */
  bingeMs?: number;
  /** Ignore feed sessions shorter than this (accidental opens). Default 5 s. */
  minSessionMs?: number;
}

export interface DoomscrollResult {
  /** Number of doomscrolling episodes (rapid app-switching runs or single binges). */
  episodes: number;
  /** Total time spent inside those episodes. */
  totalMs: number;
  /** The feed sessions that made up the episodes. */
  sessions: Session[];
  /** Heuristic 0–100 severity for the period. */
  score: number;
}

/**
 * Doomscrolling is repeated / prolonged feed behaviour, not one short open.
 * We group feed-app sessions into runs separated by no more than `switchWindowMs`
 * (so Instagram → TikTok → Instagram → X reads as one episode, and time spent in
 * this app or on the home screen between them doesn't break the run). A run is an
 * episode when it has enough sessions OR its total time crosses the binge line.
 */
export function detectDoomscroll(sessions: Session[], opts: DoomscrollOptions = {}): DoomscrollResult {
  const feed = new Set(opts.feedApps ?? DEFAULT_FEED_APPS);
  const switchWindowMs = opts.switchWindowMs ?? 5 * 60_000;
  const minEpisodeSessions = opts.minEpisodeSessions ?? 3;
  const bingeMs = opts.bingeMs ?? 15 * 60_000;
  const minSessionMs = opts.minSessionMs ?? 5_000;

  const feedSessions = sessions
    .filter(s => feed.has(s.packageName) && s.durationMs >= minSessionMs)
    .sort((a, b) => a.start - b.start);

  let episodes = 0;
  let totalMs = 0;
  const episodeSessions: Session[] = [];

  let run: Session[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const runMs = run.reduce((sum, s) => sum + s.durationMs, 0);
    if (run.length >= minEpisodeSessions || runMs >= bingeMs) {
      episodes++;
      totalMs += runMs;
      episodeSessions.push(...run);
    }
    run = [];
  };

  for (const s of feedSessions) {
    const prev = run[run.length - 1];
    if (prev && s.start - prev.end > switchWindowMs) flush();
    run.push(s);
  }
  flush();

  // Heuristic severity: episode count weighted, plus time pressure, capped at 100.
  const score = Math.min(100, Math.round(episodes * 20 + (totalMs / 60_000) * 1.5));

  return { episodes, totalMs, sessions: episodeSessions, score };
}

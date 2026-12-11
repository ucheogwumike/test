import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  requestAuthorization as nativeRequestAuthorization,
  getAuthorizationStatus,
  pollAuthorizationStatus,
  AuthorizationStatus,
  startMonitoring,
  stopMonitoring,
  getEvents,
  onDeviceActivityMonitorEvent,
  isAvailable as nativeIsAvailable,
  DeviceActivitySelectionSheetView,
  activitySelectionMetadata,
  type EventParsed,
  type DeviceActivityEvent,
  type DeviceActivitySelectionEvent,
} from 'react-native-device-activity';
import { localDateKey, median } from '../utils/dates';

/**
 * iOS has no equivalent of Android's UsageStatsManager: a third-party app is
 * never told which app the user had open or for how long. The only signal
 * Apple's FamilyControls/DeviceActivity framework gives a host app is a
 * DeviceActivityMonitor extension firing when cumulative time inside a
 * user-picked app selection crosses one of a fixed set of duration
 * thresholds we define up front — a step function, not a measurement. Every
 * number this file produces is "at least this threshold, less than the
 * next one," never an exact minute count, and there is no way to see which
 * named app drove it (the picker's selection token is opaque even to us).
 *
 * We run two always-on monitors against whatever apps the user selects as
 * their "feed apps" (src/screens/app/settings/ScreenTimeSettingsScreen.tsx):
 *  - `nightFeed`: a schedule spanning 22:00→06:00, for late-night usage.
 *  - `dayFeed`: a schedule spanning the full day, as the doomscrolling proxy.
 *
 * Apple's extension persists only the *latest* crossing time per threshold
 * (it overwrites the same App Group UserDefaults key every time a recurring
 * schedule re-fires), so there is no native history to query — a quiet
 * night's numbers are gone forever once a later night overwrites them. We
 * compensate by recording a snapshot into AsyncStorage (`recordIOSHistory`)
 * every time we get a chance to run: on the live event listener, and from a
 * daily background task (src/tasks/screenTimeIOSTask.ts) so a session that
 * happens while the app isn't open still gets captured before it's
 * overwritten by the next one.
 */

export const ACTIVITY_NIGHT = 'nightFeed';
export const ACTIVITY_DAY = 'dayFeed';

const NIGHT_SCHEDULE = {
  intervalStart: { hour: 22, minute: 0 },
  intervalEnd: { hour: 6, minute: 0 },
  repeats: true,
};
const DAY_SCHEDULE = {
  intervalStart: { hour: 0, minute: 0 },
  intervalEnd: { hour: 23, minute: 59 },
  repeats: true,
};

// The buckets Apple will let us notice. Event names must stay free of
// underscores — getEvents() recovers them by splitting the UserDefaults key
// on "_" (see node_modules/react-native-device-activity/src/index.ts).
const THRESHOLD_MINUTES = [5, 10, 15, 20, 30, 45, 60, 90, 120];

function buildEvents(selection: string): DeviceActivityEvent[] {
  return THRESHOLD_MINUTES.map(n => ({
    familyActivitySelection: selection,
    threshold: { minute: n },
    eventName: `m${n}`,
  }));
}

function thresholdOf(eventName?: string): number {
  const match = /^m(\d+)$/.exec(eventName ?? '');
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * The night schedule crosses midnight, so a crossing logged at 2am belongs
 * to the night that started the evening before, not to today's date. Real
 * crossings only ever land in [22:00, 24:00) or [00:00, 06:00), so a single
 * "before 22:00 → yesterday" shift handles both an event timestamp and an
 * arbitrary "now" used to look up the most recent relevant night.
 */
function nightBucketKey(d: Date): string {
  const shifted = new Date(d);
  if (shifted.getHours() < 22) shifted.setDate(shifted.getDate() - 1);
  return localDateKey(shifted);
}

function peaksForBucket(events: EventParsed[], bucketKeyOf: (d: Date) => string, bucketKey: string) {
  const inBucket = events.filter(e => e.callbackName === 'eventDidReachThreshold' && e.eventName && bucketKeyOf(e.lastCalledAt) === bucketKey);
  const minutes = inBucket.reduce((max, e) => Math.max(max, thresholdOf(e.eventName)), 0);
  return { minutes, episodes: inBucket.length };
}

export interface IOSTodayPeaks {
  nightMinutes: number;
  nightEpisodes: number;
  dayMinutes: number;
  dayEpisodes: number;
}

const ZERO_PEAKS: IOSTodayPeaks = { nightMinutes: 0, nightEpisodes: 0, dayMinutes: 0, dayEpisodes: 0 };

export function getIOSTodayPeaks(): IOSTodayPeaks {
  if (Platform.OS !== 'ios') return ZERO_PEAKS;
  const now = new Date();
  const night = peaksForBucket(getEvents(ACTIVITY_NIGHT), nightBucketKey, nightBucketKey(now));
  const day = peaksForBucket(getEvents(ACTIVITY_DAY), localDateKey, localDateKey(now));
  return { nightMinutes: night.minutes, nightEpisodes: night.episodes, dayMinutes: day.minutes, dayEpisodes: day.episodes };
}

// ── Authorization & monitoring control ──────────────────────────────────────

export function isIOSActivityAvailable(): boolean {
  return Platform.OS === 'ios' && nativeIsAvailable();
}

export async function requestIOSAuthorization(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await nativeRequestAuthorization('individual');
}

export function isIOSAuthorized(): boolean {
  return Platform.OS === 'ios' && getAuthorizationStatus() === AuthorizationStatus.approved;
}

export { pollAuthorizationStatus, DeviceActivitySelectionSheetView };
export type { DeviceActivitySelectionEvent };

/** Apple never gives a bundle ID or name back for a selection, but it will
 * tell us how many apps/categories/domains are in one, which is enough for
 * a "12 apps selected" label without ever knowing which 12. */
export function describeIOSSelection(selection: string | null): { applicationCount: number; categoryCount: number } {
  if (Platform.OS !== 'ios' || !selection) return { applicationCount: 0, categoryCount: 0 };
  const meta = activitySelectionMetadata({ activitySelectionToken: selection });
  return { applicationCount: meta?.applicationCount ?? 0, categoryCount: meta?.categoryCount ?? 0 };
}

export async function startIOSMonitoring(selection: string): Promise<void> {
  if (Platform.OS !== 'ios' || !selection) return;
  await Promise.all([
    startMonitoring(ACTIVITY_NIGHT, NIGHT_SCHEDULE, buildEvents(selection)),
    startMonitoring(ACTIVITY_DAY, DAY_SCHEDULE, buildEvents(selection)),
  ]);
}

export function stopIOSMonitoring(): void {
  if (Platform.OS !== 'ios') return;
  stopMonitoring([ACTIVITY_NIGHT, ACTIVITY_DAY]);
}

// ── Local history, since Apple keeps none ───────────────────────────────────

const HISTORY_KEY = 'screenTimeIOSHistory.v1';
const HISTORY_DAYS = 7;
const MIN_USUAL_DAYS = 3;

interface HistoryEntry {
  nightMinutes?: number;
  nightEpisodes?: number;
  dayMinutes?: number;
  dayEpisodes?: number;
}
type History = Record<string, HistoryEntry>;

async function loadHistory(): Promise<History> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function pruneHistory(history: History): History {
  const keys = Object.keys(history).sort().reverse().slice(0, HISTORY_DAYS + 1);
  const pruned: History = {};
  for (const k of keys) pruned[k] = history[k];
  return pruned;
}

/**
 * Snapshots the current threshold crossings into local history before the
 * next recurring interval can overwrite them. Safe to call as often as we
 * get the chance to — it only ever upserts today's (and, for the night
 * bucket, possibly yesterday's) entry.
 */
export async function recordIOSHistory(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    const now = new Date();
    const nightKey = nightBucketKey(now);
    const dayKey = localDateKey(now);
    const night = peaksForBucket(getEvents(ACTIVITY_NIGHT), nightBucketKey, nightKey);
    const day = peaksForBucket(getEvents(ACTIVITY_DAY), localDateKey, dayKey);

    const history = await loadHistory();
    history[nightKey] = { ...history[nightKey], nightMinutes: night.minutes, nightEpisodes: night.episodes };
    history[dayKey] = { ...history[dayKey], dayMinutes: day.minutes, dayEpisodes: day.episodes };
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(pruneHistory(history)));
  } catch {
    // local history is a nice-to-have ("usual") — never let it break today's numbers
  }
}

export interface IOSUsual {
  lateNightMinutes: number;
  doomscrollingEpisodes: number;
  doomscrollingMinutes: number;
  days: number;
}

/** Median of past days' peaks, excluding whatever bucket "now" falls into. */
export async function getIOSUsual(): Promise<IOSUsual | null> {
  if (Platform.OS !== 'ios') return null;
  const now = new Date();
  const excluded = new Set([localDateKey(now), nightBucketKey(now)]);
  const history = await loadHistory();
  const entries = Object.entries(history).filter(([date]) => !excluded.has(date));
  if (entries.length < MIN_USUAL_DAYS) return null;

  const m = (f: (e: HistoryEntry) => number) => median(entries.map(([, e]) => f(e))) ?? 0;
  return {
    lateNightMinutes: Math.round(m(e => e.nightMinutes ?? 0)),
    doomscrollingMinutes: Math.round(m(e => e.dayMinutes ?? 0)),
    doomscrollingEpisodes: Math.round(m(e => e.dayEpisodes ?? 0)),
    days: entries.length,
  };
}

/** Fires on every DeviceActivityMonitor callback while the app is alive — the
 * only time this library can tell JS anything (see module doc comment). */
export function subscribeIOSActivity(onChange: () => void): () => void {
  if (Platform.OS !== 'ios') return () => {};
  const sub = onDeviceActivityMonitorEvent(() => {
    recordIOSHistory().finally(onChange);
  });
  return () => sub.remove();
}

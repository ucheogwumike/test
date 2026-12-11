import { Platform } from 'react-native';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { presenceApi, appleCalendarApi, spotifyApi, weatherApi, calendarsAggregatorApi } from '../api/account';
import { secureStore } from '../utils/secureStore';
import { loadScreenTimePrefs } from '../lib/screenTimePrefs';
import { calendarApiFor } from '../lib/calendarSources';
import type { CalendarSource } from '../lib/calendarSources';
import type {
  ConnectedIntegrationsMeta,
  Meeting,
  MeetingDensity,
  PresenceCheckInPayload,
  PresenceMeeting,
  PresenceSignal,
  PresenceSaveResult,
  WorkDetails,
} from '../types/api';

/**
 * Builds and sends one presence check-in.
 *
 * Everything here has to survive running **headless** — the background task
 * spins up a bare JS context with no store, no navigation and no mounted
 * views, so nothing in this file may read Redux or React state. The two
 * pieces of session state it needs are read straight from where they're
 * persisted:
 *
 *   - the JWT            → SecureStore (see utils/secureStore)
 *   - which integrations are connected → the cached user's
 *     `meta_data.connected_integrations` in AsyncStorage
 *
 * Signal collection is entirely best-effort: every source is raced against a
 * timeout and a failure just means that signal is omitted. `captured_at` is
 * the only field the backend actually requires, so a check-in that manages to
 * read nothing at all is still worth sending — it records that the device was
 * alive at that hour.
 */

const TAG = '[Presence]';

/** Mirrors integrationsSlice's HEALTH_SOURCE_KEY — the health source is picked
 * in the foreground app and persisted, so a headless run can honour it. */
const HEALTH_SOURCE_KEY = 'reviel_health_source';
type HealthSource = 'api' | 'health_connect' | 'healthkit';

/** Per-request ceiling for the network calls made while gathering. Well under
 * the client-wide 65s default — a background window won't wait that long. */
const GATHER_TIMEOUT_MS = 12_000;

/** Hard ceiling on the whole gather phase, so one wedged native read can't
 * burn the entire background execution window before we get to the POST. */
const GATHER_BUDGET_MS = 25_000;

/** The POST itself gets its own, more generous budget — having collected the
 * data, it's worth waiting a bit longer to actually deliver it. */
const SEND_TIMEOUT_MS = 20_000;

/** Tags every request this file makes as coming from the headless check-in,
 * so reportApiFailure (lib/sentry.ts) knows a "no response" here is Android
 * cutting background network access, not an incident — see the client.ts
 * type doc for isBackgroundTask. */
const BG_REQUEST = { isBackgroundTask: true } as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Resolves to null instead of rejecting/hanging. Every collector goes through
 * this, so one dead source can never fail or stall the whole check-in. */
async function attempt<T>(label: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await Promise.race([
      fn(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), GATHER_TIMEOUT_MS)),
    ]);
  } catch (e: any) {
    console.log(`${TAG} ${label} unavailable:`, e?.message ?? e);
    return null;
  }
}

function round(value: number, decimals = 0): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

async function getHealthSource(): Promise<HealthSource | null> {
  const stored = (await AsyncStorage.getItem(HEALTH_SOURCE_KEY)) as HealthSource | null;
  // Health Connect doesn't exist on iOS — a stored value there is stale state
  // from before this device's build supported HealthKit.
  if (Platform.OS === 'ios' && stored === 'health_connect') return null;
  return stored;
}

async function getConnectedIntegrations(): Promise<ConnectedIntegrationsMeta> {
  const user = await secureStore.getUser();
  return (user?.meta_data?.connected_integrations ?? {}) as ConnectedIntegrationsMeta;
}

/** A meeting counts as after-hours when the calendar API said so for today. */
function toPresenceMeeting(m: Meeting, afterHoursIds: Set<string>): PresenceMeeting {
  return {
    id: m.id,
    title: m.summary,
    start: m.start,
    after_hours: afterHoursIds.has(m.id),
  };
}

// ─── Collectors ───────────────────────────────────────────────────────────────

interface HealthReadings {
  hrv: number | null;
  hr: number | null;
  sleepHours: number | null;
  steps: number | null;
}

/** The slice of healthConnect/healthKit this file uses — the two modules
 * expose the same reader surface, so collectHealth can treat them alike. */
type HealthReader = Pick<
  typeof import('./healthKit'),
  'checkPermissions' | 'readHRV' | 'readHeartRate' | 'readSleep' | 'readSteps'
>;

/**
 * Reads today's health numbers from whichever source the user connected.
 *
 * Note both native sources can legitimately come back empty in the background:
 * HealthKit refuses to answer while the device is locked, and Health Connect
 * needs its permissions to still be granted. That's expected, not an error —
 * the signals are simply omitted and the next check-in tries again.
 */
async function collectHealth(source: HealthSource | null): Promise<HealthReadings> {
  const empty: HealthReadings = { hrv: null, hr: null, sleepHours: null, steps: null };
  if (!source) return empty;

  const today = new Date().toISOString().split('T')[0];

  if (source === 'health_connect' || source === 'healthkit') {
    // Imported on demand, not at module scope. Both wrap a native module that
    // only exists on one platform (Health Connect on Android, HealthKit on
    // iOS), and this file is loaded by the headless background context via
    // index.ts — so a throw at import time would take down the task before it
    // could run. Same reasoning as useScreenTime's dynamic expo-screen-time
    // import. It also keeps the background startup path to just what it uses.
    const native = await attempt<HealthReader>('health module', () =>
      source === 'health_connect' ? import('./healthConnect') : import('./healthKit'),
    );
    if (!native) return empty;

    const granted = await attempt('health permissions', () => native.checkPermissions());
    if (!granted) return empty;

    const [hrv, heartRate, sleep, steps] = await Promise.all([
      attempt('hrv', () => native.readHRV(today)),
      attempt('heart rate', () => native.readHeartRate(24)),
      attempt('sleep', () => native.readSleep(1)),
      attempt('steps', () => native.readSteps(1)),
    ]);

    const bpms = heartRate?.readings?.map((r) => r.bpm).filter((b) => typeof b === 'number') ?? [];

    return {
      hrv: hrv?.value != null ? round(hrv.value) : null,
      hr: bpms.length ? round(bpms.reduce((a, b) => a + b, 0) / bpms.length) : null,
      sleepHours: sleep ? round(sleep.total_sleep_minutes / 60, 1) : null,
      steps: steps?.total_steps ?? null,
    };
  }

  // source === 'api' — Google Health, already server-side. The backend prefers
  // its own Google reading over anything we send for these ids anyway, so
  // there's nothing to gain from round-tripping it back up here.
  return empty;
}

interface CalendarReadings {
  todayMeetings: PresenceMeeting[];
  /** Meeting *density* for today, matching the Patterns tab's "Meeting
   * Density" tile — the density endpoint's count, not `todayMeetings.length`.
   * The two can legitimately disagree (density counts all-day and declined
   * events differently), so the tile and the check-in must read the same one. */
  meetingDensity: number | null;
  afterHoursCount: number | null;
  workDetails: WorkDetails | null;
}

async function collectCalendar(sources: CalendarSource[]): Promise<CalendarReadings> {
  const empty: CalendarReadings = {
    todayMeetings: [], meetingDensity: null, afterHoursCount: null, workDetails: null,
  };
  if (sources.length === 0) return empty;

  // Apple Calendar has no OAuth/backend-side sync — re-read on-device events
  // and push them before reading, same as integrationsSlice's
  // syncAppleCalendarEvents. Dynamically imported: this file runs headless,
  // and a native module must not load at module scope there (same reasoning
  // as the healthKit/healthConnect imports in collectHealth).
  if (sources.includes('apple_calendar')) {
    const appleCalendar = await attempt('apple calendar module', () => import('./appleCalendar'));
    if (appleCalendar) {
      const events = await attempt('apple calendar events', () => appleCalendar.readEvents());
      if (events) await attempt('apple calendar sync', () => appleCalendarApi.sync(events, BG_REQUEST));
    }
  }

  const now = new Date();
  const today = now.toISOString().split('T')[0];
  // The after-hours endpoint treats a same-day start/end range as an empty
  // window, so widen it to [today, tomorrow] and filter client-side — same
  // workaround as integrationsSlice's fetchTodayAfterHours.
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const opts = { timeout: GATHER_TIMEOUT_MS, ...BG_REQUEST };

  // One aggregator call per signal — the backend already merges + de-dupes
  // across every connected provider AND every account within a provider
  // (multiple Google accounts included), so there's nothing left to fan out
  // or merge client-side. Work details still come straight from the primary
  // Google calendar's endpoint — the aggregator is read-only for meetings.
  const [meetingsRes, densityRes, afterHoursRes, workRes] = await Promise.all([
    attempt('meetings', () => calendarsAggregatorApi.getMeetings(today, today, opts)),
    attempt('meeting density', () => calendarsAggregatorApi.getMeetingDensity(today, opts)),
    attempt('after hours', () => calendarsAggregatorApi.getAfterHours(today, tomorrow, opts)),
    attempt('work details', () => calendarApiFor(sources[0]).getWorkDetails(opts)),
  ]);

  const meetings = ((meetingsRes?.data?.data as any)?.events ?? []) as Meeting[];
  const afterHoursToday = afterHoursRes
    ? (((afterHoursRes.data?.data as any)?.after_hours_meetings ?? []) as Meeting[])
        .filter((m) => m.start?.startsWith(today))
    : [];
  const afterHoursIds = new Set(afterHoursToday.map((m) => m.id));
  const density = densityRes?.data?.data as unknown as MeetingDensity | undefined;

  return {
    todayMeetings: meetings.map((m) => toPresenceMeeting(m, afterHoursIds)),
    meetingDensity: density?.total_meeting_count ?? null,
    afterHoursCount: afterHoursRes ? afterHoursToday.length : null,
    workDetails: workRes?.data?.data?.work_details ?? null,
  };
}

interface ScreenTimeReadings {
  totalMinutes: number | null;
  lateNightMinutes: number | null;
  /** Episode *count*, matching the Patterns tab's "Doomscrolling" tile. */
  doomscrollEpisodes: number | null;
  doomscrollMinutes: number | null;
}

/** Android only, and only when the user opted in — iOS has no equivalent and
 * the module throws on import there (see lib/screenTimePrefs). */
async function collectScreenTime(): Promise<ScreenTimeReadings> {
  const empty: ScreenTimeReadings = {
    totalMinutes: null, lateNightMinutes: null, doomscrollEpisodes: null, doomscrollMinutes: null,
  };
  if (Platform.OS !== 'android') return empty;

  const prefs = await loadScreenTimePrefs();
  if (!prefs.enabled) return empty;

  const stats = await attempt('screen time', async () => {
    const ScreenTime = (await import('expo-screen-time')).default;
    return ScreenTime.getDailyStats({ doomscroll: { feedApps: prefs.trackedApps } });
  });
  if (!stats?.hasPermission) return empty;

  const toMin = (ms: number) => Math.round(ms / 60_000);
  return {
    totalMinutes: toMin(stats.totalScreenTimeMs),
    lateNightMinutes: toMin(stats.lateNightUsageMs),
    doomscrollEpisodes: stats.doomscroll.episodes,
    doomscrollMinutes: toMin(stats.doomscroll.totalMs),
  };
}

// ─── Snapshot ─────────────────────────────────────────────────────────────────

/**
 * Gathers everything the device can currently see into one check-in body.
 * Signals with no reading are dropped rather than sent as null, so the
 * backend's compose step falls through to whatever it already has instead of
 * overwriting a good value with an empty one.
 */
export async function buildPresenceSnapshot(
  interval: string,
  source: string,
): Promise<PresenceCheckInPayload> {
  const capturedAt = new Date().toISOString();

  const [connected, healthSource] = await Promise.all([
    getConnectedIntegrations(),
    getHealthSource(),
  ]);

  const healthConnected = connected.health?.connected ?? false;
  const spotifyConnected = connected.spotify?.connected ?? false;
  // `sources` may be absent on meta written before multi-calendar support
  // shipped — back then `connected: true` always meant Google (the only
  // source onboarding ever connected), so fall back to that rather than
  // silently dropping calendar signal until the next status refresh heals it
  // (see ConnectedServicesScreen's refresh, which re-syncs meta with the
  // real source list).
  const calendarSources: CalendarSource[] = (
    connected.calendar?.sources ?? (connected.calendar?.connected ? ['api'] : [])
  )
    // Apple Calendar doesn't exist on Android — stale meta only.
    .filter((s) => Platform.OS === 'ios' || s !== 'apple_calendar');
  const calendarConnected = calendarSources.length > 0;

  const gather = Promise.all([
    collectHealth(healthConnected ? healthSource : null),
    collectCalendar(calendarSources),
    collectScreenTime(),
    // Cached weather deliberately, not a fresh reading: a live fix needs
    // location, and foreground-only permission (all this app ever requests)
    // gives nothing while backgrounded. The cached value needs no permission.
    attempt('weather', () => weatherApi.getCached({ timeout: GATHER_TIMEOUT_MS, ...BG_REQUEST })),
    spotifyConnected
      ? attempt('spotify', () => spotifyApi.getListeningData({ timeout: GATHER_TIMEOUT_MS, ...BG_REQUEST }))
      : Promise.resolve(null),
  ]);

  // Whatever hasn't finished inside the budget is abandoned — a partial
  // check-in beats a check-in the OS kills before it ever reaches the POST.
  const gathered = await Promise.race([
    gather,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), GATHER_BUDGET_MS)),
  ]);

  if (!gathered) {
    console.log(`${TAG} gather exceeded ${GATHER_BUDGET_MS}ms — sending a bare check-in`);
    return { captured_at: capturedAt, interval, source, screen: { signals: [] } };
  }

  const [health, calendar, screenTime, weatherRes, spotifyRes] = gathered;

  const signals: PresenceSignal[] = [];
  const push = (signal: PresenceSignal) => {
    if (signal.value !== null && signal.value !== undefined) signals.push(signal);
  };

  // ── Integrations side ──
  // Labels and units mirror the Patterns tab's tiles, and the values are the
  // same readings — just kept numeric. The tab formats for display
  // ("5,400", "2h 30m", "68°F"); the backend wants the raw number plus a unit,
  // and re-formatting on read is the consumer's job.
  push({ id: 'hrv',   label: 'HRV',        value: health.hrv,        unit: 'ms',    connected: healthConnected });
  push({ id: 'hr',    label: 'Resting HR', value: health.hr,         unit: 'bpm',   connected: healthConnected });
  push({ id: 'sleep', label: 'Sleep',      value: health.sleepHours, unit: 'hrs',   connected: healthConnected });
  push({ id: 'steps', label: 'Steps',      value: health.steps,      unit: 'steps', connected: healthConnected });

  push({
    id: 'meetings', label: 'Meeting Density',
    value: calendar.meetingDensity, unit: 'meetings', connected: calendarConnected,
  });

  const weather = weatherRes?.data?.data;
  push({
    id: 'weather', label: 'Weather',
    // Celsius, as the weather API returns it — the tab's °F is a display
    // conversion. Unit-tagged so the consumer never has to guess which scale.
    value: weather
      ? {
          temp: round(weather.weather.temperature_celsius),
          condition: weather.weather.condition,
          feels_like: round(weather.weather.feels_like_celsius),
          humidity: weather.weather.humidity_percent,
          uv_index: weather.weather.uv_index,
        }
      : null,
    unit: '°C',
    connected: !!weather,
  });

  const listening = spotifyRes?.data?.data;
  const topArtist = listening?.top_artists?.[0];
  const recentTrack = listening?.recently_played?.[0];
  push({
    id: 'spotify', label: 'Top Artist',
    value: topArtist ? { artist: topArtist.name } : null,
    connected: spotifyConnected,
  });
  push({
    id: 'spotify2', label: 'Recent Track',
    value: recentTrack ? { track: recentTrack.name, artist: recentTrack.artist } : null,
    connected: spotifyConnected,
  });

  // ── Profile side (behavioural — device-only, never Google-backed) ──
  push({ id: 'screentime',     label: 'Screen Time',      value: screenTime.totalMinutes,      unit: 'min' });
  push({ id: 'latenight',      label: 'Late night usage', value: screenTime.lateNightMinutes,  unit: 'min' });
  push({
    id: 'doomscroll', label: 'Doomscrolling',
    value: screenTime.doomscrollEpisodes,
    unit: screenTime.doomscrollEpisodes === 1 ? 'session' : 'sessions',
  });
  push({ id: 'doomscrolltime', label: 'Doomscroll time', value: screenTime.doomscrollMinutes, unit: 'min' });
  push({
    id: 'afterhours', label: 'After hours meetings',
    value: calendar.afterHoursCount, unit: 'meetings', connected: calendarConnected,
  });

  return {
    captured_at: capturedAt,
    interval,
    source,
    screen: {
      signals,
      today_meetings: calendar.todayMeetings,
      // Omitted entirely rather than sent as null — see the note above about
      // not overwriting a good server-side value with an empty one.
      ...(calendar.workDetails ? { work_details: calendar.workDetails } : {}),
    },
  };
}

// ─── Send ─────────────────────────────────────────────────────────────────────

export type PresenceCheckInOutcome =
  /** Posted. `count` is the number of snapshots now in the 3-day buffer. */
  | { status: 'sent'; count: number }
  /** No session on this device — nothing to send, and nothing to retry. */
  | { status: 'skipped'; reason: 'no-session' }
  /** Device-level connectivity was confirmed absent before any call went out
   * — skipped rather than attempted, so this hour costs nothing and reports
   * nothing. The app-level restriction Android applies to backgrounded apps
   * can't be seen this way (the device itself still has a network), so a
   * "sent" attempt can still legitimately fail with no response; that case
   * is handled by isBackgroundTask on the requests themselves, not here. */
  | { status: 'skipped'; reason: 'no-network' }
  | { status: 'failed'; reason: string };

/**
 * Builds a snapshot and POSTs it.
 *
 * The token is read from SecureStore and attached per-request rather than
 * relying on `apiClient.defaults.headers.common.Authorization`: that default
 * is set by authSlice when the store hydrates, which never happens in a
 * headless background launch.
 *
 * A 401 here is left alone deliberately — `skipAuthHandler` keeps it from
 * reaching the global sign-out handler, which would otherwise log the user out
 * from a background task with no UI to explain why.
 */
export async function sendPresenceCheckIn(
  { interval = 'hourly', source = 'background_check_in' }: { interval?: string; source?: string } = {},
): Promise<PresenceCheckInOutcome> {
  const token = await secureStore.getToken();
  if (!token) {
    console.log(`${TAG} no stored session — skipping check-in`);
    return { status: 'skipped', reason: 'no-session' };
  }

  // Cheap check before spending the gather budget on calls that would just
  // time out. `isInternetReachable` is only trusted when it's definitively
  // false — `undefined` means the OS hasn't told us either way, and skipping
  // on that would drop check-ins that could have gone through fine.
  const netState = await attempt('network state', () => Network.getNetworkStateAsync());
  if (netState?.isInternetReachable === false) {
    console.log(`${TAG} no network — skipping check-in`);
    return { status: 'skipped', reason: 'no-network' };
  }

  try {
    const payload = await buildPresenceSnapshot(interval, source);

    const { data } = await presenceApi.save(payload, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: SEND_TIMEOUT_MS,
      skipAuthHandler: true,
      ...BG_REQUEST,
    });

    const result = data.data as PresenceSaveResult | undefined;
    const count = result?.count ?? 0;
    console.log(`${TAG} check-in sent — ${payload.screen?.signals?.length ?? 0} signals, buffer at ${count}`);
    return { status: 'sent', count };
  } catch (e: any) {
    const reason = e?.response?.data?.message ?? e?.message ?? 'unknown error';
    console.log(`${TAG} check-in failed:`, reason);
    return { status: 'failed', reason };
  }
}

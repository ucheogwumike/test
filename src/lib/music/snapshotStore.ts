import AsyncStorage from '@react-native-async-storage/async-storage';
import { localDateKey } from '../../utils/dates';
import type { MusicContext, MusicEvent, ProviderListeningData } from './types';

const LAST_SNAPSHOT_KEY = 'reviel_music_last_snapshot';
const KNOWN_DATES_KEY = 'reviel_music_known_dates';
const eventsKey = (date: string) => `reviel_music_events_${date}`;

// Spotify's track/artist objects aren't reliably id-backed through the
// backend's listening payload (see the v2 listening route — some fields come
// back as names only), so keys fall back to a normalized name when no id is
// present. Name collisions are a known limitation until the backend sends ids
// consistently. `name` is typed as a required string, but some payload items
// (e.g. podcast episodes with no artist) send it as null/undefined in
// practice — normalize defensively rather than crash diffAndRecordSnapshot.
function normalize(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase();
}

export function trackKeyFor(id: string | undefined, name: string): string {
  return id ? `id:${id}` : `name:${normalize(name)}`;
}

export function artistKeyFor(id: string | undefined, name: string): string {
  return id ? `id:${id}` : `name:${normalize(name)}`;
}

interface LastSnapshot {
  // ISO timestamp of the newest `played_at` seen so far, used to find only
  // the recently_played entries that are new since the last poll.
  lastPlayedAt: string | null;
  // Fallback de-dup for recently_played items with no played_at.
  lastSeenTrackKeys: string[];
}

async function readLastSnapshot(): Promise<LastSnapshot> {
  const raw = await AsyncStorage.getItem(LAST_SNAPSHOT_KEY);
  if (!raw) return { lastPlayedAt: null, lastSeenTrackKeys: [] };
  try {
    return JSON.parse(raw) as LastSnapshot;
  } catch {
    return { lastPlayedAt: null, lastSeenTrackKeys: [] };
  }
}

async function writeLastSnapshot(snapshot: LastSnapshot): Promise<void> {
  await AsyncStorage.setItem(LAST_SNAPSHOT_KEY, JSON.stringify(snapshot));
}

export async function getEventsForDate(date: string): Promise<MusicEvent[]> {
  const raw = await AsyncStorage.getItem(eventsKey(date));
  if (!raw) return [];
  try {
    return JSON.parse(raw) as MusicEvent[];
  } catch {
    return [];
  }
}

async function appendEventsForDate(date: string, events: MusicEvent[]): Promise<void> {
  if (events.length === 0) return;
  const existing = await getEventsForDate(date);
  await AsyncStorage.setItem(eventsKey(date), JSON.stringify([...existing, ...events]));

  const rawDates = await AsyncStorage.getItem(KNOWN_DATES_KEY);
  const known: string[] = rawDates ? JSON.parse(rawDates) : [];
  if (!known.includes(date)) {
    known.push(date);
    await AsyncStorage.setItem(KNOWN_DATES_KEY, JSON.stringify(known));
  }
}

export async function getKnownDates(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(KNOWN_DATES_KEY);
  return raw ? JSON.parse(raw) : [];
}

// Drops raw per-day event logs older than `keepDays` — once a day's
// DailyMusicSummary has been built and queued, the raw events behind it don't
// need to stay around (mirrors the plan's "aggregate once per day, keep the
// backend as the durable history" principle, just applied locally).
export async function pruneEventsOlderThan(keepDays: number): Promise<void> {
  const known = await getKnownDates();
  const cutoff = localDateKey(new Date(Date.now() - keepDays * 24 * 60 * 60 * 1000));
  const toDrop = known.filter(d => d < cutoff);
  if (toDrop.length === 0) return;
  await AsyncStorage.multiRemove(toDrop.map(eventsKey));
  await AsyncStorage.setItem(KNOWN_DATES_KEY, JSON.stringify(known.filter(d => d >= cutoff)));
}

/**
 * Diffs a freshly-fetched listening snapshot against the last one seen and
 * records any new plays as MusicEvents for today. Returns the events recorded
 * (empty if nothing new since the last poll).
 */
export async function diffAndRecordSnapshot(
  listening: ProviderListeningData,
  context: MusicContext,
): Promise<MusicEvent[]> {
  const today = localDateKey();
  const last = await readLastSnapshot();
  const todaysExisting = await getEventsForDate(today);
  const seenTodayTrackKeys = new Set(todaysExisting.map(e => e.trackKey));

  // recently_played is newest-first per Spotify's convention — assumed to
  // hold for other providers too, unconfirmed for Apple Music.
  const candidates = listening.recently_played ?? [];
  const isNew = (playedAt: string | undefined, key: string) => {
    if (playedAt && last.lastPlayedAt) return playedAt > last.lastPlayedAt;
    if (playedAt && !last.lastPlayedAt) return true;
    return !last.lastSeenTrackKeys.includes(key);
  };

  const newEvents: MusicEvent[] = [];
  let newestPlayedAt = last.lastPlayedAt;

  for (const track of candidates) {
    const key = trackKeyFor(track.id, track.name);
    if (!isNew(track.playedAt, key)) continue;

    newEvents.push({
      trackKey: key,
      trackName: track.name,
      artistKey: artistKeyFor(undefined, track.artist),
      artistName: track.artist,
      genres: [],
      event: seenTodayTrackKeys.has(key) ? 'REPLAY' : 'PLAY',
      context,
      timestamp: track.playedAt ?? new Date().toISOString(),
    });
    seenTodayTrackKeys.add(key);
    if (track.playedAt && (!newestPlayedAt || track.playedAt > newestPlayedAt)) {
      newestPlayedAt = track.playedAt;
    }
  }

  if (newEvents.length > 0) {
    await appendEventsForDate(today, newEvents);
  }

  await writeLastSnapshot({
    lastPlayedAt: newestPlayedAt,
    lastSeenTrackKeys: candidates.map(t => trackKeyFor(t.id, t.name)),
  });

  return newEvents;
}

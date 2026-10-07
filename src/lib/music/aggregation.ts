import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SpotifyListeningData } from '../../types/api';
import { localDateKey } from '../../utils/dates';
import { aggregateArtistStats, aggregateContextStats, aggregateGenreStats } from './scoring';
import { getEventsForDate } from './snapshotStore';
import type { DailyMusicSummary } from './types';

// Bump this whenever the scoring weights in scoring.ts change, so a future
// backend consumer (POST /music/sync) can tell old rows from new ones apart
// (plan Section 20).
export const SCORE_VERSION = 1;

const SYNC_QUEUE_KEY = 'reviel_music_sync_queue';

export async function buildDailySummary(
  date: string,
  latestSnapshot: SpotifyListeningData | null,
): Promise<DailyMusicSummary> {
  const events = await getEventsForDate(date);
  return {
    date,
    scoreVersion: SCORE_VERSION,
    artists: aggregateArtistStats(events, latestSnapshot),
    genres: aggregateGenreStats(events, latestSnapshot),
    contexts: aggregateContextStats(events),
  };
}

async function readQueue(): Promise<DailyMusicSummary[]> {
  const raw = await AsyncStorage.getItem(SYNC_QUEUE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as DailyMusicSummary[];
  } catch {
    return [];
  }
}

// Upserts by date — matches the idempotency key (userId + date) the plan
// specifies for POST /music/sync, so re-queuing today's summary after a later
// poll just replaces the earlier version instead of duplicating it.
export async function queueSummaryForSync(summary: DailyMusicSummary): Promise<void> {
  const queue = await readQueue();
  const next = queue.filter(s => s.date !== summary.date);
  next.push(summary);
  await AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(next));
}

export async function getQueuedSummaries(): Promise<DailyMusicSummary[]> {
  return readQueue();
}

// Call once a queued summary has been POSTed and acknowledged.
export async function clearQueuedSummary(date: string): Promise<void> {
  const queue = await readQueue();
  await AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue.filter(s => s.date !== date)));
}

export async function buildAndQueueTodaySummary(
  latestSnapshot: SpotifyListeningData | null,
): Promise<DailyMusicSummary> {
  const summary = await buildDailySummary(localDateKey(), latestSnapshot);
  await queueSummaryForSync(summary);
  return summary;
}

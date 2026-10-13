import { localDateKey } from '../../utils/dates';
import { computeArtistScore, aggregateArtistStats, aggregateGenreStats } from './scoring';
import { getEventsForDate, getKnownDates } from './snapshotStore';
import type { ProviderListeningData } from './types';

export interface MusicGenreSlice {
  label: string;
  value: number; // percentage, 0–100
}

export interface MusicPatternsInsight {
  topArtistName: string | null;
  topGenreName: string | null;
  genreBreakdown: MusicGenreSlice[];
}

const EMPTY_INSIGHT: MusicPatternsInsight = { topArtistName: null, topGenreName: null, genreBreakdown: [] };

/**
 * Feeds the Patterns tab's Signals and Insight sections (see PatternsTab.tsx
 * and PatternsSections.tsx) — a thin read over the on-device engine's own
 * aggregation (scoring.ts), not a new computation path. Falls back to the
 * current listening snapshot alone when there's no multi-day history yet.
 */
export async function getMusicPatternsInsight(
  latestSnapshot: ProviderListeningData | null,
  windowDays = 30,
): Promise<MusicPatternsInsight> {
  if (!latestSnapshot) return EMPTY_INSIGHT;

  const cutoff = localDateKey(new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000));
  const dates = (await getKnownDates()).filter(d => d >= cutoff);
  const eventLists = await Promise.all(dates.map(getEventsForDate));
  const events = eventLists.flat();

  const artistStats = aggregateArtistStats(events, latestSnapshot);
  const genreStats = aggregateGenreStats(events, latestSnapshot);

  const topArtist = [...artistStats].sort((a, b) => computeArtistScore(b) - computeArtistScore(a))[0];

  const totalGenrePlays = genreStats.reduce((sum, g) => sum + g.plays, 0);
  const genreBreakdown = [...genreStats]
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 4)
    .map(g => ({
      label: g.genre.replace(/\b\w/g, c => c.toUpperCase()),
      value: totalGenrePlays > 0 ? Math.round((g.plays / totalGenrePlays) * 100) : 0,
    }));

  return {
    topArtistName: topArtist?.artistName ?? latestSnapshot.top_artists?.[0]?.name ?? null,
    topGenreName: genreBreakdown[0]?.label ?? null,
    genreBreakdown,
  };
}

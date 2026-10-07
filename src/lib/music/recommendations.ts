import type { SpotifyListeningData } from '../../types/api';
import { localDateKey, parseLocalDate, startOfLocalDay } from '../../utils/dates';
import { recencyFactor } from './scoring';
import { artistKeyFor, getEventsForDate, getKnownDates } from './snapshotStore';
import type { MusicContext, MusicEvent } from './types';

/**
 * Rule-based stand-in for the recommendation engine described in plan Section
 * 10, kept only until the LLM-based recommendation tool (agreed separately,
 * surfaced via the chat function-call) takes over. It implements the same
 * finalScore shape and 70/20/10 familiar/adjacent/discovery mix, but every
 * component is a best-effort approximation bounded by what the listening
 * snapshot actually exposes — see scoring.ts's comments on the same limits.
 */

const WEIGHTS = { artist: 0.3, genre: 0.2, context: 0.25, recency: 0.1, novelty: 0.15 };
const WINDOW_DAYS = 30;

export interface RecommendationCandidate {
  artistKey: string;
  artistName: string;
  genres: string[];
  finalScore: number;
  bucket: 'familiar' | 'adjacent' | 'discovery';
}

interface Accum {
  artistKey: string;
  artistName: string;
  genres: Set<string>;
  rawArtistScore: number;
  totalPlays: number;
  mostRecentDaysAgo: number;
  contextPlays: Map<MusicContext, number>;
}

function daysAgo(dateKey: string): number {
  const diffMs = startOfLocalDay().getTime() - parseLocalDate(dateKey).getTime();
  return Math.max(0, Math.round(diffMs / (24 * 60 * 60 * 1000)));
}

export async function computeRecommendationMix(
  latestSnapshot: SpotifyListeningData | null,
  windowDays: number = WINDOW_DAYS,
): Promise<RecommendationCandidate[]> {
  const cutoff = localDateKey(new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000));
  const dates = (await getKnownDates()).filter(d => d >= cutoff);

  const genresByArtistKey = new Map<string, string[]>();
  for (const artist of latestSnapshot?.top_artists ?? []) {
    genresByArtistKey.set(artistKeyFor(artist.id, artist.name), artist.genres ?? []);
  }

  const byArtist = new Map<string, Accum>();
  const get = (key: string, name: string): Accum => {
    let acc = byArtist.get(key);
    if (!acc) {
      acc = {
        artistKey: key,
        artistName: name,
        genres: new Set(genresByArtistKey.get(key) ?? []),
        rawArtistScore: 0,
        totalPlays: 0,
        mostRecentDaysAgo: Infinity,
        contextPlays: new Map(),
      };
      byArtist.set(key, acc);
    }
    return acc;
  };

  for (const date of dates) {
    const events: MusicEvent[] = await getEventsForDate(date);
    const factor = recencyFactor(daysAgo(date));
    for (const event of events) {
      const acc = get(event.artistKey, event.artistName);
      const weight = event.event === 'REPLAY' ? 5 : 1;
      acc.rawArtistScore += weight * factor;
      acc.totalPlays += 1;
      acc.mostRecentDaysAgo = Math.min(acc.mostRecentDaysAgo, daysAgo(date));
      acc.contextPlays.set(event.context, (acc.contextPlays.get(event.context) ?? 0) + 1);
    }
  }

  // Snapshot's own top lists are a strong same-day signal with no date to
  // anchor recency to, so they're folded in at full weight (factor 1).
  for (const track of latestSnapshot?.top_tracks ?? []) {
    const key = artistKeyFor(undefined, track.artist);
    get(key, track.artist).rawArtistScore += 3;
  }
  for (const artist of latestSnapshot?.top_artists ?? []) {
    const key = artistKeyFor(artist.id, artist.name);
    get(key, artist.name).rawArtistScore += 8;
  }

  if (byArtist.size === 0) return [];

  // Genre score per artist: average of (genre's total plays across the
  // window * 10), capped at 100.
  const genrePlayTotals = new Map<string, number>();
  for (const acc of byArtist.values()) {
    for (const genre of acc.genres) {
      genrePlayTotals.set(genre, (genrePlayTotals.get(genre) ?? 0) + acc.totalPlays);
    }
  }

  const candidates: RecommendationCandidate[] = Array.from(byArtist.values()).map(acc => {
    const genreScore = acc.genres.size
      ? Math.min(100, (Array.from(acc.genres).reduce((sum, g) => sum + (genrePlayTotals.get(g) ?? 0), 0) / acc.genres.size) * 10)
      : 0;
    const topContext = Array.from(acc.contextPlays.entries()).sort((a, b) => b[1] - a[1])[0];
    const contextScore = topContext ? Math.min(100, topContext[1] * 10) : 0;
    const recencyScore = acc.mostRecentDaysAgo === Infinity ? 0 : recencyFactor(acc.mostRecentDaysAgo) * 100;
    const noveltyScore = Math.max(0, 100 - Math.min(100, acc.totalPlays * 5));
    const artistScore = Math.min(100, acc.rawArtistScore * 5);

    const finalScore =
      artistScore * WEIGHTS.artist +
      genreScore * WEIGHTS.genre +
      contextScore * WEIGHTS.context +
      recencyScore * WEIGHTS.recency +
      noveltyScore * WEIGHTS.novelty;

    return {
      artistKey: acc.artistKey,
      artistName: acc.artistName,
      genres: Array.from(acc.genres),
      finalScore,
      bucket: 'familiar' as const, // reassigned below
    };
  });

  candidates.sort((a, b) => b.finalScore - a.finalScore);

  const familiarCount = Math.max(1, Math.round(candidates.length * 0.7));
  const adjacentCount = Math.round(candidates.length * 0.2);

  candidates.forEach((c, i) => {
    c.bucket = i < familiarCount ? 'familiar' : i < familiarCount + adjacentCount ? 'adjacent' : 'discovery';
  });

  return candidates;
}

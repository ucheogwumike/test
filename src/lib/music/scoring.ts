import type { SpotifyListeningData } from '../../types/api';
import { artistKeyFor } from './snapshotStore';
import type {
  ArtistDailyStat,
  ContextDailyStat,
  GenreDailyStat,
  MusicContext,
  MusicEvent,
} from './types';

// ─── Recency (plan Section 6) ──────────────────────────────────────────────
// Breakpoints from the plan's suggested decay table, linearly interpolated
// between them and held flat past 180 days.
const RECENCY_BREAKPOINTS: { days: number; factor: number }[] = [
  { days: 0, factor: 1.0 },
  { days: 7, factor: 0.9 },
  { days: 30, factor: 0.7 },
  { days: 90, factor: 0.4 },
  { days: 180, factor: 0.2 },
];

export function recencyFactor(daysAgo: number): number {
  if (daysAgo <= 0) return RECENCY_BREAKPOINTS[0].factor;
  for (let i = 1; i < RECENCY_BREAKPOINTS.length; i++) {
    const prev = RECENCY_BREAKPOINTS[i - 1];
    const curr = RECENCY_BREAKPOINTS[i];
    if (daysAgo <= curr.days) {
      const t = (daysAgo - prev.days) / (curr.days - prev.days);
      return prev.factor + (curr.factor - prev.factor) * t;
    }
  }
  return RECENCY_BREAKPOINTS[RECENCY_BREAKPOINTS.length - 1].factor;
}

// ─── Artist scoring (plan Section 5, adapted) ──────────────────────────────
// The original formula scores plays/completions/replays/saves/skips. Without
// the native playback SDK (see playback.ts) those last three aren't
// observable, so Spotify's own "top" rankings stand in as the strongest
// available engagement signal: appearing in top_artists approximates a SAVE
// (+8), each top_tracks appearance approximates a COMPLETE (+3), since
// Spotify only surfaces tracks/artists with sustained listening there.
export function computeArtistScore(stat: ArtistDailyStat): number {
  return (
    stat.plays * 1 +
    stat.replays * 5 +
    stat.inTopTracks * 3 +
    (stat.inTopArtists ? 8 : 0)
  );
}

export function aggregateArtistStats(
  events: MusicEvent[],
  snapshot: SpotifyListeningData | null,
): ArtistDailyStat[] {
  const byKey = new Map<string, ArtistDailyStat>();

  const get = (artistKey: string, artistName: string): ArtistDailyStat => {
    let stat = byKey.get(artistKey);
    if (!stat) {
      stat = { artistKey, artistName, plays: 0, replays: 0, inTopTracks: 0, inTopArtists: false };
      byKey.set(artistKey, stat);
    }
    return stat;
  };

  for (const event of events) {
    const stat = get(event.artistKey, event.artistName);
    if (event.event === 'REPLAY') stat.replays += 1;
    else stat.plays += 1;
  }

  if (snapshot) {
    for (const track of snapshot.top_tracks ?? []) {
      const key = artistKeyFor(undefined, track.artist);
      get(key, track.artist).inTopTracks += 1;
    }
    for (const artist of snapshot.top_artists ?? []) {
      const key = artistKeyFor(artist.id, artist.name);
      get(key, artist.name).inTopArtists = true;
    }
  }

  return Array.from(byKey.values());
}

// ─── Genre scoring (plan Section 8) ────────────────────────────────────────
// Genres only come from top_artists[].genres (the only place the listening
// payload exposes them) — mapped onto that day's plays via artist name match.
export function aggregateGenreStats(
  events: MusicEvent[],
  snapshot: SpotifyListeningData | null,
): GenreDailyStat[] {
  const genresByArtistKey = new Map<string, string[]>();
  for (const artist of snapshot?.top_artists ?? []) {
    genresByArtistKey.set(artistKeyFor(artist.id, artist.name), artist.genres ?? []);
  }

  const byGenre = new Map<string, { plays: number }>();
  for (const event of events) {
    const genres = genresByArtistKey.get(event.artistKey);
    if (!genres || genres.length === 0) continue;
    for (const genre of genres) {
      const entry = byGenre.get(genre) ?? { plays: 0 };
      entry.plays += 1;
      byGenre.set(genre, entry);
    }
  }

  return Array.from(byGenre.entries()).map(([genre, { plays }]) => ({
    genre,
    plays,
    score: plays * 10, // simple relative score until weighed against longer history
  }));
}

// ─── Context scoring (plan Section 7) ──────────────────────────────────────
export function aggregateContextStats(events: MusicEvent[]): Partial<Record<MusicContext, ContextDailyStat>> {
  const byContext = new Map<MusicContext, ContextDailyStat>();
  for (const event of events) {
    const entry = byContext.get(event.context) ?? { plays: 0, score: 0 };
    entry.plays += 1;
    entry.score = entry.plays * 10;
    byContext.set(event.context, entry);
  }
  return Object.fromEntries(byContext) as Partial<Record<MusicContext, ContextDailyStat>>;
}

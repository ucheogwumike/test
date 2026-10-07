export type MusicContext = 'GENERAL' | 'RUNNING' | 'WORKOUT' | 'FOOTBALL' | 'FOCUS' | 'RELAX';

export const MUSIC_CONTEXTS: MusicContext[] = ['GENERAL', 'RUNNING', 'WORKOUT', 'FOOTBALL', 'FOCUS', 'RELAX'];

// What's actually observable from spotifyApi.getListeningData() — a periodic
// snapshot (recently played + top tracks/artists), not a live playback stream.
// There is no SKIP/COMPLETE/SAVE signal without the native Spotify App Remote
// SDK (see playback.ts). PLAY is inferred by diffing `recently_played` against
// the last snapshot; REPLAY is inferred when the same track reappears the same day.
export type MusicEventType = 'PLAY' | 'REPLAY';

export interface MusicEvent {
  trackKey: string;
  trackName: string;
  artistKey: string;
  artistName: string;
  genres: string[];
  event: MusicEventType;
  context: MusicContext;
  timestamp: string; // ISO — played_at when Spotify provides it, else capture time
}

export interface ArtistDailyStat {
  artistKey: string;
  artistName: string;
  plays: number;
  replays: number;
  inTopTracks: number;   // count of this artist's tracks appearing in top_tracks this snapshot
  inTopArtists: boolean; // appeared in top_artists this snapshot
}

export interface GenreDailyStat {
  genre: string;
  plays: number;
  score: number;
}

export interface ContextDailyStat {
  plays: number;
  score: number;
}

export interface DailyMusicSummary {
  date: string; // local "YYYY-MM-DD", see utils/dates.localDateKey
  scoreVersion: number;
  artists: ArtistDailyStat[];
  genres: GenreDailyStat[];
  contexts: Partial<Record<MusicContext, ContextDailyStat>>;
}

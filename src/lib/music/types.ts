export type MusicContext = 'GENERAL' | 'RUNNING' | 'WORKOUT' | 'FOOTBALL' | 'FOCUS' | 'RELAX';

export const MUSIC_CONTEXTS: MusicContext[] = ['GENERAL', 'RUNNING', 'WORKOUT', 'FOOTBALL', 'FOCUS', 'RELAX'];

export type MusicProvider = 'spotify' | 'apple_music' | 'youtube_music';

// Unified shape the engine actually works with, normalized from whichever
// provider is connected (see providers.ts) — Spotify's SpotifyListeningData
// and Apple Music's AppleMusicListeningData both map into this. YouTube Music
// has no listening-history API at all (confirmed in the backend spec), so a
// connected-but-empty ProviderListeningData is the honest representation of
// it — there's nothing to diff events from until the shared music/sync pushes
// device-computed numbers instead.
export interface ProviderTrack {
  id?: string;
  name: string;
  artist: string;
  playedAt?: string;
}

export interface ProviderArtist {
  id?: string;
  name: string;
  genres?: string[];
}

export interface ProviderListeningData {
  provider: MusicProvider;
  recently_played: ProviderTrack[];
  top_tracks: ProviderTrack[];
  top_artists: ProviderArtist[];
}

// What's actually observable from a provider's listening snapshot — a
// periodic snapshot (recently played + top tracks/artists), not a live
// playback stream. There is no SKIP/COMPLETE/SAVE signal without a native
// playback SDK (Spotify App Remote only, see playback.ts — Apple Music and
// YouTube Music have none here). PLAY is inferred by diffing `recently_played`
// against the last snapshot; REPLAY is inferred when the same track reappears
// the same day.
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

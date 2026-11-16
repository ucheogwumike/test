export type MusicContext = 'GENERAL' | 'RUNNING' | 'WORKOUT' | 'FOOTBALL' | 'FOCUS' | 'RELAX';

export const MUSIC_CONTEXTS: MusicContext[] = ['GENERAL', 'RUNNING', 'WORKOUT', 'FOOTBALL', 'FOCUS', 'RELAX'];

export type MusicProvider = 'spotify' | 'apple_music' | 'youtube_music';

// Proposed backend contract for "click to play" (distinct from the
// listening-history sync above — this is per-track, resolved server-side
// across whatever platforms it found the track on, independent of which
// provider the user connected for sync). Draft; backend not shipped yet.
// Every field is nullable because resolution against a given platform's
// catalog can fail per-track even when that platform is otherwise supported.
export interface SpotifyPlaybackTarget {
  uri: string | null;              // spotify:track:<id> — native App Remote playback
  searchFallbackUrl: string | null; // open.spotify.com search/track link
}

export interface AppleMusicPlaybackTarget {
  catalogId: string | null; // unused on-device today; no Apple MusicKit play API exists here yet
  webUrl: string | null;    // music.apple.com link — opens the Apple Music app via Android/iOS App Links, or its web player
}

export interface YoutubeMusicPlaybackTarget {
  videoId: string | null;
  webUrl: string | null;           // music.youtube.com/watch?v=<id>
  searchFallbackUrl: string | null;
}

export interface DeezerPlaybackTarget {
  trackId: string | null;
  webUrl: string | null;
}

// Last-resort targets for services with no first-class entry above (Tidal,
// Amazon Music) plus a free-text query for a generic search fallback.
export interface IntentFallbackTarget {
  query: string;
  tidalUrl: string | null;
  amazonMusicUrl: string | null;
}

export interface PlaybackTargets {
  appleMusic?: AppleMusicPlaybackTarget | null;
  spotify?: SpotifyPlaybackTarget | null;
  youtubeMusic?: YoutubeMusicPlaybackTarget | null;
  deezer?: DeezerPlaybackTarget | null;
  intentFallback?: IntentFallbackTarget | null;
}

export interface BackendPlaybackTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration_ms?: number;
  artwork?: string;
  playback_targets: PlaybackTargets;
}

// Shape of IntelligenceResponse.payload (src/types/api.ts) when
// function === 'playMusic' — the AI chat's own "play a track" action,
// already live, and a flatter/separate contract from BackendPlaybackTrack
// above: the backend picks one provider server-side and returns only that
// provider's identifier, rather than every provider's target in one payload.
// Only `spotify_uri` is confirmed so far (seen in a live response) — add
// other providers' identifier fields here once they're confirmed too.
export interface PlayMusicPayload {
  title: string;
  artist: string;
  artwork_url?: string;
  kind?: string;
  provider: string;
  spotify_uri?: string | null;
}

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

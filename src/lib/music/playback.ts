import { Platform } from 'react-native';
import nowPlaying, { type NowPlayingTrack } from '../../../modules/now-playing/src';
import { SPOTIFY_CLIENT_ID, SPOTIFY_REMOTE_REDIRECT_URI } from '../../constants';
import type spotifyRemote from '../../../modules/spotify-remote/src';
import type { SpotifyPlayerState, ConnectionStatus, SpotifyContentItem } from '../../../modules/spotify-remote/src';

const NOOP_SUBSCRIPTION = { remove() {} };

export interface PlaybackTrack {
  trackName: string;
  artistName: string;
  isPaused: boolean;
  /** Only ever populated by the OS-level now-playing module (Android: any
   *  app; iOS: Apple Music only). Undefined when the active source is the
   *  Spotify App Remote fallback, which doesn't expose artwork. */
  artworkBase64?: string | null;
}

/**
 * Playback state/control (plan Section 21 / Phase 11). Two underlying
 * sources are merged here:
 *  - modules/now-playing: OS-level (Android: MediaSessionManager, sees any
 *    app's session, no per-app auth needed. iOS: MPMusicPlayerController,
 *    Apple Music / local library only).
 *  - modules/spotify-remote: Spotify's own on-device App Remote SDK, needing
 *    its own connect() auth handshake and the Spotify app installed. Still
 *    the ONLY way Spotify-on-iOS now-playing can surface (Apple's sandboxing
 *    blocks reading another app's now-playing state on iOS), and the only
 *    source for content browsing (getRecommendedContent) and playing a
 *    specific Spotify URI (play/connect) — those stay Spotify-only below.
 */
export interface MusicPlaybackService {
  isAvailable(): boolean;
  connect(playUri?: string): Promise<boolean>;
  disconnect(): void;
  play(spotifyUri: string): Promise<void>;
  // Plays uris[0], then enqueues the rest to play after it — Spotify-only
  // (used by Music V2's "mix" play button; see features/musicV2/play.ts).
  queueTracks(uris: string[]): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  skipNext(): Promise<void>;
  skipPrevious(): Promise<void>;
  getCurrentTrack(): Promise<PlaybackTrack | null>;
  onPlayerStateChanged(listener: (state: PlaybackTrack | null) => void): { remove(): void };
  onConnectionStatusChanged(listener: (status: ConnectionStatus) => void): { remove(): void };
  // "A mix of the user's recently played feed as well as personal
  // recommendations" per Spotify's own docs — not a literal playlist list.
  // Backs the Favorites tab in MusicLibrary.tsx.
  getRecommendedContent(): Promise<SpotifyContentItem[]>;
  // OS-level now-playing permission (Android: notification access; iOS:
  // MPMediaLibrary authorization) — separate from Spotify's own connect()
  // flow. Backs the inline CTA in NowPlaying.tsx.
  isNowPlayingSupported(): boolean;
  hasNowPlayingPermission(): boolean;
  requestNowPlayingPermission(): Promise<boolean>;
}

const NOT_CONFIGURED = 'EXPO_PUBLIC_SPOTIFY_CLIENT_ID is not set — see .env';

// Lazily and defensively required: this native module only exists once
// `node modules/spotify-remote/scripts/fetch-sdk.js` has vendored the SDK and
// the native project has been rebuilt. Importing it at module load time would
// crash every caller of src/lib/music (a much wider surface than this one
// feature) on any dev environment that hasn't done that yet.
function requireSpotifyRemote(): typeof spotifyRemote | null {
  try {
    return require('../../../modules/spotify-remote/src').default;
  } catch {
    return null;
  }
}

const toPlaybackTrack = (t: NowPlayingTrack | null): PlaybackTrack | null =>
  t == null ? null : {
    trackName: t.trackName,
    artistName: t.artistName,
    isPaused: !t.isPlaying,
    artworkBase64: t.artworkBase64,
  };

const spotifyToPlaybackTrack = (s: SpotifyPlayerState | null): PlaybackTrack | null =>
  s == null ? null : { trackName: s.trackName, artistName: s.artistName, isPaused: s.isPaused };

const sameTrack = (a: PlaybackTrack | null, b: PlaybackTrack | null): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.trackName === b.trackName && a.artistName === b.artistName && a.isPaused === b.isPaused;
};

// ── Merge state ──────────────────────────────────────────────────────────────
// Tracks which source most recently reported a track, so transport commands
// (pause/resume/skip) go to the right place without re-querying both sources
// on every call.
type Source = 'os' | 'spotify';
let lastOsTrack: PlaybackTrack | null = null;
let lastSpotifyTrack: PlaybackTrack | null = null;
let lastSource: Source | null = null;

// Android: the OS-level module wins whenever it has anything at all — it
// already sees Spotify's own session, so there's no reason to prefer the App
// Remote path once notification access is granted; that path only matters as
// a fallback while it hasn't been granted yet.
// iOS: the OS-level module only ever reflects Apple Music, so it wins only
// when it has a track; otherwise fall back to Spotify App Remote, the only
// way Spotify-on-iOS now-playing can appear at all. If both report a track,
// prefer whichever is actually playing over one that's merely paused/stale.
function pickEffective(): { track: PlaybackTrack | null; source: Source | null } {
  if (Platform.OS === 'android') {
    if (lastOsTrack) return { track: lastOsTrack, source: 'os' };
    return { track: lastSpotifyTrack, source: lastSpotifyTrack ? 'spotify' : null };
  }
  if (lastOsTrack && lastSpotifyTrack) {
    if (!lastOsTrack.isPaused) return { track: lastOsTrack, source: 'os' };
    if (!lastSpotifyTrack.isPaused) return { track: lastSpotifyTrack, source: 'spotify' };
    return { track: lastOsTrack, source: 'os' }; // both paused — arbitrary but stable
  }
  if (lastOsTrack) return { track: lastOsTrack, source: 'os' };
  if (lastSpotifyTrack) return { track: lastSpotifyTrack, source: 'spotify' };
  return { track: null, source: null };
}

// Sends a transport command to whichever source last reported the current
// track, falling back to Spotify when the OS module reports it has no
// active/controllable session (its functions return false in that case).
async function sendTransportCommand(
  osAction: () => boolean,
  spotifyAction: (remote: typeof spotifyRemote) => Promise<unknown>,
): Promise<void> {
  if (lastSource !== 'spotify' && nowPlaying.isSupported() && osAction()) return;
  const remote = requireSpotifyRemote();
  if (remote) await spotifyAction(remote);
}

export const musicPlaybackService: MusicPlaybackService = {
  isAvailable() {
    if (!SPOTIFY_CLIENT_ID) return false;
    return requireSpotifyRemote()?.isAvailable() ?? false;
  },

  async connect(playUri = '') {
    const native = requireSpotifyRemote();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    if (!SPOTIFY_CLIENT_ID) throw new Error(NOT_CONFIGURED);
    return native.connect(SPOTIFY_CLIENT_ID, SPOTIFY_REMOTE_REDIRECT_URI, playUri);
  },

  disconnect() {
    requireSpotifyRemote()?.disconnect();
  },

  async play(spotifyUri) {
    const native = requireSpotifyRemote();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    await native.play(spotifyUri);
  },

  async queueTracks(uris) {
    const native = requireSpotifyRemote();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    await native.queueTracks(uris);
  },

  async pause() {
    await sendTransportCommand(() => nowPlaying.pause(), (remote) => remote.pause());
  },

  async resume() {
    await sendTransportCommand(() => nowPlaying.play(), (remote) => remote.resume());
  },

  async skipNext() {
    await sendTransportCommand(() => nowPlaying.skipNext(), (remote) => remote.skipNext());
  },

  async skipPrevious() {
    await sendTransportCommand(() => nowPlaying.skipPrevious(), (remote) => remote.skipPrevious());
  },

  async getCurrentTrack() {
    lastOsTrack = toPlaybackTrack(await nowPlaying.getNowPlaying());
    const spotify = requireSpotifyRemote();
    lastSpotifyTrack = spotify ? spotifyToPlaybackTrack(await spotify.getCurrentTrack()) : null;
    const { track, source } = pickEffective();
    lastSource = source;
    return track;
  },

  onPlayerStateChanged(listener) {
    let current: PlaybackTrack | null = null;
    const emit = () => {
      const { track, source } = pickEffective();
      lastSource = source;
      if (!sameTrack(current, track)) {
        current = track;
        listener(track);
      }
    };

    const osSub = nowPlaying.onNowPlayingChanged((t) => { lastOsTrack = toPlaybackTrack(t); emit(); });
    const spotify = requireSpotifyRemote();
    const spotifySub = spotify
      ? spotify.addPlayerStateListener((s) => { lastSpotifyTrack = spotifyToPlaybackTrack(s); emit(); })
      : NOOP_SUBSCRIPTION;

    return {
      remove() {
        osSub.remove();
        spotifySub.remove();
      },
    };
  },

  onConnectionStatusChanged(listener) {
    return requireSpotifyRemote()?.addConnectionStatusListener(listener) ?? NOOP_SUBSCRIPTION;
  },

  async getRecommendedContent() {
    const native = requireSpotifyRemote();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    return native.getRecommendedContent();
  },

  isNowPlayingSupported() {
    return nowPlaying.isSupported();
  },

  hasNowPlayingPermission() {
    return nowPlaying.hasPermission();
  },

  requestNowPlayingPermission() {
    return nowPlaying.requestPermission();
  },
};

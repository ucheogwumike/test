import { SPOTIFY_CLIENT_ID, SPOTIFY_REMOTE_REDIRECT_URI } from '../../constants';
import type spotifyRemote from '../../../modules/spotify-remote/src';
import type { SpotifyPlayerState, ConnectionStatus, SpotifyContentItem } from '../../../modules/spotify-remote/src';

const NOOP_SUBSCRIPTION = { remove() {} };

/**
 * Playback state/control (plan Section 21 / Phase 11), via Spotify's native
 * App Remote SDK (modules/spotify-remote) — a different mechanism from
 * everything else in src/lib/music. It needs the Spotify app installed on
 * the device, its own on-device auth handshake (app-remote-control scope,
 * separate from the backend-mediated OAuth connection used elsewhere), and a
 * native build. See modules/spotify-remote/scripts/fetch-sdk.js — the SDK
 * binaries are vendored at build time, not committed to git.
 */
export interface MusicPlaybackService {
  isAvailable(): boolean;
  connect(playUri?: string): Promise<boolean>;
  disconnect(): void;
  play(spotifyUri: string): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  skipNext(): Promise<void>;
  skipPrevious(): Promise<void>;
  getCurrentTrack(): Promise<{ trackName: string; artistName: string; isPaused: boolean } | null>;
  onPlayerStateChanged(listener: (state: SpotifyPlayerState) => void): { remove(): void };
  onConnectionStatusChanged(listener: (status: ConnectionStatus) => void): { remove(): void };
  // "A mix of the user's recently played feed as well as personal
  // recommendations" per Spotify's own docs — not a literal playlist list.
  // Backs the Favorites tab in MusicLibrary.tsx.
  getRecommendedContent(): Promise<SpotifyContentItem[]>;
}

const NOT_CONFIGURED = 'EXPO_PUBLIC_SPOTIFY_CLIENT_ID is not set — see .env';

// Lazily and defensively required: this native module only exists once
// `node modules/spotify-remote/scripts/fetch-sdk.js` has vendored the SDK and
// the native project has been rebuilt. Importing it at module load time would
// crash every caller of src/lib/music (a much wider surface than this one
// feature) on any dev environment that hasn't done that yet.
function requireNative(): typeof spotifyRemote | null {
  try {
    return require('../../../modules/spotify-remote/src').default;
  } catch {
    return null;
  }
}

export const musicPlaybackService: MusicPlaybackService = {
  isAvailable() {
    if (!SPOTIFY_CLIENT_ID) return false;
    return requireNative()?.isAvailable() ?? false;
  },

  async connect(playUri = '') {
    const native = requireNative();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    if (!SPOTIFY_CLIENT_ID) throw new Error(NOT_CONFIGURED);
    return native.connect(SPOTIFY_CLIENT_ID, SPOTIFY_REMOTE_REDIRECT_URI, playUri);
  },

  disconnect() {
    requireNative()?.disconnect();
  },

  async play(spotifyUri) {
    const native = requireNative();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    await native.play(spotifyUri);
  },

  async pause() {
    const native = requireNative();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    await native.pause();
  },

  async resume() {
    const native = requireNative();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    await native.resume();
  },

  async skipNext() {
    const native = requireNative();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    await native.skipNext();
  },

  async skipPrevious() {
    const native = requireNative();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    await native.skipPrevious();
  },

  async getCurrentTrack() {
    return requireNative()?.getCurrentTrack() ?? null;
  },

  onPlayerStateChanged(listener) {
    return requireNative()?.addPlayerStateListener(listener) ?? NOOP_SUBSCRIPTION;
  },

  onConnectionStatusChanged(listener) {
    return requireNative()?.addConnectionStatusListener(listener) ?? NOOP_SUBSCRIPTION;
  },

  async getRecommendedContent() {
    const native = requireNative();
    if (!native) throw new Error('Spotify App Remote native module is not built — see modules/spotify-remote');
    return native.getRecommendedContent();
  },
};

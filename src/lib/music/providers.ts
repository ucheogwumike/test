import type { SpotifyListeningData, AppleMusicListeningData } from '../../types/api';
import type { MusicProvider, ProviderListeningData } from './types';

// Which connected provider the on-device engine should actually run against.
// Only one provider's data feeds the engine at a time — Spotify first (it's
// the most complete integration: real listening data plus native playback),
// then Apple Music (real listening data, no native playback here), then
// YouTube Music (connected status only, no listening data at all).
export interface MusicConnectionState {
  spotify: { connected: boolean };
  itunes: { connected: boolean };
  youtubeMusic: { connected: boolean };
}

export function resolveActiveProvider(integrations: MusicConnectionState): MusicProvider | null {
  if (integrations.spotify.connected) return 'spotify';
  if (integrations.itunes.connected) return 'apple_music';
  if (integrations.youtubeMusic.connected) return 'youtube_music';
  return null;
}

export function fromSpotifyListeningData(data: SpotifyListeningData): ProviderListeningData {
  return {
    provider: 'spotify',
    recently_played: (data.recently_played ?? []).map(t => ({
      id: t.id, name: t.name, artist: t.artist, playedAt: t.played_at,
    })),
    top_tracks: (data.top_tracks ?? []).map(t => ({
      id: t.id, name: t.name, artist: t.artist, playedAt: t.played_at,
    })),
    top_artists: (data.top_artists ?? []).map(a => ({
      id: a.id, name: a.name, genres: a.genres,
    })),
  };
}

// Apple Music's /listening response is "recently-played + heavy-rotation
// tracks" — no equivalent of Spotify's top_artists (no genre data exposed at
// all here), so top_artists stays empty. heavy_rotation stands in for
// top_tracks conceptually, but this mapping is unverified against a real
// response (see AppleMusicListeningData's own comment in types/api.ts).
export function fromAppleMusicListeningData(data: AppleMusicListeningData): ProviderListeningData {
  const toTrack = (t: { track: string; artists: string[]; played_at?: string }) => ({
    name: t.track,
    artist: t.artists?.[0] ?? '',
    playedAt: t.played_at,
  });
  return {
    provider: 'apple_music',
    recently_played: (data.recently_played ?? []).map(toTrack),
    top_tracks: (data.heavy_rotation ?? []).map(toTrack),
    top_artists: [],
  };
}

export function emptyProviderData(provider: MusicProvider): ProviderListeningData {
  return { provider, recently_played: [], top_tracks: [], top_artists: [] };
}

import { Linking } from 'react-native';
import { musicPlaybackService } from '../../lib/music/playback';
import type appleMusicModule from '../../../modules/apple-music/src';
import type { MusicV2PlayTarget } from '../../types/musicV2';

// Lazy/defensive for the same reason as requireSpotifyRemote in
// src/lib/music/playback.ts — this native module only exists once the iOS
// project has been rebuilt with it.
function requireAppleMusic(): typeof appleMusicModule | null {
  try {
    return require('../../../modules/apple-music/src').default;
  } catch {
    return null;
  }
}

async function tryOpen(url: string | null | undefined): Promise<boolean> {
  if (!url) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

function searchUrl(provider: string, title: string, artist?: string | null): string {
  const query = encodeURIComponent(`${title} ${artist ?? ''}`.trim());
  if (provider === 'spotify') return `https://open.spotify.com/search/${query}`;
  if (provider === 'apple_music') return `https://music.apple.com/search?term=${query}`;
  return `https://music.youtube.com/search?q=${query}`;
}

/**
 * Opens the full song/album/playlist in whichever app the backend resolved
 * it on — the `play` field from GET /music/today, same id fields as the
 * chat's playMusic payload (docx Part 2b/2d). Returns whether anything played.
 */
export async function playMusicV2Target(target: MusicV2PlayTarget, info: { title: string; artist?: string | null }): Promise<boolean> {
  if (!target) return false;

  if (target.provider === 'spotify' && target.spotify_uri) {
    if (musicPlaybackService.isAvailable()) {
      try {
        await musicPlaybackService.connect(target.spotify_uri);
        await musicPlaybackService.play(target.spotify_uri);
        return true;
      } catch (err) {
        // Fall through to opening the Spotify app directly on this track.
        console.warn('[musicV2] Spotify App Remote play failed, falling back to URI open', err);
      }
    }
    if (await tryOpen(target.spotify_uri)) return true;
  }

  if (target.provider === 'apple_music' && (target.apple_catalog_id || target.apple_library_id)) {
    const native = requireAppleMusic();
    if (native) {
      try {
        await native.play(target.apple_catalog_id ?? target.apple_library_id!);
        return true;
      } catch (err) {
        // Not authorized, no active subscription, or unplayable — fall through.
        console.warn('[musicV2] Apple Music native play failed, falling back to external_url/search', err);
      }
    } else {
      console.warn('[musicV2] ExpoAppleMusic native module unavailable (dev client not rebuilt with it, or running in Expo Go) — falling back to external_url/search');
    }
  }

  if (await tryOpen(target.external_url)) return true;

  const opened = await tryOpen(searchUrl(target.provider, info.title, info.artist));
  if (!opened) console.warn('[musicV2] playMusicV2Target exhausted every path: native play, spotify_uri, external_url and search URL all failed', target);
  return opened;
}

import { Linking, Platform } from 'react-native';
import { musicPlaybackService } from './playback';
import type { BackendPlaybackTrack, MusicProvider, PlaybackTargets, PlayMusicPayload } from './types';
import type appleMusic from '../../../modules/apple-music/src';

// Lazy and defensive, same reasoning as requireSpotifyRemote() in
// playback.ts: ExpoAppleMusic is an iOS-only native module, so only ever
// call this from an iOS code path, and still guard against it not being
// built into this particular native project yet.
function requireAppleMusic(): typeof appleMusic | null {
  try {
    return require('../../../modules/apple-music/src').default;
  } catch {
    return null;
  }
}

// Deliberately not using raw `intent://` URIs or a hidden WebView player —
// every target below is a provider's own https:// universal link, so Android
// and iOS App Links resolve it straight into that provider's app (falling
// back to its web player in the browser) with no manifest <queries> entries,
// no per-platform native SDK, and no ToS risk from a hidden/background
// player. Only Spotify gets a true in-app path, via the App Remote module
// already wired in playback.ts.
async function tryOpen(url: string | null | undefined): Promise<boolean> {
  if (!url) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch (err) {
    console.warn('[Reviel][music] Linking.openURL failed', url, err);
    return false;
  }
}

// The connected provider's own target, tried first so playback lands in the
// app the user actually set up.
function connectedProviderUrl(provider: MusicProvider | null, targets: PlaybackTargets): string | null {
  if (provider === 'apple_music') return targets.appleMusic?.webUrl ?? null;
  if (provider === 'spotify') return targets.spotify?.searchFallbackUrl ?? null;
  if (provider === 'youtube_music') return targets.youtubeMusic?.webUrl ?? targets.youtubeMusic?.searchFallbackUrl ?? null;
  return null;
}

// iOS always plays through Apple Music, regardless of which provider is
// connected for listening-history sync (product decision — Spotify App
// Remote and the other web/App-Link targets are never used on iOS). Native
// MusicKit/StoreKit catalog playback first, since it keeps playback in-app
// and in sync with the existing now-playing/transport-control wiring;
// falling back to an Apple Music redirect (app or web player) when that
// isn't possible — never to another provider.
async function playOnAppleMusic(track: BackendPlaybackTrack): Promise<boolean> {
  const apple = track.playback_targets.appleMusic;

  if (apple?.catalogId) {
    const native = requireAppleMusic();
    if (native) {
      try {
        await native.play(apple.catalogId);
        return true;
      } catch {
        // Not authorized, no active subscription, or an unplayable catalog ID — fall through to a redirect.
      }
    }
  }

  if (await tryOpen(apple?.webUrl)) return true;

  const query = track.playback_targets.intentFallback?.query ?? `${track.artist} ${track.title}`;
  return tryOpen(`https://music.apple.com/search?term=${encodeURIComponent(query)}`);
}

/**
 * Starts playback for a track the backend resolved across streaming
 * platforms.
 *
 * iOS: always Apple Music — see playOnAppleMusic above.
 *
 * Android order of attempts:
 *  1. Spotify App Remote in-app control (no app switch) — only when Spotify
 *     is the connected provider, a native `uri` was resolved, and the
 *     Spotify app is actually installed.
 *  2. The connected provider's own web/App-Link target.
 *  3. Every other target in the payload, in case the user has that app
 *     installed even though it isn't their connected provider.
 *  4. A generic web search, so tapping play always does *something* even
 *     when the backend couldn't resolve this track anywhere specific.
 * Returns whether anything was opened.
 */
export async function playBackendTrack(
  track: BackendPlaybackTrack,
  connectedProvider: MusicProvider | null,
): Promise<boolean> {
  if (Platform.OS === 'ios') return playOnAppleMusic(track);

  const targets = track.playback_targets;

  if (connectedProvider === 'spotify' && targets.spotify?.uri) {
    if (musicPlaybackService.isAvailable()) {
      try {
        await musicPlaybackService.connect();
        await musicPlaybackService.play(targets.spotify.uri);
        return true;
      } catch (err) {
        console.warn('[Reviel][music] Spotify App Remote play failed, falling back', err);
      }
    }
    if (await tryOpen(targets.spotify.uri)) return true;
  }

  if (await tryOpen(connectedProviderUrl(connectedProvider, targets))) return true;

  const otherUrls = [
    targets.appleMusic?.webUrl,
    targets.spotify?.searchFallbackUrl,
    targets.youtubeMusic?.webUrl,
    targets.youtubeMusic?.searchFallbackUrl,
    targets.deezer?.webUrl,
    targets.intentFallback?.tidalUrl,
    targets.intentFallback?.amazonMusicUrl,
  ];
  for (const url of otherUrls) {
    if (await tryOpen(url)) return true;
  }

  const query = targets.intentFallback?.query;
  if (query) return tryOpen(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`);

  return false;
}

// Per-provider search page to redirect to when the backend hasn't given us a
// real identifier/link for that provider yet — see PlayMusicPayload's own
// comment. Swap an entry out for a direct webUrl/uri once the backend adds
// one for that provider.
const PLAY_MUSIC_SEARCH_URL: Record<string, (query: string) => string> = {
  spotify: (query) => `https://open.spotify.com/search/${query}`,
  apple_music: (query) => `https://music.apple.com/search?term=${query}`,
  youtube_music: (query) => `https://music.youtube.com/search?q=${query}`,
};

/**
 * Starts playback for the AI chat's "playMusic" function — IntelligenceResponse.payload
 * (src/types/api.ts) when `function === 'playMusic'`. See PlayMusicPayload's
 * own comment for why this is a separate, flatter contract from
 * playBackendTrack/PlaybackTargets above.
 */
export async function playFromPlayMusicPayload(payload: PlayMusicPayload): Promise<boolean> {
  // TEMP DEBUG — step-by-step tracing while diagnosing "tap does nothing".
  // Remove once the dead branch is found.
  console.log('[Reviel][music] playFromPlayMusicPayload called with', JSON.stringify(payload));
  const query = `${payload.artist} ${payload.title}`.trim();

  // Standing rule: iOS always plays through Apple Music, regardless of
  // `provider` — see playOnAppleMusic above. This payload carries no Apple
  // Music catalog id yet, so there's no native MusicKit path available here;
  // redirect straight to an Apple Music search for the track.
  if (Platform.OS === 'ios') {
    return tryOpen(PLAY_MUSIC_SEARCH_URL.apple_music(encodeURIComponent(query)));
  }

  if (payload.provider === 'spotify' && payload.spotify_uri) {
    // In-app control via App Remote — only reachable once SPOTIFY_CLIENT_ID
    // is configured AND the native module has been built into this dev
    // client (see requireSpotifyRemote in playback.ts). Not available in
    // Expo Go or a dev client built before that module was added.
    const available = musicPlaybackService.isAvailable();
    console.log('[Reviel][music] musicPlaybackService.isAvailable():', available);
    if (available) {
      try {
        console.log('[Reviel][music] calling musicPlaybackService.connect()...');
        const connected = await musicPlaybackService.connect(payload.spotify_uri);
        console.log('[Reviel][music] connect() resolved:', connected, '— calling play()...');
        await musicPlaybackService.play(payload.spotify_uri);
        console.log('[Reviel][music] play() resolved without throwing — reporting success');
        return true;
      } catch (err) {
        console.warn('[Reviel][music] Spotify App Remote play failed, falling back', err);
      }
    }
    console.log('[Reviel][music] opening spotify_uri directly via Linking:', payload.spotify_uri);
    // Switch straight to the Spotify app on the exact track via its own
    // `spotify:track:...` scheme — works with just the Spotify app
    // installed, no App Remote SDK/client ID/dev-client rebuild needed.
    if (await tryOpen(payload.spotify_uri)) return true;
  }

  const buildSearchUrl = PLAY_MUSIC_SEARCH_URL[payload.provider]
    ?? ((q: string) => `https://www.youtube.com/results?search_query=${q}`);
  return tryOpen(buildSearchUrl(encodeURIComponent(query)));
}

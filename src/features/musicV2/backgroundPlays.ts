import { AppState, Platform } from 'react-native';
import nowPlaying, { type NowPlayingTrack } from '../../../modules/now-playing/src';
import type spotifyRemote from '../../../modules/spotify-remote/src';
import { store } from '../../store';
import { reportMusicV2Plays } from '../../store/slices/musicV2Slice';
import type { MusicV2PlayEvent } from '../../types/musicV2';

// Lazy/defensive for the same reason as requireSpotifyRemote in
// src/lib/music/playback.ts.
function requireSpotifyRemote(): typeof spotifyRemote | null {
  try {
    return require('../../../modules/spotify-remote/src').default;
  } catch {
    return null;
  }
}

type App = 'spotify' | 'apple_music' | 'youtube_music' | 'other';

// Android's now-playing session carries the owning app's package name, so it
// can identify any app, not just the one the person connected to Reviel.
function appFromPackage(pkg: string): App {
  if (pkg.includes('spotify')) return 'spotify';
  if (pkg.includes('apple') && pkg.toLowerCase().includes('music')) return 'apple_music';
  if (pkg.includes('youtube')) return 'youtube_music';
  return 'other';
}

interface Tracked {
  title: string;
  artist: string;
  album: string | null;
  app: App;
  startedAt: number;
  /** Epoch ms the current "playing" stretch started, or 0 while paused. */
  playingSinceMs: number;
  listenedMs: number;
}

let current: Tracked | null = null;
const queue: MusicV2PlayEvent[] = [];

function sameTrack(t: Tracked | null, title: string, artist: string): t is Tracked {
  return !!t && t.title === title && t.artist === artist;
}

function accumulate(t: Tracked, playing: boolean) {
  const now = Date.now();
  if (t.playingSinceMs) t.listenedMs += now - t.playingSinceMs;
  t.playingSinceMs = playing ? now : 0;
}

// A few seconds of noise (a blip while switching tracks, a preview that
// barely started) isn't a "play" worth reporting.
const MIN_LISTENED_MS = 3000;

function finalize(t: Tracked) {
  accumulate(t, false);
  if (t.listenedMs < MIN_LISTENED_MS) return;
  queue.push({
    title: t.title,
    artist: t.artist || undefined,
    album: t.album ?? undefined,
    app: t.app === 'other' ? undefined : t.app,
    startedAt: new Date(t.startedAt).toISOString(),
    listenedMs: Math.round(t.listenedMs),
    // Passively observed, not started from a Reviel music card — see
    // viaReviel in the docx's POST /music/plays.
    viaReviel: false,
  });
}

function onObserved(title: string | null, artist: string | null, album: string | null, app: App, playing: boolean) {
  if (!title) {
    if (current) { finalize(current); current = null; }
    return;
  }
  if (!sameTrack(current, title, artist ?? '')) {
    if (current) finalize(current);
    current = { title, artist: artist ?? '', album, app, startedAt: Date.now(), playingSinceMs: playing ? Date.now() : 0, listenedMs: 0 };
    return;
  }
  accumulate(current, playing);
}

function flush() {
  if (!queue.length) return;
  // Max 200 events a request (docx); whatever's left over waits for the next flush.
  const events = queue.splice(0, 200);
  void store.dispatch(reportMusicV2Plays(events));
}

let started = false;

/**
 * Passively watches whatever's actually playing on the phone — any app on
 * Android via the OS now-playing session (sees Spotify's own session there
 * too), Apple Music on iOS via the same module, and Spotify on iOS via its
 * App Remote listener (the only way Spotify-on-iOS now-playing surfaces at
 * all — see playback.ts) — and reports it to POST /api/account/v2/music/plays
 * (docx Part 2e) so the Today page's mix and "Recently heard" reflect real
 * listening, not just plays started from inside Reviel.
 *
 * Needs the OS now-playing permission already granted (Android: notification
 * access; iOS: MPMediaLibrary) — see the CTA in MusicV2Today.tsx. Without it
 * the native module just reports nothing; this never prompts for it itself.
 *
 * Batches on a timer and on app foreground, never one request per song, per
 * the docx. Call the returned cleanup function to stop (e.g. when no music
 * app is connected). Safe to call more than once — later calls are no-ops
 * until the first is stopped.
 */
export function startMusicV2PlaysReporter(): () => void {
  if (started) return () => {};
  started = true;

  const osSub = nowPlaying.onNowPlayingChanged((t: NowPlayingTrack | null) => {
    if (!t) { onObserved(null, null, null, 'other', false); return; }
    onObserved(t.trackName, t.artistName, t.albumName, appFromPackage(t.sourcePackage), t.isPlaying);
  });

  const spotify = Platform.OS === 'ios' ? requireSpotifyRemote() : null;
  const spotifySub = spotify
    ? spotify.addPlayerStateListener((s) => { onObserved(s.trackName, s.artistName, null, 'spotify', !s.isPaused); })
    : { remove() {} };

  const flushInterval = setInterval(flush, 3 * 60_000);
  const appStateSub = AppState.addEventListener('change', (state) => {
    // Foreground return (per docx) and backgrounding (so nothing sits
    // unsent if the app gets killed) both get a flush.
    if (state === 'active' || state === 'background') flush();
  });

  return () => {
    osSub.remove();
    spotifySub.remove();
    clearInterval(flushInterval);
    appStateSub.remove();
    if (current) { finalize(current); current = null; }
    flush();
    started = false;
  };
}

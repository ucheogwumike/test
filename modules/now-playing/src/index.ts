import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

export interface NowPlayingTrack {
  trackName: string;
  artistName: string;
  albumName: string | null;
  /** data:image/png;base64,... — null when the current item has no artwork. */
  artworkBase64: string | null;
  isPlaying: boolean;
  /** Android: the package that owns the active media session (e.g.
   *  "com.spotify.music"). iOS: always "com.apple.Music" — see
   *  NowPlayingModule.swift, this module never sees other apps there. */
  sourcePackage: string;
}

interface NowPlayingNativeModule {
  // Wrapped in { track } on the native side (both platforms) because their
  // event-emitting APIs require a non-null/non-optional dictionary body,
  // even though a value *inside* that dictionary may be null — see the doc
  // comments on NowPlayingModule.kt's and .swift's emit functions.
  addListener(
    eventName: 'onNowPlayingChanged',
    listener: (event: { track: NowPlayingTrack | null }) => void,
  ): EventSubscription;
  hasPermission(): boolean;
  // Android: resolves once the Settings screen was launched, not once access
  // is granted. iOS: resolves the real authorization result. See the native
  // doc comments — these are not equivalent despite the shared signature.
  requestPermission(): Promise<boolean>;
  getNowPlaying(): Promise<NowPlayingTrack | null>;
  play(): boolean;
  pause(): boolean;
  skipNext(): boolean;
  skipPrevious(): boolean;
}

const NOOP_SUBSCRIPTION: EventSubscription = { remove() {} };

// Real implementation on both platforms (unlike focus-mode, which is
// Android-only) — optional purely so a native project that hasn't rebuilt
// since this module was added degrades to null instead of throwing, same
// defensive reasoning as focus-mode/screen-time.
const Native = requireOptionalNativeModule<NowPlayingNativeModule>('ExpoNowPlaying');

/** True when this platform+build has the native module linked at all. */
export const isSupported = (): boolean => Native != null;
export const hasPermission = (): boolean => Native?.hasPermission() ?? false;
export const requestPermission = (): Promise<boolean> => Native?.requestPermission() ?? Promise.resolve(false);
export const getNowPlaying = (): Promise<NowPlayingTrack | null> => Native?.getNowPlaying() ?? Promise.resolve(null);
export const play = (): boolean => Native?.play() ?? false;
export const pause = (): boolean => Native?.pause() ?? false;
export const skipNext = (): boolean => Native?.skipNext() ?? false;
export const skipPrevious = (): boolean => Native?.skipPrevious() ?? false;
export const onNowPlayingChanged = (
  listener: (track: NowPlayingTrack | null) => void,
): EventSubscription =>
  Native?.addListener('onNowPlayingChanged', (event) => listener(event.track)) ?? NOOP_SUBSCRIPTION;

export default {
  isSupported, hasPermission, requestPermission, getNowPlaying,
  play, pause, skipNext, skipPrevious, onNowPlayingChanged,
};

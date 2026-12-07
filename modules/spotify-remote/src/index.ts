import { requireNativeModule, type EventSubscription } from 'expo-modules-core';

export interface SpotifyPlayerState {
  trackName: string;
  artistName: string;
  isPaused: boolean;
}

export interface ConnectionStatus {
  connected: boolean;
}

export interface SpotifyContentItem {
  uri: string;
  title: string;
  subtitle: string;
  isPlayable: boolean;
  isContainer: boolean;
}

// Every native module returned by requireNativeModule() is already an
// EventEmitter at runtime (SDK 52+) — `addListener` works for any event name
// declared via Events(...) on SpotifyRemoteModule.swift/.kt. Declared by hand
// here rather than via expo-modules-core's own NativeModule<TEventsMap>
// generic, whose ambient .d.ts in this SDK doesn't thread TEventsMap through
// correctly (addListener resolves to a constraint error even when typed right).
interface SpotifyRemoteNativeModule {
  addListener(eventName: 'onPlayerStateChanged', listener: (state: SpotifyPlayerState) => void): EventSubscription;
  addListener(eventName: 'onConnectionStatusChanged', listener: (status: ConnectionStatus) => void): EventSubscription;
  isAvailable(): boolean;
  connect(clientId: string, redirectUri: string, playUri: string): Promise<boolean>;
  disconnect(): void;
  play(uri: string): Promise<boolean>;
  queueTracks(uris: string[]): Promise<boolean>;
  pause(): Promise<boolean>;
  resume(): Promise<boolean>;
  skipNext(): Promise<boolean>;
  skipPrevious(): Promise<boolean>;
  getCurrentTrack(): Promise<SpotifyPlayerState | null>;
  // iOS only — see SpotifyRemoteModule.swift. Android's built-in auth view
  // never redirects back through our app, so this is a no-op there.
  handleAuthRedirect(url: string): boolean;
  getRecommendedContent(): Promise<SpotifyContentItem[]>;
}

const Native = requireNativeModule<SpotifyRemoteNativeModule>('ExpoSpotifyRemote');

export const addPlayerStateListener = (listener: (state: SpotifyPlayerState) => void): EventSubscription =>
  Native.addListener('onPlayerStateChanged', listener);

export const addConnectionStatusListener = (listener: (status: ConnectionStatus) => void): EventSubscription =>
  Native.addListener('onConnectionStatusChanged', listener);

export const isAvailable = (): boolean => Native.isAvailable();
export const connect = (clientId: string, redirectUri: string, playUri = ''): Promise<boolean> =>
  Native.connect(clientId, redirectUri, playUri);
export const disconnect = (): void => Native.disconnect();
export const play = (uri: string): Promise<boolean> => Native.play(uri);
// Plays uris[0] then enqueues the rest to follow it — see the native side
// (SpotifyRemoteModule.swift/.kt) for why there's no single "play this list".
export const queueTracks = (uris: string[]): Promise<boolean> => Native.queueTracks(uris);
export const pause = (): Promise<boolean> => Native.pause();
export const resume = (): Promise<boolean> => Native.resume();
export const skipNext = (): Promise<boolean> => Native.skipNext();
export const skipPrevious = (): Promise<boolean> => Native.skipPrevious();
export const getCurrentTrack = (): Promise<SpotifyPlayerState | null> => Native.getCurrentTrack();
export const handleAuthRedirect = (url: string): boolean => Native.handleAuthRedirect(url);
export const getRecommendedContent = (): Promise<SpotifyContentItem[]> => Native.getRecommendedContent();

export default {
  isAvailable,
  connect,
  disconnect,
  play,
  queueTracks,
  pause,
  resume,
  skipNext,
  skipPrevious,
  getCurrentTrack,
  handleAuthRedirect,
  addPlayerStateListener,
  addConnectionStatusListener,
  getRecommendedContent,
};

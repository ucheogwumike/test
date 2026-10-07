import { requireNativeModule } from 'expo-modules-core';

export interface SpotifyPlayerState {
  trackName: string;
  artistName: string;
  isPaused: boolean;
}

interface SpotifyRemoteNativeModule {
  isAvailable(): boolean;
  connect(clientId: string, redirectUri: string, playUri: string): Promise<boolean>;
  disconnect(): void;
  play(uri: string): Promise<boolean>;
  pause(): Promise<boolean>;
  resume(): Promise<boolean>;
  skipNext(): Promise<boolean>;
  skipPrevious(): Promise<boolean>;
  getCurrentTrack(): Promise<SpotifyPlayerState | null>;
  // iOS only — see SpotifyRemoteModule.swift. Android's built-in auth view
  // never redirects back through our app, so this is a no-op there.
  handleAuthRedirect(url: string): boolean;
}

const Native = requireNativeModule<SpotifyRemoteNativeModule>('ExpoSpotifyRemote');

export const isAvailable = (): boolean => Native.isAvailable();
export const connect = (clientId: string, redirectUri: string, playUri = ''): Promise<boolean> =>
  Native.connect(clientId, redirectUri, playUri);
export const disconnect = (): void => Native.disconnect();
export const play = (uri: string): Promise<boolean> => Native.play(uri);
export const pause = (): Promise<boolean> => Native.pause();
export const resume = (): Promise<boolean> => Native.resume();
export const skipNext = (): Promise<boolean> => Native.skipNext();
export const skipPrevious = (): Promise<boolean> => Native.skipPrevious();
export const getCurrentTrack = (): Promise<SpotifyPlayerState | null> => Native.getCurrentTrack();
export const handleAuthRedirect = (url: string): boolean => Native.handleAuthRedirect(url);

export default {
  isAvailable,
  connect,
  disconnect,
  play,
  pause,
  resume,
  skipNext,
  skipPrevious,
  getCurrentTrack,
  handleAuthRedirect,
};

import { requireNativeModule } from 'expo-modules-core';

export type AppleMusicAuthorizationStatus = 'authorized' | 'denied' | 'restricted' | 'notDetermined';

interface AppleMusicNativeModule {
  requestAuthorization(): Promise<boolean>;
  authorizationStatus(): AppleMusicAuthorizationStatus;
  requestUserToken(developerToken: string): Promise<string>;
  play(catalogId: string): Promise<void>;
}

const Native = requireNativeModule<AppleMusicNativeModule>('ExpoAppleMusic');

export const requestAuthorization = (): Promise<boolean> => Native.requestAuthorization();
export const authorizationStatus = (): AppleMusicAuthorizationStatus => Native.authorizationStatus();
export const requestUserToken = (developerToken: string): Promise<string> => Native.requestUserToken(developerToken);
// Plays an Apple Music catalog track (by its catalog/storeID) on the shared
// system music player — see AppleMusicModule.swift for what that shares with.
export const play = (catalogId: string): Promise<void> => Native.play(catalogId);

export default { requestAuthorization, authorizationStatus, requestUserToken, play };

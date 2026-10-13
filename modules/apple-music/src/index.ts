import { requireNativeModule } from 'expo-modules-core';

export type AppleMusicAuthorizationStatus = 'authorized' | 'denied' | 'restricted' | 'notDetermined';

interface AppleMusicNativeModule {
  requestAuthorization(): Promise<boolean>;
  authorizationStatus(): AppleMusicAuthorizationStatus;
  requestUserToken(developerToken: string): Promise<string>;
}

const Native = requireNativeModule<AppleMusicNativeModule>('ExpoAppleMusic');

export const requestAuthorization = (): Promise<boolean> => Native.requestAuthorization();
export const authorizationStatus = (): AppleMusicAuthorizationStatus => Native.authorizationStatus();
export const requestUserToken = (developerToken: string): Promise<string> => Native.requestUserToken(developerToken);

export default { requestAuthorization, authorizationStatus, requestUserToken };

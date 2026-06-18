import { requireNativeModule } from 'expo-modules-core';

export interface ScreenTimeStats {
  hasPermission: boolean;
  totalScreenTimeMs: number;
  lateNightUsageMs: number;
  doomscrollingSessions: number;
}

interface ScreenTimeNativeModule {
  hasPermission(): boolean;
  requestPermission(): void;
  getDailyStats(): Promise<ScreenTimeStats>;
}

export default requireNativeModule<ScreenTimeNativeModule>('ExpoScreenTime');

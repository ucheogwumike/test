/**
 * No-op stub for every platform except Android/iOS — Metro resolves
 * appsflyer.android.ts / appsflyer.ios.ts there instead of this file
 * automatically. In practice this only matters for web.
 *
 * This has to stay a separate platform file rather than a Platform.OS check
 * inside one shared module: react-native-appsflyer throws at *import* time
 * (TurboModuleRegistry.getEnforcing) if the native module isn't linked, and
 * it isn't on web — a runtime guard wouldn't stop that import from crashing
 * the web bundle. Splitting the file keeps the real package out of it entirely.
 */
export function initAppsFlyer() {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function logAppsFlyerEvent(eventName: string, eventValues?: Record<string, unknown>) {}

export const AF_START_TRIAL = 'af_start_trial';
export const AF_SUBSCRIBE = 'af_subscribe';
export const AFInAppEventType = Object.freeze({
  COMPLETE_REGISTRATION: 'af_complete_registration',
  PURCHASE: 'af_purchase',
});

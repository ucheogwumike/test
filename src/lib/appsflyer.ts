/**
 * No-op stub for every platform except Android — Metro resolves
 * appsflyer.android.ts there instead of this file automatically.
 *
 * This has to stay a separate platform file rather than a Platform.OS check
 * inside one shared module: react-native-appsflyer throws at *import* time
 * (TurboModuleRegistry.getEnforcing) if the native module isn't linked, and
 * the iOS side of this SDK isn't wired up yet — a runtime guard wouldn't
 * stop that import from crashing the iOS app on launch. Splitting the file
 * keeps the real package out of the iOS/web bundle entirely.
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

import AppsFlyer, { AFInAppEventType } from 'react-native-appsflyer';
import { APPSFLYER_DEV_KEY } from '../constants';

/**
 * Predefined AppsFlyer event names not exported by AFInAppEventType in this
 * SDK version. These must match the af_* names already mapped in the
 * AppsFlyer -> Meta partner integration — do not rename.
 */
export const AF_START_TRIAL = 'af_start_trial';
export const AF_SUBSCRIBE = 'af_subscribe';
export { AFInAppEventType };

let started = false;

/**
 * SDK 7 is JS-driven and never auto-starts — there's no native
 * Application-class init for this plugin (unlike the raw native AppsFlyer
 * Android SDK). Call order is load-bearing: every listener registers
 * synchronously right after init() (never inside init().then()), and
 * start() only runs inside registerSessionReadyListener's callback.
 * See node_modules/react-native-appsflyer MIGRATION.md — "Initialization Flow".
 *
 * Call once from the app root on mount — not from index.ts, which also runs
 * on headless background task launches where App never mounts.
 */
export function initAppsFlyer() {
  if (started || !APPSFLYER_DEV_KEY) return;
  started = true;

  AppsFlyer.init({ devKey: APPSFLYER_DEV_KEY }).catch(e =>
    console.log('[AppsFlyer] init failed', e),
  );

  AppsFlyer.enableDebug({ enabled: true }); // remove before shipping to production
  AppsFlyer.registerSessionReadyListener(() => {
    AppsFlyer.start().catch(e => console.log('[AppsFlyer] start failed', e));
  });
}

/** Fires an AppsFlyer in-app event. No-ops when the SDK hasn't been initialized (missing dev key). */
export function logAppsFlyerEvent(eventName: string, eventValues?: Record<string, unknown>) {
  if (!APPSFLYER_DEV_KEY) return;
  AppsFlyer.logEvent({ eventName, eventValues }).catch(e =>
    console.log('[AppsFlyer] logEvent failed', eventName, e),
  );
}

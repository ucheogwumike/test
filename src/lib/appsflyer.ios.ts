import AppsFlyer, { AFInAppEventType } from 'react-native-appsflyer';
import { requestTrackingPermissionsAsync } from 'expo-tracking-transparency';
import { APPSFLYER_DEV_KEY, APPSFLYER_IOS_APP_ID } from '../constants';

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
 * Same init -> registerSessionReadyListener -> start sequencing as Android
 * (see appsflyer.android.ts) — that ordering is load-bearing there too. The
 * one iOS-only step is requesting App Tracking Transparency *before*
 * init/start: asking afterwards would mean the SDK's first session already
 * ran without ever getting a chance at the IDFA.
 *
 * Call once from the app root on mount — not from index.ts, which also runs
 * on headless background task launches where App never mounts.
 */
export function initAppsFlyer() {
  if (started || !APPSFLYER_DEV_KEY) return;
  started = true;

  requestTrackingPermissionsAsync()
    .catch(e => console.log('[AppsFlyer] ATT request failed', e))
    .finally(() => {
      AppsFlyer.init({ devKey: APPSFLYER_DEV_KEY, appId: APPSFLYER_IOS_APP_ID }).catch(e =>
        console.log('[AppsFlyer] init failed', e),
      );

      AppsFlyer.enableDebug({ enabled: true }); // remove before shipping to production
      AppsFlyer.registerSessionReadyListener(() => {
        AppsFlyer.start().catch(e => console.log('[AppsFlyer] start failed', e));
      });
    });
}

/** Fires an AppsFlyer in-app event. No-ops when the SDK hasn't been initialized (missing dev key). */
export function logAppsFlyerEvent(eventName: string, eventValues?: Record<string, unknown>) {
  if (!APPSFLYER_DEV_KEY) return;
  AppsFlyer.logEvent({ eventName, eventValues }).catch(e =>
    console.log('[AppsFlyer] logEvent failed', eventName, e),
  );
}

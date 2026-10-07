import { AppState } from 'react-native';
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
 * The ATT request must fire unconditionally, even when APPSFLYER_DEV_KEY is
 * missing (e.g. not configured in the build's environment) — the app links
 * the AppTrackingTransparency framework and declares NSUserTrackingUsageDescription
 * regardless, so App Review expects to see the prompt (Guideline 2.1). Only
 * the AppsFlyer SDK itself is conditional on the dev key.
 *
 * Call once from the app root on mount — not from index.ts, which also runs
 * on headless background task launches where App never mounts.
 *
 * Gated on AppState being 'active': iOS can prewarm/launch the app into
 * memory in the background before it's actually visible. Calling the ATT
 * request during that window makes it resolve to .notDetermined with no UI
 * ever shown, and it never retries — this was flagged in App Review
 * (Guideline 2.1) as the ATT prompt being undetectable on device. Android has
 * no ATT prompt and no equivalent prewarming concern, so that platform's
 * initAppsFlyer() runs unconditionally instead.
 */
export function initAppsFlyer() {
  if (started) return;
  started = true;

  const requestAtt = () => {
    requestTrackingPermissionsAsync()
      .catch(e => console.log('[AppsFlyer] ATT request failed', e))
      .finally(() => {
        if (!APPSFLYER_DEV_KEY) return;

        AppsFlyer.init({ devKey: APPSFLYER_DEV_KEY, appId: APPSFLYER_IOS_APP_ID }).catch(e =>
          console.log('[AppsFlyer] init failed', e),
        );

        AppsFlyer.enableDebug({ enabled: true }); // remove before shipping to production
        AppsFlyer.registerSessionReadyListener(() => {
          AppsFlyer.start().catch(e => console.log('[AppsFlyer] start failed', e));
        });
      });
  };

  if (AppState.currentState === 'active') {
    requestAtt();
    return;
  }
  const sub = AppState.addEventListener('change', state => {
    if (state === 'active') {
      requestAtt();
      sub.remove();
    }
  });
}

/** Fires an AppsFlyer in-app event. No-ops when the SDK hasn't been initialized (missing dev key). */
export function logAppsFlyerEvent(eventName: string, eventValues?: Record<string, unknown>) {
  if (!APPSFLYER_DEV_KEY) return;
  AppsFlyer.logEvent({ eventName, eventValues }).catch(e =>
    console.log('[AppsFlyer] logEvent failed', eventName, e),
  );
}

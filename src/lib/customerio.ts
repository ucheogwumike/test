import type { CioConfig } from 'customerio-reactnative';
import { CUSTOMERIO_CDP_API_KEY, CUSTOMERIO_REGION } from '../constants';
import type { User } from '../types/api';

/**
 * Lifecycle-email trigger layer (Customer.io Journeys) — deliberately a short,
 * curated event list, not product analytics. PostHog already captures every
 * step view/skip/permission prompt; duplicating that here would just bloat
 * customer profiles with events no email automation acts on. Push stays on
 * the existing Firebase/expo-notifications pipeline — this never registers a
 * device token or touches in-app messaging.
 *
 * No-ops everywhere below when CUSTOMERIO_CDP_API_KEY is unset, same pattern
 * as lib/analytics/posthog.ts's posthogClient guard.
 */
const enabled = CUSTOMERIO_CDP_API_KEY.length > 0;

// Lazy and defensive, same reasoning as requireSpotifyRemote()/requireAppleMusic()
// in src/lib/music: customerio-reactnative binds its native TurboModule as
// soon as it's imported, not lazily — if that native module isn't actually
// registered in the binary currently running (stale/partial native build,
// New Architecture codegen gap, etc.), an eager top-level `import` crashes
// every caller of this file regardless of the `enabled` flag above, since the
// throw happens inside the package's own module evaluation, before `enabled`
// is ever checked. Logs the failure once rather than on every call.
let nativeUnavailableLogged = false;
function requireCustomerIO(): typeof import('customerio-reactnative') | null {
  try {
    return require('customerio-reactnative');
  } catch (err) {
    if (!nativeUnavailableLogged) {
      nativeUnavailableLogged = true;
      console.warn('[CustomerIO] native module unavailable — Customer.io calls will no-op', err);
    }
    return null;
  }
}

let initialized = false;

export function initCustomerIO() {
  if (!enabled || initialized) return;
  const cio = requireCustomerIO();
  if (!cio) return;
  initialized = true;
  const config: CioConfig = {
    cdpApiKey: CUSTOMERIO_CDP_API_KEY,
    region: CUSTOMERIO_REGION === 'eu' ? cio.CioRegion.EU : cio.CioRegion.US,
    logLevel: __DEV__ ? cio.CioLogLevel.Debug : cio.CioLogLevel.Error,
    // Default true, but PostHog already owns app-opened/backgrounded tracking
    // — keeping this false is what keeps the Customer.io event list to only
    // the deliberately-chosen triggers below.
    trackApplicationLifecycleEvents: false,
  };
  cio.CustomerIO.initialize(config).catch((e: any) => {
    console.log('[CustomerIO] initialize failed', e?.message ?? e);
  });
}

/** Call right after a session is actually established (login/signup/hydrate) — same timing as identifyUser(). */
export function identifyCioUser(user: User | null | undefined) {
  if (!enabled || !user?.user_id) return;
  const cio = requireCustomerIO();
  cio?.CustomerIO.identify({ userId: user.user_id, traits: { email: user.email } }).catch(() => {});
}

export function trackCio(event: string, properties?: Record<string, any>) {
  if (!enabled) return;
  const cio = requireCustomerIO();
  cio?.CustomerIO.track(event, properties).catch(() => {});
}

/** Manual screen tracking — same call site as posthogClient?.screen() in navigation/index.tsx. */
export function screenCio(title: string, properties?: Record<string, any>) {
  if (!enabled) return;
  const cio = requireCustomerIO();
  cio?.CustomerIO.screen(title, properties).catch(() => {});
}

/** Call right after logout/account deletion clears the local session. */
export function clearCioUser() {
  if (!enabled) return;
  const cio = requireCustomerIO();
  cio?.CustomerIO.clearIdentify().catch(() => {});
}

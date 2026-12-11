import * as Sentry from '@sentry/react-native';
import * as Application from 'expo-application';
import { SENTRY_DSN, APP_VERSION } from '../constants';
import type { User } from '../types/api';

export { Sentry };

// Shared with src/navigation/index.tsx, which calls
// navigationIntegration.registerNavigationContainer(navigationRef) once the
// NavigationContainer mounts — this is what turns on automatic screen-load
// timing (Time to Initial Display) and navigation breadcrumbs.
export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

type SentryEnvironment = 'beta' | 'production';

// EAS build profiles other than `production` (preview, v2-preview, dev client)
// are what internal/TestFlight testers run — keeping them out of the
// `production` environment filter is what keeps their noise out of real users'
// crash-free rate and alerts. EXPO_PUBLIC_MODE already exists for this project
// (see .env) and is 'production' only on the real production build. initSentry
// never runs __DEV__ builds at all (see below), so there's no 'development'
// case to resolve here.
function resolveEnvironment(): SentryEnvironment {
  return process.env.EXPO_PUBLIC_MODE === 'production' ? 'production' : 'beta';
}

const SENSITIVE_URL_FRAGMENTS = [
  '/intelligence',       // AI chat — message text in request/response bodies
  '/chat/history',       // past conversations — same reason
  '/health',             // wearable data endpoints (steps/HRV/sleep/heart rate)
];

function isSensitiveUrl(url?: string): boolean {
  if (!url) return false;
  return SENSITIVE_URL_FRAGMENTS.some((frag) => url.includes(frag));
}

// Sentry's HTTP tracing integration auto-attaches request/response bodies to
// `xhr`/`fetch` breadcrumbs. For Reviel that can mean chat message text or raw
// health readings, so for any sensitive endpoint, every body-shaped field is
// dropped — never just redacted/truncated, since a truncated chat message is
// still a chat message.
function scrubBreadcrumb(breadcrumb: Sentry.Breadcrumb): Sentry.Breadcrumb | null {
  const isHttp = breadcrumb.category === 'xhr' || breadcrumb.category === 'fetch' || breadcrumb.category === 'http';
  if (!isHttp || !breadcrumb.data) return breadcrumb;
  const url = (breadcrumb.data as Record<string, unknown>).url as string | undefined;
  if (!isSensitiveUrl(url)) return breadcrumb;

  const { request_body_size, response_body_size, method, status_code, url: safeUrl } = breadcrumb.data as Record<string, unknown>;
  return {
    ...breadcrumb,
    data: { url: safeUrl, method, status_code, request_body_size, response_body_size, body_stripped: true },
  };
}

// Last line of defense, applied to every outgoing event (errors, messages,
// transactions) — strips anything that could carry a request/response body
// regardless of how it got attached, and re-runs the same breadcrumb scrub in
// case something was added after beforeBreadcrumb ran.
function scrubEvent<T extends Sentry.ErrorEvent | Sentry.TransactionEvent>(event: T): T {
  if (event.request) delete event.request.data;
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs
      .map((b) => scrubBreadcrumb(b))
      .filter((b): b is Sentry.Breadcrumb => b !== null);
  }
  return event;
}

export function initSentry(): void {
  // Local/simulator dev builds generate their own noise (hot reload, half-
  // finished features, debugger-attached timing) that has nothing to do with
  // what real users hit. Rather than filter that out downstream, never
  // initialize Sentry for them — every Sentry.* call elsewhere is then a safe
  // no-op, so nothing from a dev build reaches the dashboard at all.
  if (__DEV__) return;

  if (!SENTRY_DSN) return;

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: resolveEnvironment(),
    release: `reviel@${Application.nativeApplicationVersion ?? APP_VERSION}+${Application.nativeBuildVersion ?? '0'}`,

    // Reviel holds emotional conversations and health data — never attach
    // device PII (IP address, device name, etc.) automatically. The only
    // identity attached is the internal user id, set explicitly below via
    // identifySentryUser (never name or email).
    sendDefaultPii: false,

    // Session Replay is intentionally NOT enabled here. If it's turned on
    // later, it must ship with maskAllText/maskAllImages/maskAllVectors kept
    // at their (masking) defaults — never relax them for this app.

    tracesSampleRate: 0.2,
    enableNativeFramesTracking: true, // slow/frozen frame tracking
    enableAutoSessionTracking: true,  // crash-free session rate

    integrations: [navigationIntegration],

    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubEvent(event),
  });
}

/** User id only — see sendDefaultPii note above. Never pass name or email. */
export function identifySentryUser(user: Pick<User, 'user_id'> | null | undefined): void {
  Sentry.setUser(user?.user_id ? { id: user.user_id } : null);
}

export type SubscriptionStateTag = 'trial' | 'active' | 'past_due' | 'cancelling' | 'none';

export function setSubscriptionStateTag(state: SubscriptionStateTag): void {
  Sentry.setTag('subscription_state', state);
}

// ─── API error reporting (src/api/client.ts's response interceptor) ─────────

function categorizeEndpoint(url?: string): string {
  if (!url) return 'unknown';
  if (url.includes('/intelligence') || url.includes('/chat/history')) return 'ai_chat';
  if (url.includes('/billing') || url.includes('/subscription') || url.includes('/google-play') || url.includes('/apple/verify')) return 'payments';
  if (url.includes('/auth/v2')) return 'auth';
  if (url.includes('/health')) return 'wearables';
  if (url.includes('/notifications')) return 'notifications';
  return 'backend';
}

/** Drops everything after `?` — path shape is enough to group on; query strings can carry tokens/identifiers. */
function sanitizeUrl(url?: string): string {
  if (!url) return 'unknown';
  return url.split('?')[0];
}

/**
 * Single safety net for every axios call, wired into src/api/client.ts's
 * response interceptor. Reports only what the UI can't already explain:
 * no response at all (offline/timeout) or a 5xx — never an ordinary 4xx
 * (wrong password, invalid coupon, duplicate email, …), which is expected
 * control flow the calling thunk already surfaces to the user, not an
 * incident. The request/response bodies and Authorization header living on
 * the raw AxiosError (`error.config`) are NEVER passed to Sentry — a chat
 * message or password could be sitting right there — so a clean, minimal
 * Error is built instead and only safe fields go on as tags/extra.
 */
export function reportApiFailure(error: any): void {
  const status: number | undefined = error?.response?.status;
  const isNetworkOrTimeout = !error?.response;
  const isServerError = typeof status === 'number' && status >= 500;
  if (!isNetworkOrTimeout && !isServerError) return;

  // The headless presence check-in (services/presence.ts) runs on Android's
  // schedule, not the user's — the OS can and does cut background network
  // access between waking the task and the request landing. That shows up
  // here as "no response," indistinguishable from a real outage, but it's
  // normal background-execution behaviour rather than something to alert on.
  // A 5xx from the same call is still a real server problem, so only the
  // no-response case is dropped.
  if (isNetworkOrTimeout && error?.config?.isBackgroundTask) return;

  const url: string | undefined = error?.config?.url;
  const method: string | undefined = error?.config?.method;
  const requestId = error?.response?.headers?.['x-request-id'];
  const category = categorizeEndpoint(url);

  const safeError = new Error(
    isNetworkOrTimeout
      ? `API request failed with no response (${method ?? '?'} ${sanitizeUrl(url)})`
      : `API request failed with ${status} (${method ?? '?'} ${sanitizeUrl(url)})`,
  );
  safeError.name = isNetworkOrTimeout ? 'ApiNetworkError' : 'ApiServerError';

  Sentry.captureException(safeError, {
    level: isNetworkOrTimeout ? 'warning' : 'error',
    tags: {
      api_category: category,
      http_status: status ?? 'none',
      error_code: error?.code ?? 'unknown',
      ...(requestId ? { request_id: String(requestId) } : {}),
    },
    extra: {
      is_timeout: error?.code === 'ECONNABORTED',
    },
  });
}

// ─── Wearables (native SDK calls, never HTTP — see healthKit.ts/healthConnect.ts) ──

/**
 * Reports a failed HealthKit/Health Connect native call. These fail quietly
 * in the background today (the caller just sees "no data"), which is exactly
 * what Priority 4 flags — so every call site below reports here instead of
 * only swallowing the error. Never includes the actual health values.
 */
export function reportHealthError(
  platform: 'healthkit' | 'health_connect',
  dataType: string,
  error: unknown,
): void {
  Sentry.captureException(error, {
    tags: { feature: 'wearables', platform, data_type: dataType },
  });
}

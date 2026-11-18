import { Platform } from 'react-native';
import PostHog from 'posthog-react-native';
import type { PostHogEventProperties } from '@posthog/core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_VERSION, POSTHOG_API_KEY, POSTHOG_HOST, ONBOARDING_VERSION } from '../../constants';
import type { User } from '../../types/api';

/**
 * Single PostHog client instance, shared between <PostHogProvider client={...}>
 * (for autocapture/screen tracking) and the plain capture()/identifyUser()
 * helpers below, which are called from places that aren't React components
 * (Redux thunks) and so can't use the usePostHog() hook.
 *
 * null when no project token is configured (e.g. a stripped-down local env)
 * — every helper below no-ops in that case, same pattern as lib/appsflyer.ts.
 */
export const posthogClient = POSTHOG_API_KEY
  ? new PostHog(POSTHOG_API_KEY, {
      host: POSTHOG_HOST,
      captureAppLifecycleEvents: true,
      // Recording starts at launch, so it's running from CarryWelcomeScreen
      // (the first onboarding screen) onward — there's no later "turn it on
      // for onboarding" hook. Also requires "Record user sessions" to be
      // enabled in PostHog's Project Settings; this flag alone is a no-op
      // without that. Masking defaults (text inputs/images) are left as-is,
      // since onboarding's name/profession inputs shouldn't be recorded raw.
      enableSessionReplay: true,
    })
  : null;

// Logs every capture()/identify()/etc. call to the Metro console as it's
// queued, plus flush/network activity — the fastest way to see what's being
// sent without waiting on PostHog's own batching delay or opening the
// dashboard. Dev-only: this is noisy and not something production builds
// should pay for.
if (__DEV__) {
  posthogClient?.debug(true);
}

export function capture(event: string, properties?: PostHogEventProperties) {
  posthogClient?.capture(event, properties);
}

/**
 * Joins the anonymous pre-signup device to a real person — call right after
 * a session is actually established (login/signup/hydrate), not before.
 * `setOnce` properties (signup_date, signup_method, …) are written with
 * $set_once so the first value wins and later identify() calls can't stomp them.
 */
export function identifyUser(user: User | null | undefined, setOnce?: PostHogEventProperties) {
  if (!posthogClient || !user?.user_id) return;
  posthogClient.identify(user.user_id, {
    email: user.email,
    ...(setOnce ? { $set_once: setOnce } : {}),
  });
}

/** Call right after logout/account deletion clears the local session. */
export function resetUser() {
  posthogClient?.reset();
  // Belt-and-suspenders alongside reset() above — a quit mid-onboarding must
  // not leave onboarding_version tagging every event for the rest of this
  // person's time in the app. See the comment on register() in
  // markOnboardingStarted().
  posthogClient?.unregister('onboarding_version');
  // A quit/logout mid-onboarding should let a later attempt start its own
  // fresh onboarding_started/total_duration_sec rather than inheriting this
  // one's clock — see markOnboardingStarted()'s idempotency guard below.
  onboardingStartedAt = null;
  onboardingStepsSkipped = 0;
}

const FIRST_EVENT_PREFIX = 'ph_first_';

/**
 * Fires `event` only the first time it's ever seen for this user, then
 * remembers that locally — guards the taxonomy's first_* activation events
 * against firing again on a later login or reinstall. Scoped by user_id so a
 * shared device with multiple accounts can't cross-suppress them.
 */
export async function captureFirstOnce(event: string, userId: string | null | undefined, properties?: PostHogEventProperties) {
  if (!posthogClient || !userId) return;
  const key = `${FIRST_EVENT_PREFIX}${event}_${userId}`;
  const already = await AsyncStorage.getItem(key);
  if (already) return;
  await AsyncStorage.setItem(key, '1');
  posthogClient.capture(event, properties);
}

const APP_FIRST_OPENED_KEY = 'ph_app_first_opened';

/** Fires app_first_opened exactly once per install. Call from the app root on mount. */
export async function captureAppFirstOpened() {
  if (!posthogClient) return;
  const already = await AsyncStorage.getItem(APP_FIRST_OPENED_KEY);
  if (already) return;
  await AsyncStorage.setItem(APP_FIRST_OPENED_KEY, '1');
  posthogClient.capture('app_first_opened', { platform: Platform.OS, app_version: APP_VERSION });
}

// ─── Onboarding funnel state ───────────────────────────────────────────────
// Ephemeral, in-memory only (not persisted) — just enough to compute
// onboarding_completed's total_duration_sec/steps_skipped_count across the
// handful of screens that make up one onboarding attempt in a single app
// session. A later cold-relaunch mid-onboarding simply drops these, which
// only means that one attempt's totals are approximate, not wrong in a way
// that matters for the funnel metrics these feed.

let onboardingStartedAt: number | null = null;
let onboardingStepsSkipped = 0;

export function markOnboardingStarted() {
  onboardingStartedAt = Date.now();
  onboardingStepsSkipped = 0;
  // Registers onboarding_version as a "super property" — PostHog attaches it
  // to every event for the rest of the session (not just this one), so any
  // insight on ANY onboarding_* event (onboarding_abandoned, onboarding_quit,
  // signup_started, …) can filter/breakdown by it directly, not just the
  // first step of a funnel. Cleared once onboarding finishes (see
  // captureOnboardingCompleted) or on logout (see resetUser) so it doesn't
  // keep tagging unrelated events for the rest of the person's time in the app.
  posthogClient?.register({ onboarding_version: ONBOARDING_VERSION });
  capture('onboarding_started', { onboarding_version: ONBOARDING_VERSION });
}

/** Same as markOnboardingStarted(), but a no-op if an attempt is already in
 * progress — call this (not markOnboardingStarted directly) from any screen
 * that ISN'T guaranteed to be the funnel's true first screen, so it doesn't
 * reset total_duration_sec/steps_skipped_count out from under an attempt
 * that actually started earlier (e.g. CarryWelcomeScreen). Currently that's
 * every path except CarryWelcomeScreen itself — e.g. a returning incomplete-
 * setup account that reaches OnboardingChatScreen via YoureInScreen instead. */
export function markOnboardingStartedIfNeeded() {
  if (onboardingStartedAt !== null) return;
  markOnboardingStarted();
}

export function noteOnboardingStepSkipped() {
  onboardingStepsSkipped += 1;
}

export function captureOnboardingCompleted() {
  const totalDurationSec = onboardingStartedAt
    ? Math.round((Date.now() - onboardingStartedAt) / 1000)
    : null;
  capture('onboarding_completed', {
    total_duration_sec: totalDurationSec,
    steps_skipped_count: onboardingStepsSkipped,
    $set_once: { onboarding_completed_at: new Date().toISOString() },
  });
  // Stop tagging events with onboarding_version now that onboarding is over
  // — see the comment on register() in markOnboardingStarted().
  posthogClient?.unregister('onboarding_version');
}

/**
 * Fires once a Resources activity is actually finished (not just opened/used)
 * — the other half of "meaningful session" (chat_message_sent's 3+ count is
 * the first half). Call this only from the genuine completion point of each
 * exercise, not from a start/usage ping — logFunctionUsage's backend call
 * fires at "used" for some activities (e.g. SleepSupport, at playback start),
 * which is a different moment from "finished" and must not be conflated here.
 */
export function captureResourceActivityCompleted(domain: string) {
  capture('resource_activity_completed', { domain });
}

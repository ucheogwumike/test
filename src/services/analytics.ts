/**
 * src/services/analytics.ts
 * Central PostHog tracking service for Reviel (Expo / React Native).
 *
 * Purpose: engineers should NEVER call posthog.capture() directly in feature code.
 * Import one named function from here per event and call it at the right spot.
 * This keeps event naming, properties, and PII rules consistent and owned in one place.
 *
 * Setup:
 *   npm install posthog-react-native
 *   cd ios && pod install && cd ..
 *   (Expo) requires a native rebuild via EAS Build / dev client — this SDK
 *   uses native modules and will NOT work in plain Expo Go.
 *
 * Docs: https://posthog.com/docs/libraries/react-native
 */

import PostHog from "posthog-react-native";

// ---------------------------------------------------------------------------
// 1. Initialization
// ---------------------------------------------------------------------------
// Call initAnalytics() once, at app startup (in App.tsx's useEffect).
// PROJECT_API_KEY and HOST come from your PostHog project settings
// (Project Settings > API Keys). Use PostHog Cloud host unless self-hosting.

const PROJECT_API_KEY = "YOUR_POSTHOG_PROJECT_API_KEY";
const POSTHOG_HOST = "https://us.i.posthog.com"; // or https://eu.i.posthog.com, or your self-hosted URL

let posthogClient: PostHog | null = null;

export async function initAnalytics(): Promise<PostHog> {
  posthogClient = await PostHog.initAsync(PROJECT_API_KEY, {
    host: POSTHOG_HOST,

    // --- Session replay ---
    // Enabled, but configured to mask sensitive content by default.
    // Reviel is a chat/wellness app: replay should capture UI navigation only,
    // never message text, so this is intentionally locked down.
    enableSessionReplay: true,
    sessionReplayConfig: {
      maskAllTextInputs: true, // never record what users type
      maskAllImages: true, // avoid capturing any user-uploaded images
      captureLog: false, // don't capture console logs (may contain user content)
    },

    // Capture basic app lifecycle automatically (app opened, backgrounded, etc.)
    captureAppLifecycleEvents: true,

    // Queue events locally and flush in batches — good for spotty connectivity
    flushAt: 20,
    flushInterval: 10000, // ms
  });

  return posthogClient;
}

function getClient(): PostHog | null {
  if (!posthogClient) {
    console.warn("[analytics] initAnalytics() has not been called yet — event dropped.");
    return null;
  }
  return posthogClient;
}

// ---------------------------------------------------------------------------
// 2. Identity
// ---------------------------------------------------------------------------
// Call identifyUser() right after login/signup so events tie to a real user
// across devices and sessions. Call resetAnalyticsUser() on logout.

export function identifyUser(userId: string, traits: Record<string, unknown> = {}): void {
  const client = getClient();
  if (!client) return;
  client.identify(userId, traits);
}

export function resetAnalyticsUser(): void {
  const client = getClient();
  if (!client) return;
  client.reset();
}

// ---------------------------------------------------------------------------
// 3. Generic event helper (escape hatch — prefer the named functions below)
// ---------------------------------------------------------------------------

export function trackEvent(eventName: string, properties: Record<string, unknown> = {}): void {
  const client = getClient();
  if (!client) return;
  client.capture(eventName, properties);
}

// ---------------------------------------------------------------------------
// 4. Named event functions — matches the agreed Reviel event list
//    (behavioral/engagement events only; token/cost/safety data stays backend-only)
// ---------------------------------------------------------------------------

export const trackSessionStart = (platform: string): void =>
  trackEvent("session_start", { platform });

export const trackSessionEnd = (durationSeconds: number): void =>
  trackEvent("session_end", { duration_seconds: durationSeconds });

export const trackOnboardingCompleted = (stepsCompleted: number, timeTakenSeconds: number): void =>
  trackEvent("onboarding_completed", {
    steps_completed: stepsCompleted,
    time_taken: timeTakenSeconds,
  });

// Note: tokens_used is included as a property here (not tracked as its own event)
// so engagement and token cost can be cross-filtered in PostHog without
// duplicating the full cost pipeline out of the backend.
export const trackChatMessageSent = (
  messageLength: number,
  feature: "companion" | "plain_chat",
  tokensUsed: number
): void =>
  trackEvent("chat_message_sent", {
    message_length: messageLength,
    feature,
    tokens_used: tokensUsed,
  });

export const trackCompanionInvoked = (triggerType: string): void =>
  trackEvent("companion_invoked", { trigger_type: triggerType });

export type FeatureName = "presence" | "patterns" | "history" | "notifications";

export const trackFeatureUsed = (featureName: FeatureName): void =>
  trackEvent("feature_used", { feature_name: featureName });

export const trackNotificationOpened = (notificationType: string): void =>
  trackEvent("notification_opened", { notification_type: notificationType });

export const trackNotificationActioned = (notificationType: string): void =>
  trackEvent("notification_actioned", { notification_type: notificationType });

export const trackFitbitConnected = (): void => trackEvent("fitbit_connected");

export const trackCalendarConnected = (): void => trackEvent("calendar_connected");

export const trackAppBackgrounded = (): void => trackEvent("app_backgrounded");

export const trackAppForegrounded = (): void => trackEvent("app_foregrounded");

// ---------------------------------------------------------------------------
// 5. Feature flags (optional, for later use)
// ---------------------------------------------------------------------------
// Example: gradually rolling out a new Presence feature to beta users.
//   const enabled = await isFeatureEnabled("presence-v2");

export function isFeatureEnabled(flagKey: string): boolean {
  const client = getClient();
  if (!client) return false;
  return client.isFeatureEnabled(flagKey) ?? false;
}

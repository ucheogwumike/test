export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://server.reviel.app';
export const API_KEY      = process.env.EXPO_PUBLIC_API_KEY ?? '';

// OAuth/billing "bridge" redirect — the backend's own HTTPS callback that the
// in-app browser session (and, on Android, a universal/app link) returns to
// once Google/Apple/Stripe finish. Must stay on the SAME host as API_BASE_URL:
// the backend redirects back to its own origin, so pointing this at a
// different host (e.g. hardcoding server.reviel.app while API_BASE_URL is
// development.reviel.app) means the redirect never matches and the sign-in/
// checkout session just hangs.
export const OAUTH_BRIDGE_URL = `${API_BASE_URL}/auth/bridge`;

// AppsFlyer dev key (shared by Android and iOS). Not secret — see .env for where this comes from.
export const APPSFLYER_DEV_KEY = process.env.EXPO_PUBLIC_APPSFLYER_DEV_KEY ?? '';

// AppsFlyer requires this on iOS only (AppsFlyerLib.initialize() takes
// devKey + appId there; Android's init() only takes devKey). It's the numeric
// App Store Connect Apple ID for Reviel, not a secret.
export const APPSFLYER_IOS_APP_ID = '6807404625';

// Stripe's native SDK is gone — subscriptions are sold through StoreKit / Play
// Billing (see src/hooks/useIapSubscription.ts), and the hosted Stripe Checkout
// flow only ever needs a URL from the backend, never a publishable key.

export const GOOGLE_CLIENT_ID_IOS     = 'YOUR_GOOGLE_IOS_CLIENT_ID.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID_ANDROID = 'YOUR_GOOGLE_ANDROID_CLIENT_ID.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID_WEB     = 'YOUR_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com';

export const APP_VERSION = '2.0.1';

// App Remote SDK (native playback control — see src/lib/music/playback.ts).
// Separate from the backend-mediated Spotify OAuth connection; this one
// authorizes directly against the Spotify app on-device for app-remote-control.
export const SPOTIFY_CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? '';
// Must be registered as a redirect URI for this client ID in the Spotify
// Developer Dashboard. Uses the app's existing `reviel://` scheme (app.config.js).
export const SPOTIFY_REMOTE_REDIRECT_URI = 'reviel://spotify-remote/callback';

// PostHog project token. Not secret — see .env for where this comes from.
export const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? '';
export const POSTHOG_HOST    = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

// Sentry client DSN. Not secret (write-only) — see .env / docs/sentry.md.
// Empty disables reporting entirely (see src/lib/sentry.ts's initSentry).
export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

// Customer.io CDP API key. Not secret — see .env for where this comes from.
// Empty disables the integration entirely (see src/lib/customerio.ts).
export const CUSTOMERIO_CDP_API_KEY = process.env.EXPO_PUBLIC_CUSTOMERIO_CDP_API_KEY ?? '';
export const CUSTOMERIO_REGION      = process.env.EXPO_PUBLIC_CUSTOMERIO_REGION ?? 'us';

// Bump whenever the onboarding question set/flow changes materially, so
// PostHog funnels can compare one version against another instead of
// silently blending them.
export const ONBOARDING_VERSION = 'v3-replit';
// Terms of Use / Privacy Policy version shown on SignUpChoiceScreen's consent
// checkbox — bump when that copy changes.
export const TERMS_VERSION = '1';

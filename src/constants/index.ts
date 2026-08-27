export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://server.reviel.app';
export const API_KEY      = process.env.EXPO_PUBLIC_API_KEY ?? '';

// Stripe's native SDK is gone — subscriptions are sold through StoreKit / Play
// Billing (see src/hooks/useIapSubscription.ts), and the hosted Stripe Checkout
// flow only ever needs a URL from the backend, never a publishable key.

export const GOOGLE_CLIENT_ID_IOS     = 'YOUR_GOOGLE_IOS_CLIENT_ID.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID_ANDROID = 'YOUR_GOOGLE_ANDROID_CLIENT_ID.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID_WEB     = 'YOUR_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com';

export const APP_VERSION = '1.0.0';

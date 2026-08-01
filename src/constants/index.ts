export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://server.reviel.app';
export const API_KEY      = process.env.EXPO_PUBLIC_API_KEY ?? '';

export const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';
// Not sensitive (shown in the Apple Pay sheet UI) — must match ios/reviel/reviel.entitlements.
export const STRIPE_MERCHANT_ID     = process.env.EXPO_PUBLIC_STRIPE_MERCHANT_ID ?? 'merchant.com.reviel.ios';

export const GOOGLE_CLIENT_ID_IOS     = 'YOUR_GOOGLE_IOS_CLIENT_ID.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID_ANDROID = 'YOUR_GOOGLE_ANDROID_CLIENT_ID.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID_WEB     = 'YOUR_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com';

export const APP_VERSION = '1.0.0';

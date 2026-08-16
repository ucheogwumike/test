import { Platform } from 'react-native';

/**
 * Store product IDs for the auto-renewing subscriptions, keyed by the backend
 * plan key from GET /billing/plans (never 'free' — that plan isn't sold).
 *
 * These are NOT Stripe price IDs and can't be derived from the backend: you
 * create each subscription by hand in App Store Connect (Subscriptions → a
 * subscription group) and Google Play Console (Monetise → Subscriptions), and
 * you choose the identifier there. The strings below must match those consoles
 * character-for-character, or fetchProducts() returns an empty list and the
 * subscribe button stays disabled.
 *
 * Apple and Google are separate namespaces so the same string works in both;
 * they're split here only so one platform can diverge without touching the other.
 */
const APPLE_SKUS: Record<string, string> = {
  elite: 'reviel_elite_monthly',
  elite_plus: 'reviel_elite_plus_yearly',
};

const GOOGLE_SKUS: Record<string, string> = {
  elite: 'reviel_elite_monthly',
  elite_plus: 'reviel_elite_plus_yearly',
};

const SKUS = Platform.OS === 'ios' ? APPLE_SKUS : GOOGLE_SKUS;

/** Every SKU to load from the store on startup — the argument to fetchProducts(). */
export const ALL_IAP_SKUS = Object.values(SKUS);

/** Store product ID for a backend plan key; undefined when that plan isn't sold in-app. */
export const skuForPlan = (planKey: string): string | undefined => SKUS[planKey];

/**
 * Backend plan key for a store product ID. Needed because purchases can arrive
 * unsolicited — a restore, a deferred Android payment, or a transaction that was
 * paid for but never finished because the app died mid-flow — and those events
 * carry only the SKU.
 */
export const planForSku = (sku: string): string | undefined =>
  Object.keys(SKUS).find(key => SKUS[key] === sku);

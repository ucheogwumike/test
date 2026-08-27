import { Platform } from 'react-native';

/**
 * Store identifiers for the auto-renewing subscriptions, keyed by the backend
 * plan key from GET /billing/plans (never 'free' — that plan isn't sold).
 *
 * These are NOT Stripe price IDs and can't be derived from the backend: you
 * create them by hand in App Store Connect and Google Play Console, and you
 * choose the identifiers there. The strings below must match those consoles
 * character-for-character, or fetchProducts() returns an empty list and the
 * subscribe button stays disabled.
 *
 * The two stores model this differently, and the shapes are not symmetric:
 *
 *   iOS   — one *product* per plan, both inside a single subscription group
 *           (the group is what makes upgrading/downgrading a swap rather than
 *           a second subscription).
 *   Android — one *subscription* (ANDROID_SUBSCRIPTION_ID) containing one
 *           *base plan* per billing period. Play models different billing
 *           periods of the same entitlement as base plans, not as separate
 *           products, so there is exactly one product ID to fetch and the plan
 *           is identified by base plan ID.
 *
 * expo-iap bridges the two with `currentPlanId` on a Purchase: the base plan ID
 * on Android, the product ID on iOS. That's the value planForPlanId() takes,
 * which is why the maps below hold different kinds of identifier per platform.
 */

/**
 * The single Play subscription every base plan hangs off. Only meaningful on
 * Android; iOS has no equivalent layer.
 *
 * Play product IDs are immutable — renaming means deleting and recreating, and
 * a deleted ID can never be reused. Changing this string requires a matching
 * subscription to already exist in Play Console.
 */
export const ANDROID_SUBSCRIPTION_ID = 'reviel_subscription';

/** iOS: App Store Connect product IDs, one per plan. */
const APPLE_PLAN_IDS: Record<string, string> = {
  elite: 'reviel_elite_monthly',
  elite_plus: 'reviel_elite_plus_yearly',
};

/** Android: base plan IDs within ANDROID_SUBSCRIPTION_ID. Note the hyphens —
 *  Play rejects underscores in base plan IDs, so these can't match the Apple
 *  product IDs even though they name the same plans. */
const GOOGLE_PLAN_IDS: Record<string, string> = {
  elite: 'reviel-elite-monthly',
  elite_plus: 'reviel-elite-plus-yearly',
};

const PLAN_IDS = Platform.OS === 'ios' ? APPLE_PLAN_IDS : GOOGLE_PLAN_IDS;

/**
 * Everything to load from the store on startup — the argument to fetchProducts().
 * On Android that's the one subscription (its base plans arrive with it as
 * offers); on iOS it's every product.
 */
export const ALL_IAP_SKUS = Platform.OS === 'ios'
  ? Object.values(APPLE_PLAN_IDS)
  : [ANDROID_SUBSCRIPTION_ID];

/**
 * Store identifier for a backend plan key — an App Store product ID on iOS, a
 * base plan ID on Android. Undefined when that plan isn't sold in-app.
 */
export const planIdForPlan = (planKey: string): string | undefined => PLAN_IDS[planKey];

/**
 * Backend plan key for a store identifier — pass a Purchase's `currentPlanId`.
 * Needed because purchases can arrive unsolicited (a restore, a deferred
 * Android payment, or a transaction the app never finished because it was
 * killed mid-flow), and those events carry only the store's own identifiers.
 */
export const planForPlanId = (planId?: string | null): string | undefined =>
  planId ? Object.keys(PLAN_IDS).find(key => PLAN_IDS[key] === planId) : undefined;

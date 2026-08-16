import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import {
  useIAP,
  finishTransaction,
  getAvailablePurchases,
  ErrorCode,
  type Purchase,
  type ProductSubscription,
} from 'expo-iap';
import { useAppDispatch } from './useAppDispatch';
import { useAppSelector } from './useAppSelector';
import { verifyIapPurchase } from '../store/slices/billingSlice';
import { ALL_IAP_SKUS, planForSku, skuForPlan } from '../constants/iap';

export type IapOutcome = 'success' | 'cancelled' | 'pending' | 'failed';
export interface IapResult {
  outcome: IapOutcome;
  message?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Android subscriptions are bought through a specific *offer* on a base plan, so
 * requestPurchase needs an offerToken. Prefer an offer that starts free (the
 * intro/trial offer the user is eligible for) and fall back to the first one —
 * Play only returns offers this user actually qualifies for.
 */
function pickOfferToken(product: ProductSubscription): string | undefined {
  if (product.platform !== 'android') return undefined;
  const offers = product.subscriptionOffers.filter(o => o.offerTokenAndroid);
  const free = offers.find(o => o.pricingPhasesAndroid?.pricingPhaseList[0]?.priceAmountMicros === '0');
  return (free ?? offers[0])?.offerTokenAndroid ?? undefined;
}

/**
 * Store-native subscription purchases (StoreKit 2 / Google Play Billing) via
 * expo-iap — this replaces the old Stripe Apple Pay / Google Pay wallet sheet.
 *
 * Entitlement still comes from the server, never from the store client: every
 * completed transaction is POSTed to /billing/iap/verify, and only once the
 * backend confirms it do we call finishTransaction(). Acknowledging first would
 * mean a forged or refunded receipt is accepted permanently; leaving a valid one
 * unfinished is safe, because the store re-delivers it on the next launch (Play
 * auto-refunds after 3 days, which is why the retry path matters).
 *
 * `subscribe()` resolves the same shape the old payWithWallet() did, so callers
 * keep their existing "start → await → confirm" flow.
 */
export function useIapSubscription() {
  const dispatch = useAppDispatch();
  const userId = useAppSelector(s => s.auth.user?.user_id);

  // Purchases arrive on an event, not from requestPurchase()'s promise, so the
  // in-flight subscribe() call parks its resolver here for the listener to settle.
  const pending = useRef<((r: IapResult) => void) | null>(null);
  const settle = (result: IapResult) => {
    const resolve = pending.current;
    pending.current = null;
    resolve?.(result);
  };

  // Verify with the backend, then acknowledge with the store. Also runs for
  // purchases that arrive unsolicited — a restore, a deferred Android payment
  // that finally cleared, or a transaction the app never finished because it was
  // killed mid-flow — in which case `pending` is empty and settle() is a no-op.
  const finalise = useCallback(async (purchase: Purchase) => {
    // Android slow payment methods (bank transfer, cash) land here before money
    // moves. Nothing to verify yet; the store re-delivers once it clears.
    if (purchase.purchaseState === 'pending') {
      settle({ outcome: 'pending' });
      return;
    }

    const plan = planForSku(purchase.productId);
    const token = purchase.purchaseToken;
    if (!plan || !token) {
      console.log('[IAP] unmappable purchase', purchase.productId, { plan, hasToken: !!token });
      settle({ outcome: 'failed', message: "We couldn't read that purchase. Please contact support." });
      return;
    }

    const res = await dispatch(verifyIapPurchase({
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      plan,
      product_id: purchase.productId,
      purchase_token: token,
      // iOS always has a transaction ID; on Android it's the order ID, absent for test purchases.
      transaction_id: purchase.transactionId ?? purchase.id,
      package_name: 'packageNameAndroid' in purchase ? purchase.packageNameAndroid ?? undefined : undefined,
    }));

    if ((res as any).meta?.requestStatus === 'rejected') {
      // Deliberately NOT finished — we retry on the next launch when the store
      // re-delivers it, rather than acknowledging something the server rejected.
      settle({ outcome: 'failed', message: (res.payload as string) ?? 'Could not verify your purchase' });
      return;
    }

    try {
      await finishTransaction({ purchase, isConsumable: false });
    } catch (e) {
      // Entitlement is already granted server-side; an unfinished transaction
      // just gets re-delivered and re-verified (the backend must be idempotent).
      console.log('[IAP] finishTransaction failed', e);
    }
    settle({ outcome: 'success' });
  }, [dispatch]);

  const { connected, subscriptions, fetchProducts, requestPurchase } = useIAP({
    onPurchaseSuccess: finalise,
    onPurchaseError: (error) => {
      if (error.code === ErrorCode.UserCancelled) { settle({ outcome: 'cancelled' }); return; }
      console.log('[IAP] purchase error', error.code, error.message);
      settle({
        outcome: 'failed',
        message: error.code === ErrorCode.AlreadyOwned
          ? 'You already own this subscription — try "Restore purchases".'
          : error.message,
      });
    },
    onError: (error) => console.log('[IAP] store error', error.message),
  });

  // Load the catalogue as soon as the store connection is up; `subscriptions`
  // then holds the products (and, on Android, the offer tokens) we need to buy.
  useEffect(() => {
    if (!connected || ALL_IAP_SKUS.length === 0) return;
    fetchProducts({ skus: ALL_IAP_SKUS, type: 'subs' })
      .catch(e => console.log('[IAP] fetchProducts failed', e));
  }, [connected, fetchProducts]);

  useEffect(() => () => { pending.current = null; }, []);

  /** True once the store is reachable and has returned at least one product. */
  const iapReady = connected && subscriptions.length > 0;

  /** Store-formatted price for a plan ("$14.99"), or undefined before the catalogue loads. */
  const displayPriceForPlan = useCallback((planKey: string): string | undefined => {
    const sku = skuForPlan(planKey);
    return sku ? subscriptions.find(s => s.id === sku)?.displayPrice : undefined;
  }, [subscriptions]);

  const subscribe = useCallback(async (planKey: string): Promise<IapResult> => {
    const sku = skuForPlan(planKey);
    if (!sku) return { outcome: 'failed', message: 'That plan isn\'t available in the app store.' };
    if (!connected) return { outcome: 'failed', message: 'The store isn\'t available right now. Please try again.' };

    const product = subscriptions.find(s => s.id === sku);
    if (!product) return { outcome: 'failed', message: 'That plan isn\'t available in the app store yet.' };

    const result = new Promise<IapResult>(resolve => { pending.current = resolve; });
    try {
      await requestPurchase({
        type: 'subs',
        request: {
          // appAccountToken must be a UUID; skip it rather than have StoreKit reject the purchase.
          apple: { sku, appAccountToken: userId && UUID_RE.test(userId) ? userId : undefined },
          google: {
            skus: [sku],
            obfuscatedAccountId: userId,
            subscriptionOffers: (() => {
              const offerToken = pickOfferToken(product);
              return offerToken ? [{ sku, offerToken }] : undefined;
            })(),
          },
        },
      });
    } catch (e: any) {
      // Thrown synchronously (bad params, store unreachable) — the error event
      // never fires in that case, so settle here or the caller waits forever.
      console.log('[IAP] requestPurchase threw', e);
      settle({ outcome: 'failed', message: e?.message ?? 'Could not start the purchase.' });
    }
    return result;
  }, [connected, subscriptions, requestPurchase, userId]);

  /**
   * Re-delivers anything this Apple ID / Google account already owns and pushes
   * it back through verification. Required by App Store review, and the way out
   * of "you already own this" after a reinstall or account switch.
   */
  const restore = useCallback(async (): Promise<IapResult> => {
    let purchases: Purchase[] = [];
    try {
      purchases = (await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true })) ?? [];
    } catch (e: any) {
      return { outcome: 'failed', message: e?.message ?? 'Could not reach the store.' };
    }

    const owned = purchases.filter(p => planForSku(p.productId));
    if (owned.length === 0) {
      return { outcome: 'failed', message: 'No previous subscription found on this account.' };
    }

    // Newest first — if several are owned, the latest one decides the plan.
    for (const purchase of owned.sort((a, b) => b.transactionDate - a.transactionDate)) {
      const result = new Promise<IapResult>(resolve => { pending.current = resolve; });
      await finalise(purchase);
      const { outcome, message } = await result;
      if (outcome === 'success') return { outcome };
      if (outcome === 'failed') return { outcome, message };
    }
    return { outcome: 'failed', message: 'No previous subscription found on this account.' };
  }, [finalise]);

  return { iapReady, connected, subscriptions, displayPriceForPlan, subscribe, restore };
}

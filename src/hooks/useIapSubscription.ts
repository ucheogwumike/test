import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import {
  useIAP,
  finishTransaction,
  getAvailablePurchases,
  openRedeemOfferCodeAndroid,
  presentCodeRedemptionSheetIOS,
  ErrorCode,
  type Purchase,
  type PurchaseIOS,
  type ProductSubscription,
} from 'expo-iap';
import { useAppDispatch } from './useAppDispatch';
import { useAppSelector } from './useAppSelector';
import { fetchUnifiedStatus, verifyApplePurchase, verifyGooglePlayPurchase } from '../store/slices/billingSlice';
import { ALL_IAP_SKUS, ANDROID_SUBSCRIPTION_ID, planForPlanId, planIdForPlan } from '../constants/iap';
import type { UnifiedSubscriptionStatus } from '../types/api';
import { logAppsFlyerEvent, AFInAppEventType, AF_START_TRIAL, AF_SUBSCRIBE } from '../lib/appsflyer';
import { Sentry } from '../lib/sentry';

/** Marketing-event info captured at purchase-request time (see subscribe()) —
 *  the Purchase object handed back on success doesn't carry price/offer
 *  details, so this is resolved from the catalogue before requestPurchase()
 *  fires, then read back once the purchase actually completes. */
/**
 * `isTrial` here is only Android's authoritative signal (it's derived from the
 * exact offer token requested, which is exactly what gets bought). For iOS,
 * finalise() ignores this and re-derives isTrial from the completed purchase
 * instead — see the comment there.
 */
interface PendingPurchaseEventInfo {
  isTrial: boolean;
  productId: string;
  revenue: number;
  currency: string;
}

export type IapOutcome = 'success' | 'cancelled' | 'pending' | 'failed' | 'account_mismatch' | 'already_owned';
export interface IapResult {
  outcome: IapOutcome;
  title?: string;
  message?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Android subscriptions are bought through a specific *offer* on a base plan, so
 * requestPurchase needs an offerToken. Both plans live under one Play
 * subscription, so the offers must be narrowed to the requested base plan first
 * — every offer on the product comes back in the same list, and picking blindly
 * would sell the yearly plan to someone who tapped monthly.
 *
 * Within a base plan, prefer an offer that starts free (the intro/trial offer)
 * and fall back to the first remaining offer (Play Console's priority order,
 * or the plain base plan if nothing else qualifies) — Play only returns offers
 * this user actually qualifies for. Base plans can carry more than one offer
 * (e.g. a free trial alongside a separate percentage-off offer), so this must
 * be the single source of truth for "which offer" — both the purchase (via
 * offerTokenAndroid) and the displayed price need to agree on the same one.
 */
function selectOfferAndroid(product: ProductSubscription, basePlanId: string) {
  if (product.platform !== 'android') return undefined;
  const offers = product.subscriptionOffers.filter(
    o => o.basePlanIdAndroid === basePlanId && o.offerTokenAndroid,
  );
  const free = offers.find(o => o.pricingPhasesAndroid?.pricingPhaseList[0]?.priceAmountMicros === '0');
  return free ?? offers[0];
}

/**
 * Translates a raw PurchaseError (from requestPurchase()'s rejection or the
 * onPurchaseError listener) into copy a user can act on. The raw SDK message
 * ("Invalid arguments provided to the API") and debugMessage are never shown
 * on screen — only logged and sent to Sentry by the caller — since they're
 * meaningless to a user and don't say whether they were charged.
 */
function mapStoreError(error: any): IapResult {
  const code = String(error?.code ?? '').toLowerCase();
  const rawMessage = `${error?.debugMessage ?? ''} ${error?.message ?? ''}`.toLowerCase();
  const storeName = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';

  // 1. User backed out of the sheet — never show an error
  if (code === ErrorCode.UserCancelled || code === 'e_user_cancelled' || code === 'user-cancelled') {
    return { outcome: 'cancelled' };
  }

  // 2. Android Google Play account already owns a subscription tied to a different Reviel userId
  if (rawMessage.includes("account identifiers don't match")) {
    return {
      outcome: 'account_mismatch',
      title: 'Subscription linked to another account',
      message:
        'This Google Play account already has a subscription tied to a different Reviel profile. You have not been charged—sign in to your original account or restore your purchase.',
    };
  }

  // 3. User already owns this subscription on their Apple ID / Google account
  if (code === ErrorCode.AlreadyOwned || code === 'already-owned' || rawMessage.includes('already own')) {
    return {
      outcome: 'already_owned',
      title: 'Already subscribed',
      message: `Your ${storeName} account already owns this subscription. Tap "Restore Purchase" to unlock your access.`,
    };
  }

  // 4. Technical / SDK / Connection issues (never expose raw API errors)
  if (
    code === 'developer-error' ||
    code === 'service-disconnected' ||
    code === 'billing-unavailable' ||
    code === 'service-unavailable' ||
    code === 'network-error' ||
    rawMessage.includes('invalid arguments')
  ) {
    return {
      outcome: 'failed',
      title: `Couldn't reach ${storeName}`,
      message: `We couldn't connect to ${storeName} right now. You haven't been charged—please try again in a moment.`,
    };
  }

  // 5. Fallback for unexpected store errors
  return {
    outcome: 'failed',
    title: 'Subscription not completed',
    message: `Something went wrong while connecting to ${storeName}. You haven't been charged—please try again.`,
  };
}

/**
 * Store-native subscription purchases via expo-iap — this replaces the old
 * Stripe Apple Pay / Google Pay wallet sheet.
 *
 * Entitlement comes from the server, never from the store client: the purchase
 * is POSTed to /google-play/verify (Android) or /apple/verify (iOS), and only
 * once the backend confirms it do we call finishTransaction(). On Android the
 * backend also *acknowledges* the purchase with Google, which is the step that
 * stops the 3-day auto-refund — finishTransaction() here only clears it from
 * the local queue. Leaving a purchase unfinished is safe: the store re-delivers
 * it on the next launch, which is why verification failures deliberately skip it.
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
    // Any attempt that didn't reach finalise()'s success branch (cancelled,
    // failed, thrown) must not leave stale event info for some later,
    // unrelated purchase to pick up.
    if (result.outcome !== 'success') pendingEventInfo.current = null;
    resolve?.(result);
  };

  // Set by subscribe() right before requestPurchase(), read once by finalise()
  // when that same purchase completes. Restore/reconcile never set this, which
  // is how finalise() tells "a purchase just happened" apart from "replaying
  // one that already happened" (see fireEvents below).
  const pendingEventInfo = useRef<PendingPurchaseEventInfo | null>(null);

  // Verify with the backend, then acknowledge with the store. Also runs for
  // purchases that arrive unsolicited — a restore, a deferred Android payment
  // that finally cleared, or a transaction the app never finished because it was
  // killed mid-flow — in which case `pending` is empty and settle() is a no-op.
  //
  // `fireEvents` is only true from the onPurchaseSuccess listener below — a
  // genuinely new transaction the store just delivered. restore() and
  // reconcilePurchases() call finalise() directly for purchases that already
  // happened (possibly on a prior install/session), so they must never re-fire
  // AppsFlyer's af_purchase/af_subscribe/af_start_trial or revenue gets
  // double-counted every time the app resumes.
  // `onDone` is how the caller gets this purchase's outcome — it must NOT
  // assume `pending.current` belongs to it. reconcilePurchases() and restore()
  // call this for purchases that have nothing to do with whatever the user is
  // actively buying right now, so resolving the *shared* pending slot here
  // would steal (or starve) a concurrent subscribe() call's promise, leaving
  // its `busy` state stuck forever even though this unrelated purchase's own
  // result already landed. Only onPurchaseSuccess passes the shared `settle`,
  // since that callback genuinely is the live, single in-flight purchase.
  const finalise = useCallback(async (
    purchase: Purchase,
    onDone: (result: IapResult) => void,
    opts?: { fireEvents?: boolean },
  ) => {
    // Android slow payment methods (bank transfer, cash) land here before money
    // moves. Nothing to verify yet; the store re-delivers once it clears.
    if (purchase.purchaseState === 'pending') {
      onDone({ outcome: 'pending' });
      return;
    }

    // The token is the entire request either way: the backend re-reads product,
    // plan, expiry and renewal state directly from the store, so there is
    // nothing else to send and nothing the client could claim that would be
    // trusted.
    let res;
    if (Platform.OS === 'ios') {
      // expo-iap surfaces the signed StoreKit 2 transaction (the JWS) through
      // the same `purchaseToken` field Android's purchase token occupies;
      // `transactionId` is always present on a PurchaseIOS as a fallback.
      res = await dispatch(verifyApplePurchase(
        purchase.purchaseToken
          ? { jws_representation: purchase.purchaseToken }
          : { transaction_id: purchase.transactionId ?? undefined },
      ));
    } else {
      const token = purchase.purchaseToken;
      if (!token) {
        console.log('[IAP] purchase with no token', purchase.productId);
        onDone({ outcome: 'failed', message: "We couldn't read that purchase. Please contact support." });
        return;
      }
      res = await dispatch(verifyGooglePlayPurchase(token));
    }
    console.log('[IAP] verify purchase ->', JSON.stringify(res.payload ?? (res as any).error));

    if ((res as any).meta?.requestStatus === 'rejected') {
      // Deliberately NOT finished — we retry on the next launch when the store
      // re-delivers it, rather than acknowledging something the server rejected.
      Sentry.captureMessage('Store purchase verification rejected by server', {
        level: 'error',
        tags: { feature: 'payments', platform: Platform.OS, store: Platform.OS === 'ios' ? 'apple' : 'google_play' },
        extra: { product_id: purchase.productId, message: res.payload },
      });
      onDone({ outcome: 'failed', message: (res.payload as string) ?? 'Could not verify your purchase' });
      return;
    }

    // Verify succeeded — but confirm the server actually granted an active
    // entitlement. A successful verify call that still reports inactive here
    // is exactly "charged but locked out", the #1 billing complaint, so it's
    // always worth a high-severity alert even though nothing above failed outright.
    const verifiedStatus = res.payload as UnifiedSubscriptionStatus | undefined;
    if (verifiedStatus && verifiedStatus.subscription_status !== true) {
      Sentry.captureMessage('Purchase verified but subscription is not active', {
        level: 'fatal',
        tags: { feature: 'payments', scenario: 'paid_but_locked_out', platform: Platform.OS },
        extra: { product_id: purchase.productId },
      });
    }

    try {
      await finishTransaction({ purchase, isConsumable: false });
    } catch (e) {
      // Entitlement is already granted server-side; an unfinished transaction
      // just gets re-delivered and re-verified (the backend must be idempotent).
      console.log('[IAP] finishTransaction failed', e);
      Sentry.captureException(e, {
        level: 'warning', // not user-facing — entitlement is already granted
        tags: { feature: 'payments', platform: Platform.OS },
        extra: { product_id: purchase.productId },
      });
    }

    // Only the live subscribe() flow (fireEvents) owns pendingEventInfo — a
    // background reconcile/restore finalise() for some other purchase must not
    // read or clear it, or it could wipe out the info a concurrent, genuinely
    // in-flight purchase is waiting to fire its AppsFlyer event with.
    const eventInfo = opts?.fireEvents ? pendingEventInfo.current : undefined;
    if (opts?.fireEvents) pendingEventInfo.current = null;
    if (eventInfo) {
      // Android's isTrial guess (above) is authoritative: it's read off the
      // exact offer token requested, so what was asked for is what was bought.
      // iOS can't use the same guess at request time — product.introductoryPricePaymentModeIOS
      // only says the *product* has a configured trial offer, not that *this*
      // transaction actually used it, so it was true for virtually every
      // purchase (including renewals and repeat buyers), which is why iOS has
      // only ever fired AF_START_TRIAL and never a revenue event. The completed
      // purchase's offerIOS is the real per-transaction signal: it's only
      // populated when a trial/intro/win-back offer was actually applied.
      const isTrial = Platform.OS === 'ios'
        ? (purchase as PurchaseIOS).offerIOS?.paymentMode === 'free-trial'
        : eventInfo.isTrial;

      if (isTrial) {
        logAppsFlyerEvent(AF_START_TRIAL, { af_content_id: eventInfo.productId });
      } else {
        const orderId = purchase.transactionId ?? purchase.id;
        // af_revenue must go on exactly one event — AppsFlyer counts af_subscribe
        // and af_purchase independently, so carrying revenue on both doubles the
        // reported revenue for the same transaction.
        logAppsFlyerEvent(AF_SUBSCRIBE, {
          af_content_id: eventInfo.productId,
          af_currency: eventInfo.currency,
          af_revenue: eventInfo.revenue,
          af_order_id: orderId,
        });
        logAppsFlyerEvent(AFInAppEventType.PURCHASE, {
          af_content_id: eventInfo.productId,
          af_order_id: orderId,
        });
      }
    }

    onDone({ outcome: 'success' });
  }, [dispatch]);

  const { connected, subscriptions, fetchProducts, requestPurchase } = useIAP({
    onPurchaseSuccess: (purchase) => finalise(purchase, settle, { fireEvents: true }),
    onPurchaseError: (error) => {
      const result = mapStoreError(error);
      if (result.outcome === 'cancelled') { settle(result); return; }
      console.log('[IAP] purchase error', error.code, error.message);
      Sentry.captureException(error, {
        tags: { feature: 'payments', platform: Platform.OS, store_error_code: error.code },
      });
      settle(result);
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
    const planId = planIdForPlan(planKey);
    if (!planId) return undefined;

    // iOS prices the product itself; on Android both plans share one product, so
    // the price lives on the base plan's offer instead.
    if (Platform.OS === 'ios') return subscriptions.find(s => s.id === planId)?.displayPrice;

    const product = subscriptions.find(s => s.id === ANDROID_SUBSCRIPTION_ID);
    if (product?.platform !== 'android') return undefined;
    const offer = product.subscriptionOffers.find(o => o.basePlanIdAndroid === planId);
    // The recurring price is the *last* phase — earlier phases are the free
    // trial or intro rate, and showing $0.00 as the plan price would be a lie.
    const phases = offer?.pricingPhasesAndroid?.pricingPhaseList;
    return phases?.[phases.length - 1]?.formattedPrice ?? offer?.displayPrice;
  }, [subscriptions]);

  const subscribe = useCallback(async (planKey: string): Promise<IapResult> => {
    const planId = planIdForPlan(planKey);
    if (!planId) return { outcome: 'failed', message: 'That plan isn\'t available in the app store.' };
    if (!connected) return { outcome: 'failed', message: 'The store isn\'t available right now. Please try again.' };

    // iOS buys the product for the plan; Android buys an offer on a base plan of
    // the one shared subscription, so the product to look up isn't the plan ID.
    const productId = Platform.OS === 'ios' ? planId : ANDROID_SUBSCRIPTION_ID;
    const product = subscriptions.find(s => s.id === productId);
    if (!product) return { outcome: 'failed', message: 'That plan isn\'t available in the app store yet.' };

    // No offer for this base plan means Play won't sell it to this user. Bail
    // rather than purchase without a token, which would charge them for
    // whichever plan Play picks by default.
    const androidOffer = product.platform === 'android' ? selectOfferAndroid(product, planId) : undefined;
    const offerToken = androidOffer?.offerTokenAndroid;
    if (product.platform === 'android' && !offerToken) {
      return { outcome: 'failed', message: 'That plan isn\'t available on your account right now.' };
    }

    // Stashed for finalise() to read once this purchase actually completes —
    // the offer/pricing info isn't available from the Purchase object itself.
    if (androidOffer) {
      const phases = androidOffer.pricingPhasesAndroid?.pricingPhaseList ?? [];
      const paidPhase = phases[phases.length - 1];
      pendingEventInfo.current = {
        isTrial: phases[0]?.priceAmountMicros === '0',
        productId,
        revenue: paidPhase ? Number(paidPhase.priceAmountMicros) / 1_000_000 : 0,
        currency: paidPhase?.priceCurrencyCode ?? '',
      };
    } else if (product.platform === 'ios') {
      // iOS prices the product directly rather than a per-offer price list.
      // isTrial is left false here (unlike Android) — finalise() re-derives it
      // from the completed purchase's offerIOS instead, since the product-level
      // introductoryPricePaymentModeIOS only says the product *has* a configured
      // trial, not that this transaction actually used it.
      pendingEventInfo.current = {
        isTrial: false,
        productId,
        revenue: product.price ?? 0,
        currency: product.currency,
      };
    }

    // A user may hold at most one active subscription across all providers, so
    // check before opening the store sheet. The backend's 409 is the backstop,
    // but by then the user has already been through Google's purchase UI.
    // A failed check is not treated as a block — the 409 still covers us, and
    // refusing to sell on a flaky network would be worse.
    const existing = await dispatch(fetchUnifiedStatus());
    if (existing.meta.requestStatus === 'fulfilled'
      && (existing.payload as UnifiedSubscriptionStatus).subscription_status) {
      return { outcome: 'failed', message: 'You already have an active subscription on this account.' };
    }

    const result = new Promise<IapResult>(resolve => { pending.current = resolve; });
    try {
      await requestPurchase({
        type: 'subs',
        request: {
          // appAccountToken must be a UUID; skip it rather than have StoreKit reject the purchase.
          apple: { sku: productId, appAccountToken: userId && UUID_RE.test(userId) ? userId : undefined },
          google: {
            skus: [productId],
            obfuscatedAccountId: userId,
            subscriptionOffers: offerToken ? [{ sku: productId, offerToken }] : undefined,
          },
        },
      });
    } catch (e: any) {
      // Thrown synchronously (bad params, store unreachable) — the error event
      // never fires in that case, so settle here or the caller waits forever.
      console.log('[IAP] requestPurchase threw', e);
      Sentry.captureException(e, {
        tags: { feature: 'payments', platform: Platform.OS },
        extra: { product_id: productId },
      });
      settle(mapStoreError(e));
    }
    return result;
  }, [connected, subscriptions, requestPurchase, userId, dispatch]);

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
      Sentry.captureException(e, { tags: { feature: 'payments', scenario: 'restore', platform: Platform.OS } });
      return { outcome: 'failed', message: e?.message ?? 'Could not reach the store.' };
    }

    const owned = purchases.filter(p => planForPlanId(p.currentPlanId ?? p.productId));
    if (owned.length === 0) {
      return { outcome: 'failed', message: 'No previous subscription found on this account.' };
    }

    // Newest first — if several are owned, the latest one decides the plan.
    // Each purchase gets its own local resolver rather than the shared
    // `pending` ref, so this never races with (or gets raced by) a concurrent
    // subscribe() call or background reconcilePurchases() pass.
    for (const purchase of owned.sort((a, b) => b.transactionDate - a.transactionDate)) {
      const { outcome, message } = await new Promise<IapResult>(resolve => { finalise(purchase, resolve); });
      if (outcome === 'success') return { outcome };
      if (outcome === 'failed') return { outcome, message };
    }
    return { outcome: 'failed', message: 'No previous subscription found on this account.' };
  }, [finalise]);

  /**
   * Silent background reconciliation — unlike restore(), this is not a user
   * action and never surfaces an alert. Re-delivers anything the store still
   * considers unfinished (e.g. a purchase that charged the card but never
   * reached the verify endpoint, whether from a dropped network call or a
   * killed app) and pushes it through finalise() again, which is safe to call
   * repeatedly since the backend's verify endpoints are idempotent.
   * Call this on screen mount/refresh rather than only at purchase time.
   */
  const reconcilePurchases = useCallback(async () => {
    // Callers fire this from a mount effect, which races the native billing
    // client's own async startup — on Android, calling getAvailablePurchases()
    // before `connected` flips true throws "Billing client not ready" instead
    // of returning an empty/queued result. Nothing to reconcile yet anyway.
    if (!connected) return;

    // A subscribe() call is actively waiting on the store — don't go digging
    // through unrelated purchases while that's happening. This is a courtesy
    // skip, not the safety mechanism: finalise() below never touches the
    // shared `pending` ref regardless, so even a purchase that starts the
    // instant after this check can't be stolen or starved by this loop.
    if (pending.current) return;

    let purchases: Purchase[] = [];
    try {
      purchases = (await getAvailablePurchases()) ?? [];
    } catch (e: any) {
      console.log('[IAP] reconcile getAvailablePurchases failed', e?.message ?? e);
      Sentry.captureException(e, { tags: { feature: 'payments', scenario: 'reconcile', platform: Platform.OS } });
      return;
    }
    console.log('[IAP] reconcile getAvailablePurchases ->', JSON.stringify(purchases));

    // Background bookkeeping — nobody is awaiting this purchase's outcome, and
    // critically it must never touch the shared `pending` ref: these purchases
    // are unrelated to whatever the user may be actively buying right now, and
    // resolving a foreground subscribe() call with an unrelated result here is
    // exactly what used to leave the purchase button stuck in its loading
    // state after a real, unrelated purchase error had already fired.
    for (const purchase of purchases) {
      if (pending.current) return; // a purchase started mid-loop — stop, don't step on it
      await new Promise<void>(resolve => { finalise(purchase, () => resolve()); });
    }
  }, [connected, finalise]);

  /**
   * Opens the store's own code-redemption UI — Apple's redemption sheet on
   * iOS, the Play Store's promo/offer-code page on Android. Apple/Google own
   * code entry and validation entirely; this app never sees the code. Any
   * resulting purchase arrives through the same onPurchaseSuccess listener as
   * an ordinary buy, and Redux updates on its own once finalise() verifies it
   * — but the *screen* doesn't necessarily re-render off that alone (e.g. the
   * first-run onboarding stack only advances past Paywall when told to, it
   * doesn't watch billingStatus), so the Android path below reports back via
   * `onRedeemed` once restore() actually settles.
   *
   * Android redeems in the separate Play Store app, so this can be
   * backgrounded long enough to miss that listener event entirely — expo-iap
   * itself recommends reconciling with getAvailablePurchases() on resume, so
   * that's what the AppState listener below does via restore().
   */
  const redeemCode = useCallback(async (onRedeemed?: (result: IapResult) => void): Promise<IapResult> => {
    if (Platform.OS === 'ios') {
      try {
        await presentCodeRedemptionSheetIOS();
      } catch (e: any) {
        return { outcome: 'failed', message: e?.message ?? 'Could not open the redeem code screen.' };
      }
      return { outcome: 'pending' };
    }

    let launched = false;
    try {
      launched = await openRedeemOfferCodeAndroid();
    } catch (e: any) {
      return { outcome: 'failed', message: e?.message ?? 'Could not open Google Play redeem.' };
    }
    if (!launched) {
      return { outcome: 'failed', message: "Redeeming codes isn't available on this device." };
    }

    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      sub.remove();
      restore().then(result => onRedeemed?.(result));
    });
    return { outcome: 'pending' };
  }, [restore]);

  return {
    iapReady, connected, subscriptions, displayPriceForPlan, subscribe, restore, redeemCode,
    reconcilePurchases,
  };
}

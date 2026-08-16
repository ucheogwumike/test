import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { billingApi } from '../../api/account';
import type { SubscriptionStatus, IapVerifyPayload, CouponInfo, BillingPlan } from '../../types/api';

interface BillingState {
  status: SubscriptionStatus | null;
  isDebugStatus: boolean;   // true while `status` is the dev "Skip" fake, not server-confirmed
  plans: BillingPlan[];     // live catalogue from GET /billing/plans (includes "free")
  isLoading: boolean;       // status fetch in flight
  plansLoading: boolean;    // plans fetch in flight
  checkoutLoading: boolean; // subscribe / portal launch in flight
  couponLoading: boolean;   // coupon validation in flight
  error: string | null;
}

const initialState: BillingState = {
  status: null,
  isDebugStatus: false,
  plans: [],
  isLoading: false,
  plansLoading: false,
  checkoutLoading: false,
  couponLoading: false,
  error: null,
};

// Live plan catalogue (keys, prices, trial length) — lets the UI pick a plan
// key dynamically instead of hardcoding 'elite'/'elite_plus'.
export const fetchPlans = createAsyncThunk<BillingPlan[], void>(
  'billing/plans',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await billingApi.getPlans();
      console.log('[billing] plans response:', JSON.stringify(data, null, 2));
      if (!data.data) return rejectWithValue(data.message || 'Failed to load plans');
      return data.data.plans;
    } catch (e: any) {
      console.log('[billing] plans error:', e?.response?.data ?? e?.message ?? e);
      return rejectWithValue(e.response?.data?.message ?? 'Failed to load plans');
    }
  },
);

// Read the user's current subscription. Pass refresh=true right after returning
// from Stripe checkout/portal to force a live re-sync.
export const fetchSubscriptionStatus = createAsyncThunk<SubscriptionStatus, boolean | undefined>(
  'billing/status',
  async (refresh, { rejectWithValue }) => {
    try {
      console.log('fetchSubscriptionStatus', refresh);
      const { data } = await billingApi.getStatus(refresh ?? false);
      console.log('fetchSubscriptionStatus raw', data);
      console.log('fetchSubscriptionStatus result', data.data);
      return data.data as SubscriptionStatus;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to load subscription');
    }
  },
);

// Polls /billing/status until the subscription reads active. Entitlement is
// written by the Stripe webhook, so it can land seconds after the browser
// returns — a single check right after checkout is unreliable. Backs off
// 1s→2s→4s→8s (capped), so the default 8 attempts span roughly 40s.
export const confirmSubscriptionActive = createAsyncThunk<boolean, { attempts?: number } | undefined>(
  'billing/confirmActive',
  async (arg, { dispatch }) => {
    const attempts = arg?.attempts ?? 8;
    for (let i = 0; i < attempts; i++) {
      const st = await dispatch(fetchSubscriptionStatus(true));
      if ((st.payload as any)?.is_active) return true;
      if (i < attempts - 1) {
        await new Promise(r => setTimeout(r, Math.min(1000 * 2 ** i, 8000)));
      }
    }
    return false;
  },
);

// Create a Stripe checkout session for a new subscription; returns the hosted
// URL for the caller to open (via openBillingUrl). Entitlement is granted by the
// Stripe webhook, so callers re-check status after the browser returns.
// Pass `coupon` (a code already confirmed via validateCoupon) to apply it.
export const startCheckout = createAsyncThunk<string, { plan: string; coupon?: string }>(
  'billing/checkout',
  async ({ plan, coupon }, { rejectWithValue }) => {
    try {
      const { data } = await billingApi.subscribe(plan, coupon);
      const url = data.data?.checkout_url;
      if (!url) return rejectWithValue('No checkout URL returned');
      return url;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Could not start checkout');
    }
  },
);

// Looks up a coupon code before checkout so the UI can confirm it's real (and
// show its discount) instead of only finding out after redirecting to Stripe.
export const validateCoupon = createAsyncThunk<CouponInfo, string>(
  'billing/validateCoupon',
  async (code, { rejectWithValue }) => {
    try {
      console.log('validateCoupon', code);
      const { data } = await billingApi.validateCoupon(code);
      console.log('validateCoupon raw', data);
      if (!data.data) return rejectWithValue(data.message || 'Invalid coupon code');
      return data.data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Invalid coupon code');
    }
  },
);

// Hands a completed App Store / Play Store transaction to the backend, which
// validates the receipt with Apple/Google and writes the entitlement. The store
// client is never the source of truth, so the status the server returns is
// written straight into state — and the caller must not call finishTransaction()
// until this resolves, or a rejected receipt would be acknowledged anyway.
export const verifyIapPurchase = createAsyncThunk<SubscriptionStatus, IapVerifyPayload>(
  'billing/verifyIap',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await billingApi.verifyIapPurchase(payload);
      if (!data.data) return rejectWithValue(data.message || 'Could not verify your purchase');
      return data.data;
    } catch (e: any) {
      console.log('[billing] iap verify error:', e?.response?.data ?? e?.message ?? e);
      return rejectWithValue(e.response?.data?.message ?? 'Could not verify your purchase');
    }
  },
);

// Create a Stripe billing portal session (change plan, update card, cancel);
// returns the hosted URL for the caller to open.
export const openBillingPortal = createAsyncThunk<string, void>(
  'billing/portal',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await billingApi.portal();
      const url = data.data?.portal_url;
      if (!url) return rejectWithValue('No portal URL returned');
      return url;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Could not open billing portal');
    }
  },
);

// Cancel at period end (user keeps access until current_period_end).
export const cancelSubscription = createAsyncThunk<{ current_period_end: string | null }, void>(
  'billing/cancel',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await billingApi.cancel();
      return { current_period_end: data.data?.current_period_end ?? null };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Could not cancel subscription');
    }
  },
);

const billingSlice = createSlice({
  name: 'billing',
  initialState,
  reducers: {
    // Dev-only escape hatch for the paywall (see PaywallScreen's "Skip for now"
    // button): fakes an active subscription client-side, with no server call,
    // so RootNavigator's `!billingStatus?.is_active` gate lets you into the app
    // without paying. Takes a real plan from the fetched /billing/plans
    // catalogue (not a hardcoded key) so the faked status stays accurate as
    // plans change. Marks `isDebugStatus` so UI can flag it as simulated —
    // any real fetchSubscriptionStatus() call below clears the flag and
    // overwrites this with the server's actual answer. Never dispatched
    // outside __DEV__.
    debugForceActiveSubscription: (state, action: PayloadAction<BillingPlan>) => {
      const plan = action.payload;
      state.status = {
        plan: plan.key as SubscriptionStatus['plan'],
        tier: plan.tier,
        status: 'active',
        is_active: true,
        cancel_at_period_end: false,
        current_period_end: null,
        trial_end: plan.trial_days > 0
          ? new Date(Date.now() + plan.trial_days * 24 * 60 * 60 * 1000).toISOString()
          : null,
      };
      state.isDebugStatus = true;
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchSubscriptionStatus.pending,   (s) => { s.isLoading = true;  s.error = null; })
     .addCase(fetchSubscriptionStatus.fulfilled, (s, a) => { s.isLoading = false; s.status = a.payload; s.isDebugStatus = false; })
     .addCase(fetchSubscriptionStatus.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(fetchPlans.pending,   (s) => { s.plansLoading = true;  s.error = null; })
     .addCase(fetchPlans.fulfilled, (s, a) => { s.plansLoading = false; s.plans = a.payload; })
     .addCase(fetchPlans.rejected,  (s, a) => { s.plansLoading = false; s.error = a.payload as string; })

     .addCase(startCheckout.pending,   (s) => { s.checkoutLoading = true;  s.error = null; })
     .addCase(startCheckout.fulfilled, (s) => { s.checkoutLoading = false; })
     .addCase(startCheckout.rejected,  (s, a) => { s.checkoutLoading = false; s.error = a.payload as string; })

     .addCase(verifyIapPurchase.pending,   (s) => { s.checkoutLoading = true;  s.error = null; })
     .addCase(verifyIapPurchase.fulfilled, (s, a) => {
       s.checkoutLoading = false;
       s.status = a.payload;      // server-validated — authoritative, no re-fetch needed
       s.isDebugStatus = false;
     })
     .addCase(verifyIapPurchase.rejected,  (s, a) => { s.checkoutLoading = false; s.error = a.payload as string; })

     .addCase(validateCoupon.pending,   (s) => { s.couponLoading = true;  s.error = null; })
     .addCase(validateCoupon.fulfilled, (s) => { s.couponLoading = false; })
     .addCase(validateCoupon.rejected,  (s, a) => { s.couponLoading = false; s.error = a.payload as string; })

     .addCase(openBillingPortal.pending,   (s) => { s.checkoutLoading = true;  s.error = null; })
     .addCase(openBillingPortal.fulfilled, (s) => { s.checkoutLoading = false; })
     .addCase(openBillingPortal.rejected,  (s, a) => { s.checkoutLoading = false; s.error = a.payload as string; })

     .addCase(cancelSubscription.fulfilled, (s) => {
       if (s.status) s.status.cancel_at_period_end = true;
     });
  },
});

export const { debugForceActiveSubscription } = billingSlice.actions;
export default billingSlice.reducer;

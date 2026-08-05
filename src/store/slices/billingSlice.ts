import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { billingApi } from '../../api/account';
import type { SubscriptionStatus, PaymentSheetParams, CouponInfo } from '../../types/api';

interface BillingState {
  status: SubscriptionStatus | null;
  isLoading: boolean;       // status fetch in flight
  checkoutLoading: boolean; // subscribe / portal launch in flight
  couponLoading: boolean;   // coupon validation in flight
  error: string | null;
}

const initialState: BillingState = {
  status: null,
  isLoading: false,
  checkoutLoading: false,
  couponLoading: false,
  error: null,
};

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
export const startCheckout = createAsyncThunk<string, { plan: 'elite' | 'elite_plus'; coupon?: string }>(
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
      const { data } = await billingApi.validateCoupon(code);
      if (!data.data) return rejectWithValue(data.message || 'Invalid coupon code');
      return data.data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Invalid coupon code');
    }
  },
);

// Create the subscription + PaymentIntent/SetupIntent for Stripe's native PaymentSheet
// (card, Apple Pay, Google Pay) — no browser redirect. Caller passes the result to
// payWithWallet() (src/lib/nativePayment.ts) to actually present the sheet.
export const startPaymentSheet = createAsyncThunk<PaymentSheetParams, { plan: 'elite' | 'elite_plus' }>(
  'billing/paymentSheet',
  async ({ plan }, { rejectWithValue }) => {
    try {
      const { data } = await billingApi.paymentSheet(plan);
      if (!data.data) return rejectWithValue('No payment sheet params returned');
      return data.data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Could not start payment');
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
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchSubscriptionStatus.pending,   (s) => { s.isLoading = true;  s.error = null; })
     .addCase(fetchSubscriptionStatus.fulfilled, (s, a) => { s.isLoading = false; s.status = a.payload; })
     .addCase(fetchSubscriptionStatus.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(startCheckout.pending,   (s) => { s.checkoutLoading = true;  s.error = null; })
     .addCase(startCheckout.fulfilled, (s) => { s.checkoutLoading = false; })
     .addCase(startCheckout.rejected,  (s, a) => { s.checkoutLoading = false; s.error = a.payload as string; })

     .addCase(startPaymentSheet.pending,   (s) => { s.checkoutLoading = true;  s.error = null; })
     .addCase(startPaymentSheet.fulfilled, (s) => { s.checkoutLoading = false; })
     .addCase(startPaymentSheet.rejected,  (s, a) => { s.checkoutLoading = false; s.error = a.payload as string; })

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

export default billingSlice.reducer;

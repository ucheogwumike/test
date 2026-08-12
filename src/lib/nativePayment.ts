import {
  confirmPlatformPayPayment,
  confirmPlatformPaySetupIntent,
  PlatformPay,
} from '@stripe/stripe-react-native';
import type { PaymentSheetParams, BillingPlan } from '../types/api';

export type NativePaymentOutcome = 'success' | 'cancelled' | 'failed';

const MERCHANT_COUNTRY_CODE = 'US';

/**
 * Presents the Apple Pay / Google Pay sheet directly (no card-entry fallback) — this
 * button is wallet-only. `params` comes from POST /billing/payment-sheet; `plan` is
 * the matching catalogue entry, used only to label the amount shown in the sheet
 * (the actual charge is always driven server-side by the PaymentIntent/SetupIntent).
 * Entitlement is still only ever granted by the Stripe webhook, so the caller must
 * confirm via confirmSubscriptionActive() afterwards, same as the hosted Checkout flow.
 */
export async function payWithWallet(
  params: PaymentSheetParams,
  plan: BillingPlan,
): Promise<{ outcome: NativePaymentOutcome; message?: string }> {
  const currencyCode = plan.price.currency.toUpperCase();
  const isSetup = params.mode === 'setup';

  const confirmParams: PlatformPay.ConfirmParams = {
    applePay: {
      merchantCountryCode: MERCHANT_COUNTRY_CODE,
      currencyCode,
      cartItems: [{
        paymentType: PlatformPay.PaymentType.Immediate,
        label: plan.name,
        amount: isSetup ? '0.00' : plan.price.amount.toFixed(2),
      }],
    },
    googlePay: {
      testEnv: __DEV__,
      merchantCountryCode: MERCHANT_COUNTRY_CODE,
      currencyCode,
      label: plan.name,
      amount: isSetup ? 0 : plan.price.cents,
    },
  };

  const { error } = isSetup
    ? await confirmPlatformPaySetupIntent(params.client_secret, confirmParams)
    : await confirmPlatformPayPayment(params.client_secret, confirmParams);

  if (error) {
    if (error.code === 'Canceled') return { outcome: 'cancelled' };
    console.log('[NativePayment] confirmPlatformPay error', error);
    return { outcome: 'failed', message: error.message };
  }
  return { outcome: 'success' };
}

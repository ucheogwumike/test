import { initPaymentSheet, presentPaymentSheet } from '@stripe/stripe-react-native';
import type { PaymentSheetParams } from '../types/api';

export type NativePaymentOutcome = 'success' | 'cancelled' | 'failed';

/**
 * Presents Stripe's native PaymentSheet (card entry, Apple Pay, Google Pay) in-app —
 * no browser redirect. `params` comes from POST /billing/payment-sheet. Entitlement is
 * still only ever granted by the Stripe webhook, so the caller must confirm via
 * confirmSubscriptionActive() afterwards, same as the hosted Checkout flow.
 */
export async function payWithWallet(
  params: PaymentSheetParams,
): Promise<{ outcome: NativePaymentOutcome; message?: string }> {
  const { error: initError } = await initPaymentSheet({
    merchantDisplayName: 'Reviel',
    customerId: params.customer_id,
    customerEphemeralKeySecret: params.ephemeral_key,
    ...(params.mode === 'setup'
      ? { setupIntentClientSecret: params.client_secret }
      : { paymentIntentClientSecret: params.client_secret }),
    applePay: { merchantCountryCode: 'US' },
    googlePay: { merchantCountryCode: 'US', currencyCode: 'USD', testEnv: __DEV__ },
    allowsDelayedPaymentMethods: false,
    
    returnURL: 'reviel://stripe-redirect',
  });
  if (initError) {
    console.log('[NativePayment] initPaymentSheet error', initError);
    return { outcome: 'failed', message: initError.message };
  }

  const { error: presentError } = await presentPaymentSheet();
  if (presentError) {
    if (presentError.code === 'Canceled') return { outcome: 'cancelled' };
    console.log('[NativePayment] presentPaymentSheet error', presentError);
    return { outcome: 'failed', message: presentError.message };
  }
  return { outcome: 'success' };
}

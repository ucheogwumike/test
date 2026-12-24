import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { OAUTH_BRIDGE_URL } from '../constants';

// The backend redirects Stripe checkout / portal back through the same HTTPS
// deep-link bridge the Google OAuth flow uses. This must be the app-linked host
// (see app.config.js intentFilters) so the in-app browser auto-closes on return.
// Derived from API_BASE_URL so it always matches whichever backend is active.
const BRIDGE = OAUTH_BRIDGE_URL;

export type BillingOutcome = 'success' | 'cancelled' | 'dismissed';

function classify(callbackUrl: string): BillingOutcome {
  let to = '';
  try { to = new URL(callbackUrl).searchParams.get('to') ?? ''; } catch { /* ignore */ }
  // Only an explicit payment/cancel* route counts as a cancellation. Anything
  // else (success, the portal return_url, or an unparseable/absent `to`) is
  // treated as "may have paid" and confirmed against the server by the caller.
  const outcome: BillingOutcome = /^payment\/cancel/.test(to) ? 'cancelled' : 'success';
  console.log(`[Billing] callback url=${callbackUrl} to=${to} -> ${outcome}`);
  return outcome;
}

/**
 * Opens a Stripe-hosted URL in an in-app auth session and resolves once the user
 * returns via the /auth/bridge redirect (mirrors the Google sign-in flow in
 * SignInScreen). Returns 'dismissed' if the user closes the browser without
 * completing. Entitlement is still confirmed via /billing/status afterwards.
 */
export async function openBillingUrl(url: string): Promise<BillingOutcome> {
  let resolveLinking: ((u: string | undefined) => void) | undefined;
  const linkingPromise = new Promise<string | undefined>((resolve) => {
    resolveLinking = resolve;
  });
  const sub = Linking.addEventListener('url', ({ url: u }) => {
    if (u.startsWith(BRIDGE)) resolveLinking?.(u);
  });

  try {
    const result = await WebBrowser.openAuthSessionAsync(url, BRIDGE);
    // iOS ASWebAuthenticationSession returns the redirect URL directly on match.
    if (result.type === 'success' && result.url) return classify(result.url);

    // Android app-link path: the tab is dismissed by the OS opening the bridge
    // URL, and the Linking listener receives it — wait briefly for that.
    const callback = await Promise.race([
      linkingPromise,
      new Promise<undefined>((r) => setTimeout(() => r(undefined), 2000)),
    ]);
    if (callback) return classify(callback);
    console.log(`[Billing] no bridge callback captured (browser result=${result.type}) -> dismissed`);
    return 'dismissed';
  } finally {
    sub.remove();
  }
}

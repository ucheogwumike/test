import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

// The backend redirects Stripe checkout / portal back through the same HTTPS
// deep-link bridge the Google OAuth flow uses. This must be the app-linked host
// (see app.config.js intentFilters) so the in-app browser auto-closes on return.
// NOTE: requires the backend BASE_URL to be https://server.reviel.app.
const BRIDGE = 'https://server.reviel.app/auth/bridge';

export type BillingOutcome = 'success' | 'cancelled' | 'dismissed';

function classify(callbackUrl: string): BillingOutcome {
  let to = '';
  try { to = new URL(callbackUrl).searchParams.get('to') ?? ''; } catch { /* ignore */ }
  if (to.includes('cancel')) return 'cancelled';
  return 'success'; // payment/success, or the portal return_url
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
    return callback ? classify(callback) : 'dismissed';
  } finally {
    sub.remove();
  }
}

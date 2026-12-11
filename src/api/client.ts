import axios from 'axios';
import { API_BASE_URL, API_KEY } from '../constants';
import { isTokenExpired } from '../utils/jwt';
import { reportApiFailure } from '../lib/sentry';

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** Set on requests whose 401 must NOT trigger the global sign-out handler —
     * e.g. best-effort cleanup calls made outside (or at the tail end of) a
     * real user session, where signing out would just be a side effect that
     * stomps unrelated UI state (see authSlice.ts's finishPendingDeletion). */
    skipAuthHandler?: boolean;
    /** Set on requests made from the headless presence check-in (see
     * services/presence.ts). Android routinely cuts a backgrounded app's
     * network access between the OS waking the task and the request landing,
     * so a "no response" there is expected traffic, not an incident — see
     * reportApiFailure in lib/sentry.ts, which reads this to skip reporting. */
    isBackgroundTask?: boolean;
  }
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 65000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'x-api-key': API_KEY,
  },
});

// Set once from store setup (see src/store/index.ts) — kept out of this module
// to avoid a client.ts <-> store <-> authSlice <-> api/*.ts import cycle.
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

apiClient.interceptors.request.use(
  (config) => {
    // Caught locally rather than waiting on the server's 401: cheaper (no
    // round trip for a request we already know will fail) and works even
    // when the reason is expiry rather than revocation. skipAuthHandler
    // requests (best-effort/background calls — see the type above) opt out,
    // same as they do for the 401 case, so a headless check-in never dispatches
    // a sign-out with no UI around to explain it.
    const authHeader = config.headers?.Authorization as string | undefined;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (token && !config.skipAuthHandler && isTokenExpired(token)) {
      onUnauthorized?.();
      return Promise.reject(new axios.Cancel('Session expired'));
    }
    return config;
  },
  (error) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    reportApiFailure(error);
    return Promise.reject(error);
  },
);

export default apiClient;

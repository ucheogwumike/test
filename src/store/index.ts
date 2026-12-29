import { configureStore, combineReducers } from '@reduxjs/toolkit';
import type { AnyAction } from '@reduxjs/toolkit';
import authReducer, { logout } from './slices/authSlice';
import appReducer          from './slices/appSlice';
import integrationsReducer from './slices/integrationsSlice';
import intelligenceReducer from './slices/intelligenceSlice';
import chatHistoryReducer  from './slices/chatHistorySlice';
import notificationsReducer from './slices/notificationsSlice';
import billingReducer      from './slices/billingSlice';
import checkinReducer      from './slices/checkinSlice';
import referralReducer     from './slices/referralSlice';
import campaignReducer     from './slices/campaignSlice';
import musicV2Reducer      from './slices/musicV2Slice';
import planReducer         from './slices/planSlice';
import voiceReducer        from './slices/voiceSlice';
import { setUnauthorizedHandler } from '../api/client';
import { Sentry } from '../lib/sentry';

const combinedReducer = combineReducers({
  auth:          authReducer,
  app:           appReducer,
  integrations:  integrationsReducer,
  intelligence:  intelligenceReducer,
  chatHistory:   chatHistoryReducer,
  notifications: notificationsReducer,
  billing:       billingReducer,
  checkin:       checkinReducer,
  referral:      referralReducer,
  campaign:      campaignReducer,
  musicV2:       musicV2Reducer,
  plan:          planReducer,
  voice:         voiceReducer,
});

// End-of-session actions: pass undefined so every slice resets to its own
// initialState. Account deletion has to be in here alongside sign-out — it
// clears auth on its own, but without a full reset the next user to sign in on
// this device would inherit the deleted account's cached integrations, chat
// history, notifications and billing state.
//
// `app` is deliberately carried over rather than reset: it holds device-level
// UI prefs (background theme, light/dark mode) that aren't scoped to the
// account, aren't re-hydrated on logout (AppBackground only dispatches
// hydrateBackgroundTheme from a mount-once effect — see AppBackground.tsx),
// and so would otherwise get stuck showing the default theme after sign-out.
const SESSION_END_ACTIONS = new Set(['auth/logout/fulfilled', 'auth/accountDeleted']);

function rootReducer(state: ReturnType<typeof combinedReducer> | undefined, action: AnyAction) {
  if (SESSION_END_ACTIONS.has(action.type)) {
    const resetState = combinedReducer(undefined, action);
    return state ? { ...resetState, app: state.app } : resetState;
  }
  return combinedReducer(state, action);
}

export const store = configureStore({
  reducer: rootReducer,
});

// Any API call that comes back 401 (expired/invalid token) signs the user out,
// instead of leaving them on whatever screen with a raw/generic error.
setUnauthorizedHandler(() => {
  // From the user's side this is a surprise logout (Priority: auth) — they
  // didn't tap "sign out", a stored/expired token was caught locally and the
  // session was torn down. Worth tracking as its own event, since it has no
  // other visibility (logout() itself is a normal, silent, best-effort flow).
  Sentry.captureMessage('User signed out unexpectedly (expired/invalid token)', {
    level: 'warning',
    tags: { feature: 'auth', event: 'surprise_logout' },
  });
  store.dispatch(logout() as any);
});

export type RootState   = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Same gate RootNavigator uses to pick AppNavigator over Auth/Setup/Subscribe —
// shared here so AppBackground (mounted once, outside the navigator, in
// App.tsx) knows whether to show the person's real personalized background
// or hold on a fixed solid color through onboarding/paywall. See AppBackground.tsx.
export function selectIsInApp(state: RootState): boolean {
  return !!state.auth.token && state.auth.setupComplete === true && !!state.billing.status?.is_active;
}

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
import { setUnauthorizedHandler } from '../api/client';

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
});

// End-of-session actions: pass undefined so every slice resets to its own
// initialState. Account deletion has to be in here alongside sign-out — it
// clears auth on its own, but without a full reset the next user to sign in on
// this device would inherit the deleted account's cached integrations, chat
// history, notifications and billing state.
const SESSION_END_ACTIONS = new Set(['auth/logout/fulfilled', 'auth/accountDeleted']);

function rootReducer(state: ReturnType<typeof combinedReducer> | undefined, action: AnyAction) {
  if (SESSION_END_ACTIONS.has(action.type)) {
    return combinedReducer(undefined, action);
  }
  return combinedReducer(state, action);
}

export const store = configureStore({
  reducer: rootReducer,
});

// Any API call that comes back 401 (expired/invalid token) signs the user out,
// instead of leaving them on whatever screen with a raw/generic error.
setUnauthorizedHandler(() => { store.dispatch(logout() as any); });

export type RootState   = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

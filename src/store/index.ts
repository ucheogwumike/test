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
});

// On logout, pass undefined so every slice resets to its own initialState
function rootReducer(state: ReturnType<typeof combinedReducer> | undefined, action: AnyAction) {
  if (action.type === 'auth/logout/fulfilled') {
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

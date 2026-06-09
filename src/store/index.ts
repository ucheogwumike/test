import { configureStore } from '@reduxjs/toolkit';
import authReducer         from './slices/authSlice';
import appReducer          from './slices/appSlice';
import integrationsReducer from './slices/integrationsSlice';
import intelligenceReducer from './slices/intelligenceSlice';

export const store = configureStore({
  reducer: {
    auth:         authReducer,
    app:          appReducer,
    integrations: integrationsReducer,
    intelligence: intelligenceReducer,
  },
});

export type RootState   = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

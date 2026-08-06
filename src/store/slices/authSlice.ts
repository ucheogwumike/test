import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { authApi, LoginPayload, RegisterPayload } from '../../api/auth';
import { accountApi, UpdateProfilePayload } from '../../api/account';
import type { User, LoginData, ReachOutContact, ConnectedIntegrationsMeta, NotificationPrefsMeta } from '../../types/api';
import { secureStore } from '../../utils/secureStore';
import apiClient from '../../api/client';

interface AuthState {
  user: User | null;
  token: string | null;
  sessionId: string | null;
  verificationToken: string | null;
  devCode: string | null;
  pendingEmail: string | null;
  pendingAuth: LoginData | null;
  setupComplete: boolean | null;
  isHydrating: boolean;
  isLoading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  token: null,
  sessionId: null,
  verificationToken: null,
  devCode: null,
  pendingEmail: null,
  pendingAuth: null,
  setupComplete: null,
  isHydrating: true,
  isLoading: false,
  error: null,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const setAuthHeader = (token: string) => {
  apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
};

const clearAuthHeader = () => {
  delete apiClient.defaults.headers.common['Authorization'];
};

const hasRegistrationStat = (profileUser: any): boolean =>
  !!profileUser?.meta_data?.user_registration_stat;

// ─── Thunks ───────────────────────────────────────────────────────────────────

// Fast — only reads SecureStore, no network call
export const hydrateAuth = createAsyncThunk(
  'auth/hydrateAuth',
  async (): Promise<{ token: string; user: User } | null> => {
    const [token, user] = await Promise.all([
      secureStore.getToken(),
      secureStore.getUser(),
    ]);
    if (token && user) {
      setAuthHeader(token);
      return { token, user };
    }
    return null;
  },
);

// Slow — fetches profile to check setup status; dispatched after hydration
export const checkSetup = createAsyncThunk(
  'auth/checkSetup',
  async (): Promise<boolean> => {
    try {
      const { data } = await accountApi.getProfile();
      return hasRegistrationStat(data.data?.user);
    } catch {
      return true; // assume complete on network failure — don't block the user
    }
  },
);

export const login = createAsyncThunk<LoginData & { setupComplete: boolean }, LoginPayload>(
  'auth/login',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.login(payload);
      const result = data.data!;
      console.log(data);
      // Account was soft-deleted (see deleteAccount below) — refuse the
      // session locally rather than persisting a token for it.
      if (result.user?.meta_data?.deleted) {
        return rejectWithValue('This account has been deleted. Contact presence@reviel.app if this is a mistake.');
      }
      setAuthHeader(result.token);
      await Promise.all([
        secureStore.saveToken(result.token),
        secureStore.saveUser(result.user),
        secureStore.saveSession(result.session_id),
      ]);
      let setupComplete = true;
      try {
        const { data: profileData } = await accountApi.getProfile();
        const profile = profileData.data?.user;
        console.log('[Auth] User profile on login:', JSON.stringify(profile, null, 2));
        setupComplete = hasRegistrationStat(profile);
      } catch {}
      return { ...result, setupComplete };
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message ?? 'Login failed',
      );
    }
  },
);

export const register = createAsyncThunk<
  { email: string; verificationToken: string; devCode: string },
  RegisterPayload
>(
  'auth/register',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.register(payload);
      const verification = data.data!.verification;
      const verificationToken =
        (data.data as any)?.token ?? verification.dev_email_token;
      return {
        email: payload.email,
        verificationToken,
        devCode: verification.dev_email_token,
      };
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message ?? 'Registration failed',
      );
    }
  },
);

export const verifyCode = createAsyncThunk<
  { user: User; loginData?: LoginData },
  { code: string; verificationToken: string }
>(
  'auth/verifyCode',
  async ({ code, verificationToken }, { rejectWithValue }) => {
    try {
      const { data } = await authApi.verifyCode(code, verificationToken);
      console.log('[verifyCode] raw response:', JSON.stringify(data, null, 2));
      const { user, token } = data.data!;
      if (user?.meta_data?.deleted) {
        return rejectWithValue('This account has been deleted. Contact presence@reviel.app if this is a mistake.');
      }
      const authToken = token ?? verificationToken;
      console.log('[verifyCode] user_id:', user?.user_id, '| token from server:', !!token, '| using fallback login token:', !token);
      const loginData: LoginData = { token: authToken, session_id: '', expires_in: 0, user };
      setAuthHeader(authToken);
      await Promise.all([
        secureStore.saveToken(authToken),
        secureStore.saveUser(user),
      ]);
      return { user, loginData };
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message ?? 'Invalid verification code',
      );
    }
  },
);

export const updateProfile = createAsyncThunk<User, UpdateProfilePayload>(
  'auth/updateProfile',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await accountApi.updateProfile(payload);
      const user = data.data!.user;
      await secureStore.saveUser(user);
      return user;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to update profile');
    }
  },
);

export const completeResource = createAsyncThunk<string, string>(
  'auth/completeResource',
  async (resourceId, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const existing = (user?.meta_data?.completed_resources ?? []) as string[];
      if (existing.includes(resourceId)) return resourceId;
      const newMeta = { ...(user?.meta_data ?? {}), completed_resources: [...existing, resourceId] };
      await accountApi.setup({ meta_data: newMeta });
      console.log('[Auth] meta_data after resource completion:', JSON.stringify(newMeta, null, 2));
      return resourceId;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save completion');
    }
  },
);

// Saves (or clears, with null) the user's go-to Reach Out person. Stored on
// meta_data alongside completed_resources so it survives reinstalls.
export const saveReachOutContact = createAsyncThunk<ReachOutContact | null, ReachOutContact | null>(
  'auth/saveReachOutContact',
  async (contact, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const meta = { ...(user?.meta_data ?? {}) };
      if (contact) meta.reach_out_contact = contact;
      else delete meta.reach_out_contact;
      await accountApi.setup({ meta_data: meta });
      return contact;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save contact');
    }
  },
);

// Merges a partial connected-integrations patch into meta_data and pushes it
// to the backend, same merge pattern as completeResource/saveReachOutContact.
// Called from every integration connect/disconnect (health, calendar, spotify,
// itunes) and from the screen-time master toggle, so meta_data always reflects
// what's actually connected — not just what onboarding originally set.
export const syncIntegrationMeta = createAsyncThunk<ConnectedIntegrationsMeta, ConnectedIntegrationsMeta>(
  'auth/syncIntegrationMeta',
  async (patch, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const existing = (user?.meta_data?.connected_integrations ?? {}) as ConnectedIntegrationsMeta;
      const connected_integrations = { ...existing, ...patch };
      const meta = { ...(user?.meta_data ?? {}), connected_integrations };
      await accountApi.setup({ meta_data: meta });
      return patch;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to sync integration status');
    }
  },
);

// Merges a partial notification-prefs patch (Weekly Report / Breathing
// Reminders toggles) into meta_data, same merge pattern as syncIntegrationMeta.
// These have no dedicated backend endpoint of their own — meta_data is the
// only place they're persisted.
export const syncNotificationPrefsMeta = createAsyncThunk<NotificationPrefsMeta, NotificationPrefsMeta>(
  'auth/syncNotificationPrefsMeta',
  async (patch, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const existing = (user?.meta_data?.notification_prefs ?? {}) as NotificationPrefsMeta;
      const notification_prefs = { ...existing, ...patch };
      const meta = { ...(user?.meta_data ?? {}), notification_prefs };
      await accountApi.setup({ meta_data: meta });
      return patch;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save notification setting');
    }
  },
);

export const loginWithGoogle = createAsyncThunk<
  LoginData & { setupComplete: boolean },
  { token: string; sessionId?: string }
>(
  'auth/loginWithGoogle',
  async ({ token, sessionId }, { rejectWithValue, getState }) => {
    const existingToken = (getState() as { auth: AuthState }).auth.token;
    try {
      setAuthHeader(token);
      const { data } = await accountApi.getProfile();
      const user = data.data!.user;
      if (user?.meta_data?.deleted) {
        if (existingToken) setAuthHeader(existingToken);
        else clearAuthHeader();
        return rejectWithValue('This account has been deleted. Contact presence@reviel.app if this is a mistake.');
      }
      const setupComplete = hasRegistrationStat(data.data?.user);
      console.log('[Auth] User profile on Google login:', JSON.stringify(data.data?.user, null, 2));
      await Promise.all([
        secureStore.saveToken(token),
        secureStore.saveUser(user),
        ...(sessionId ? [secureStore.saveSession(sessionId)] : []),
      ]);
      return { token, session_id: sessionId ?? '', expires_in: 0, user, setupComplete };
    } catch (error: any) {
      // Restore the previous token header if one existed so we don't silently break
      // an already-authenticated session (e.g. duplicate Linking event on Android)
      if (existingToken) setAuthHeader(existingToken);
      else clearAuthHeader();
      return rejectWithValue(error.response?.data?.message ?? 'Google sign-in failed');
    }
  },
);

export const logout = createAsyncThunk(
  'auth/logout',
  async (_, { getState }) => {
    const token = (getState() as { auth: AuthState }).auth.token;
    // Clear the local session first and unconditionally so sign-out is instant and
    // always completes — a slow/failed server call or a SecureStore error must never
    // block it (that would leave the thunk rejected and the user still "logged in").
    clearAuthHeader();
    await secureStore.clearAuth().catch(() => {});
    // Best-effort server-side logout; don't await/block the UI on it.
    if (token) authApi.logout(token).catch(() => {});
  },
);

// Soft-delete: flags the account via meta_data (same merge pattern as
// completeResource/saveReachOutContact above) rather than a hard delete
// endpoint, then signs the device out locally. login/verifyCode/loginWithGoogle
// all check this flag and refuse the session for a deleted account — but that
// check is client-side only; nothing here revokes the token server-side.
export const deleteAccount = createAsyncThunk(
  'auth/deleteAccount',
  async (_, { getState, rejectWithValue }) => {
    try {
      const { user, token } = (getState() as { auth: AuthState }).auth;
      const meta = { ...(user?.meta_data ?? {}), deleted: true };
      await accountApi.setup({ meta_data: meta });
      clearAuthHeader();
      await secureStore.clearAuth().catch(() => {});
      if (token) authApi.logout(token).catch(() => {});
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to delete account');
    }
  },
);

// ─── Slice ────────────────────────────────────────────────────────────────────

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => { state.error = null; },

    setVerificationToken: (state, action: PayloadAction<string>) => {
      state.verificationToken = action.payload;
    },

    // Moves pendingAuth → active session (new signup flow)
    confirmAuth: (state) => {
      if (state.pendingAuth) {
        state.token     = state.pendingAuth.token;
        state.sessionId = state.pendingAuth.session_id;
        state.user      = state.pendingAuth.user;
        state.pendingAuth  = null;
        state.pendingEmail = null;
      }
    },

    // Called from OnboardingChatScreen after setup API call succeeds
    markSetupComplete: (state) => {
      state.setupComplete = true;
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Hydrate (SecureStore only — instant) ────────────────────────────────
      .addCase(hydrateAuth.fulfilled, (state, action) => {
        state.isHydrating = false;
        if (action.payload) {
          state.token = action.payload.token;
          state.user  = action.payload.user;
          // setupComplete stays null until checkSetup resolves
        }
      })
      .addCase(hydrateAuth.rejected, (state) => { state.isHydrating = false; })

      // ── Check setup (profile fetch — runs after hydration) ───────────────────
      .addCase(checkSetup.fulfilled, (state, action) => {
        state.setupComplete = action.payload;
      })

      // ── Login ───────────────────────────────────────────────────────────────
      .addCase(login.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading    = false;
        state.token        = action.payload.token;
        state.sessionId    = action.payload.session_id;
        state.user         = action.payload.user;
        state.setupComplete = action.payload.setupComplete;
      })
      .addCase(login.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Register ────────────────────────────────────────────────────────────
      .addCase(register.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading         = false;
        state.pendingEmail      = action.payload.email;
        state.verificationToken = action.payload.verificationToken;
        state.devCode           = action.payload.devCode ?? null;
      })
      .addCase(register.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Verify code ─────────────────────────────────────────────────────────
      .addCase(verifyCode.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(verifyCode.fulfilled, (state, action) => {
        state.isLoading         = false;
        state.verificationToken = null;
        state.devCode           = null;
        if (action.payload.loginData) {
          state.pendingAuth   = action.payload.loginData;
          state.setupComplete = false; // new signup — always needs onboarding
        }
      })
      .addCase(verifyCode.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Google OAuth ────────────────────────────────────────────────────────
      .addCase(loginWithGoogle.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(loginWithGoogle.fulfilled, (state, action) => {
        state.isLoading    = false;
        state.token        = action.payload.token;
        state.sessionId    = action.payload.session_id;
        state.user         = action.payload.user;
        state.setupComplete = action.payload.setupComplete;
      })
      .addCase(loginWithGoogle.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Update Profile ──────────────────────────────────────────────────────
      .addCase(updateProfile.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(updateProfile.fulfilled, (state, action) => { state.isLoading = false; state.user = action.payload; })
      .addCase(updateProfile.rejected,  (state, action) => { state.isLoading = false; state.error = action.payload as string; })

      // ── Complete Resource ────────────────────────────────────────────────────
      .addCase(completeResource.fulfilled, (state, action) => {
        if (!state.user) return;
        const existing = state.user.meta_data?.completed_resources ?? [];
        if (!existing.includes(action.payload)) {
          state.user = {
            ...state.user,
            meta_data: { ...(state.user.meta_data ?? {}), completed_resources: [...existing, action.payload] },
          };
        }
      })

      // ── Reach Out contact ────────────────────────────────────────────────────
      .addCase(saveReachOutContact.fulfilled, (state, action) => {
        if (!state.user) return;
        const meta = { ...(state.user.meta_data ?? {}) };
        if (action.payload) meta.reach_out_contact = action.payload;
        else delete meta.reach_out_contact;
        state.user = { ...state.user, meta_data: meta };
      })

      // ── Integration status sync ─────────────────────────────────────────────
      .addCase(syncIntegrationMeta.fulfilled, (state, action) => {
        if (!state.user) return;
        const existing = (state.user.meta_data?.connected_integrations ?? {}) as ConnectedIntegrationsMeta;
        const connected_integrations = { ...existing, ...action.payload };
        state.user = { ...state.user, meta_data: { ...(state.user.meta_data ?? {}), connected_integrations } };
      })

      // ── Notification prefs sync ─────────────────────────────────────────────
      .addCase(syncNotificationPrefsMeta.fulfilled, (state, action) => {
        if (!state.user) return;
        const existing = (state.user.meta_data?.notification_prefs ?? {}) as NotificationPrefsMeta;
        const notification_prefs = { ...existing, ...action.payload };
        state.user = { ...state.user, meta_data: { ...(state.user.meta_data ?? {}), notification_prefs } };
      })

      // ── Logout ──────────────────────────────────────────────────────────────
      .addCase(logout.fulfilled, (state) => {
        state.user              = null;
        state.token             = null;
        state.sessionId         = null;
        state.pendingEmail      = null;
        state.pendingAuth       = null;
        state.verificationToken = null;
        state.devCode           = null;
        state.setupComplete     = null;
        state.isHydrating       = false;
      })

      // ── Delete account ──────────────────────────────────────────────────────
      .addCase(deleteAccount.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(deleteAccount.fulfilled, (state) => {
        state.isLoading          = false;
        state.user               = null;
        state.token              = null;
        state.sessionId          = null;
        state.pendingEmail       = null;
        state.pendingAuth        = null;
        state.verificationToken  = null;
        state.devCode            = null;
        state.setupComplete      = null;
      })
      .addCase(deleteAccount.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError, confirmAuth, markSetupComplete, setVerificationToken } = authSlice.actions;
export default authSlice.reducer;

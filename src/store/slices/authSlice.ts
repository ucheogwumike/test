import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { authApi, LoginPayload, RegisterPayload } from '../../api/auth';
import { accountApi, UpdateProfilePayload } from '../../api/account';
import type { User, LoginData } from '../../types/api';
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

// ─── Thunks ───────────────────────────────────────────────────────────────────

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

export const login = createAsyncThunk<LoginData, LoginPayload>(
  'auth/login',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.login(payload);
      const result = data.data!;
      setAuthHeader(result.token);
      await Promise.all([
        secureStore.saveToken(result.token),
        secureStore.saveUser(result.user),
        secureStore.saveSession(result.session_id),
      ]);
      return result;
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
      // verificationToken: real pre-auth JWT if returned at data level, else dev_email_token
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

// verificationToken is passed explicitly to avoid circular store import
export const verifyCode = createAsyncThunk<
  { user: User; loginData?: LoginData },
  { code: string; verificationToken: string }
>(
  'auth/verifyCode',
  async ({ code, verificationToken }, { rejectWithValue }) => {
    try {
      const { data } = await authApi.verifyCode(code, verificationToken);
      const { user, token } = data.data!;
      if (token) {
        const loginData: LoginData = { token, session_id: '', expires_in: 0, user };
        setAuthHeader(token);
        await Promise.all([
          secureStore.saveToken(token),
          secureStore.saveUser(user),
        ]);
        return { user, loginData };
      }
      return { user };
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

export const loginWithGoogle = createAsyncThunk<LoginData, { token: string; sessionId?: string }>(
  'auth/loginWithGoogle',
  async ({ token, sessionId }, { rejectWithValue }) => {
    try {
      setAuthHeader(token);
      const { data } = await accountApi.getProfile();
      const user = data.data!.user;
      await Promise.all([
        secureStore.saveToken(token),
        secureStore.saveUser(user),
        ...(sessionId ? [secureStore.saveSession(sessionId)] : []),
      ]);
      return { token, session_id: sessionId ?? '', expires_in: 0, user };
    } catch (error: any) {
      clearAuthHeader();
      return rejectWithValue(error.response?.data?.message ?? 'Google sign-in failed');
    }
  },
);

export const logout = createAsyncThunk(
  'auth/logout',
  async (_, { getState }) => {
    const token = (getState() as { auth: AuthState }).auth.token;
    try {
      if (token) await authApi.logout(token);
    } catch {}
    clearAuthHeader();
    await secureStore.clearAuth();
  },
);

// ─── Slice ────────────────────────────────────────────────────────────────────

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => { state.error = null; },

    // Called from YoureIn screen to move pendingAuth → active session
    confirmAuth: (state) => {
      if (state.pendingAuth) {
        state.token     = state.pendingAuth.token;
        state.sessionId = state.pendingAuth.session_id;
        state.user      = state.pendingAuth.user;
        state.pendingAuth  = null;
        state.pendingEmail = null;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Hydrate ─────────────────────────────────────────────────────────────
      .addCase(hydrateAuth.fulfilled, (state, action) => {
        state.isHydrating = false;
        if (action.payload) {
          state.token = action.payload.token;
          state.user  = action.payload.user;
        }
      })
      .addCase(hydrateAuth.rejected, (state) => { state.isHydrating = false; })

      // ── Login ───────────────────────────────────────────────────────────────
      .addCase(login.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false;
        state.token     = action.payload.token;
        state.sessionId = action.payload.session_id;
        state.user      = action.payload.user;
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
          state.pendingAuth = action.payload.loginData;
        }
      })
      .addCase(verifyCode.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Google OAuth ────────────────────────────────────────────────────────
      .addCase(loginWithGoogle.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(loginWithGoogle.fulfilled, (state, action) => {
        state.isLoading = false;
        state.token     = action.payload.token;
        state.sessionId = action.payload.session_id;
        state.user      = action.payload.user;
      })
      .addCase(loginWithGoogle.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Update Profile ──────────────────────────────────────────────────────
      .addCase(updateProfile.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(updateProfile.fulfilled, (state, action) => { state.isLoading = false; state.user = action.payload; })
      .addCase(updateProfile.rejected,  (state, action) => { state.isLoading = false; state.error = action.payload as string; })

      // ── Logout ──────────────────────────────────────────────────────────────
      .addCase(logout.fulfilled, (state) => {
        state.user              = null;
        state.token             = null;
        state.sessionId         = null;
        state.pendingEmail      = null;
        state.pendingAuth       = null;
        state.verificationToken = null;
        state.devCode           = null;
      });
  },
});

export const { clearError, confirmAuth } = authSlice.actions;
export default authSlice.reducer;

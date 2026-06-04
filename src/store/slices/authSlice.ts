import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { authApi, LoginPayload, RegisterPayload, VerifyEmailPayload, GoogleSignInPayload, AuthResponse } from '../../api/auth';
import apiClient from '../../api/client';

interface User {
  id: string;
  name: string;
  email: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  pendingEmail: string | null;     // email awaiting verification
  pendingAuth: AuthResponse | null; // verified auth, held until user taps Continue on YoureIn
  isLoading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  token: null,
  pendingEmail: null,
  pendingAuth: null,
  isLoading: false,
  error: null,
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

export const login = createAsyncThunk<AuthResponse, LoginPayload>(
  'auth/login',
  async (payload: LoginPayload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.login(payload);
      return data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Login failed');
    }
  },
);

export const register = createAsyncThunk<{ message: string; email: string }, RegisterPayload>(
  'auth/register',
  async (payload: RegisterPayload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.register(payload);
      return data; // { email, message }
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Registration failed');
    }
  },
);

export const verifyEmail = createAsyncThunk<AuthResponse, VerifyEmailPayload>(
  'auth/verifyEmail',
  async (payload: VerifyEmailPayload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.verifyEmail(payload);
      return data; // full AuthResponse
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Invalid verification code');
    }
  },
);

export const googleSignIn = createAsyncThunk<AuthResponse, GoogleSignInPayload>(
  'auth/googleSignIn',
  async (payload: GoogleSignInPayload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.googleSignIn(payload);
      return data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Google sign-in failed');
    }
  },
);

export const logout = createAsyncThunk('auth/logout', async () => {
  try { await authApi.logout(); } catch {}
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

const setAuthHeader = (token: string) => {
  apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
};

const clearAuthHeader = () => {
  delete apiClient.defaults.headers.common['Authorization'];
};

// ─── Slice ────────────────────────────────────────────────────────────────────

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => { state.error = null; },

    // Call this from YoureIn screen when user taps Continue
    confirmAuth: (state) => {
      if (state.pendingAuth) {
        state.token = state.pendingAuth.token;
        state.user  = state.pendingAuth.user;
        setAuthHeader(state.pendingAuth.token);
        state.pendingAuth  = null;
        state.pendingEmail = null;
      }
    },

    hydrateToken: (state, action: PayloadAction<{ token: string; user: User }>) => {
      state.token = action.payload.token;
      state.user  = action.payload.user;
      setAuthHeader(action.payload.token);
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Login ──────────────────────────────────────────────────────────────
      .addCase(login.pending,    (state) => { state.isLoading = true;  state.error = null; })
      .addCase(login.fulfilled,  (state, action) => {
        state.isLoading = false;
        state.token = action.payload.token;
        state.user  = action.payload.user;
        setAuthHeader(action.payload.token);
      })
      .addCase(login.rejected,   (state, action) => { state.isLoading = false; state.error = action.payload as string; })

      // ── Register ───────────────────────────────────────────────────────────
      .addCase(register.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading    = false;
        state.pendingEmail = action.payload.email;
      })
      .addCase(register.rejected,  (state, action) => { state.isLoading = false; state.error = action.payload as string; })

      // ── Verify email ───────────────────────────────────────────────────────
      .addCase(verifyEmail.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(verifyEmail.fulfilled, (state, action) => {
        state.isLoading  = false;
        state.pendingAuth = action.payload; // held until YoureIn Continue
      })
      .addCase(verifyEmail.rejected,  (state, action) => { state.isLoading = false; state.error = action.payload as string; })

      // ── Google sign-in ─────────────────────────────────────────────────────
      .addCase(googleSignIn.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(googleSignIn.fulfilled, (state, action) => {
        state.isLoading   = false;
        state.pendingAuth = action.payload;
      })
      .addCase(googleSignIn.rejected,  (state, action) => { state.isLoading = false; state.error = action.payload as string; })

      // ── Logout ─────────────────────────────────────────────────────────────
      .addCase(logout.fulfilled, (state) => {
        state.user         = null;
        state.token        = null;
        state.pendingEmail = null;
        state.pendingAuth  = null;
        clearAuthHeader();
      });
  },
});

export const { clearError, confirmAuth, hydrateToken } = authSlice.actions;
export default authSlice.reducer;

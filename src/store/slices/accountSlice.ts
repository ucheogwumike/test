import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import {
  accountApi,
  SetupPayload,
  UpdateProfilePayload,
  ChangePasswordPayload,
} from '../../api/account';
import type { User } from '../../types/api';

interface AccountState {
  profile: User | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: AccountState = {
  profile: null,
  isLoading: false,
  error: null,
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

export const fetchProfile = createAsyncThunk<User>(
  'account/fetchProfile',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await accountApi.getProfile();
      return data.data!.user;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Failed to load profile');
    }
  },
);

export const setupAccount = createAsyncThunk<void, SetupPayload>(
  'account/setup',
  async (payload, { rejectWithValue }) => {
    try {
      await accountApi.setup(payload);
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Account setup failed');
    }
  },
);

export const updateProfile = createAsyncThunk<User, UpdateProfilePayload>(
  'account/updateProfile',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await accountApi.updateProfile(payload);
      return data.data!.user;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Update failed');
    }
  },
);

export const changePassword = createAsyncThunk<void, ChangePasswordPayload>(
  'account/changePassword',
  async (payload, { rejectWithValue }) => {
    try {
      await accountApi.changePassword(payload);
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message ?? 'Password change failed');
    }
  },
);

// ─── Slice ────────────────────────────────────────────────────────────────────

const accountSlice = createSlice({
  name: 'account',
  initialState,
  reducers: {
    clearAccountError: (state) => { state.error = null; },
  },
  extraReducers: (builder) => {
    const loading  = (state: AccountState) => { state.isLoading = true;  state.error = null; };
    const rejected = (state: AccountState, action: any) => {
      state.isLoading = false;
      state.error = action.payload as string;
    };

    builder
      .addCase(fetchProfile.pending,   loading)
      .addCase(fetchProfile.fulfilled, (state, action) => {
        state.isLoading = false;
        state.profile   = action.payload;
      })
      .addCase(fetchProfile.rejected,  rejected)

      .addCase(setupAccount.pending,   loading)
      .addCase(setupAccount.fulfilled, (state) => { state.isLoading = false; })
      .addCase(setupAccount.rejected,  rejected)

      .addCase(updateProfile.pending,   loading)
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.isLoading = false;
        state.profile   = action.payload;
      })
      .addCase(updateProfile.rejected,  rejected)

      .addCase(changePassword.pending,   loading)
      .addCase(changePassword.fulfilled, (state) => { state.isLoading = false; })
      .addCase(changePassword.rejected,  rejected);
  },
});

export const { clearAccountError } = accountSlice.actions;
export default accountSlice.reducer;

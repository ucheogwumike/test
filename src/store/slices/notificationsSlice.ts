import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { notificationsApi } from '../../api/account';
import type { NotificationCategory, NotificationHistoryItem, NotificationReveal } from '../../types/api';

export interface PendingNotificationDeepLink {
  type: NotificationCategory;
  ref_id: string;
}

interface NotificationsState {
  history: NotificationHistoryItem[];
  historyLoading: boolean;
  historyError: string | null;
  reveal: NotificationReveal | null;
  revealLoading: boolean;
  revealError: string | null;
  pendingDeepLink: PendingNotificationDeepLink | null;
}

const initialState: NotificationsState = {
  history: [],
  historyLoading: false,
  historyError: null,
  reveal: null,
  revealLoading: false,
  revealError: null,
  pendingDeepLink: null,
};

export const fetchNotificationHistory = createAsyncThunk(
  'notifications/fetchHistory',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await notificationsApi.getHistory();
      return data.data!.notifications;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to load notifications');
    }
  },
);

export const fetchNotificationReveal = createAsyncThunk(
  'notifications/fetchReveal',
  async (refId: string, { rejectWithValue }) => {
    try {
      const { data } = await notificationsApi.fetchReveal(refId);
      return data.data!;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to load notification');
    }
  },
);

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    setPendingDeepLink: (state, action: PayloadAction<PendingNotificationDeepLink>) => {
      state.pendingDeepLink = action.payload;
    },
    clearPendingDeepLink: (state) => {
      state.pendingDeepLink = null;
    },
    clearReveal: (state) => {
      state.reveal = null;
      state.revealError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotificationHistory.pending,   (s) => { s.historyLoading = true; s.historyError = null; })
      .addCase(fetchNotificationHistory.fulfilled, (s, a) => { s.historyLoading = false; s.history = a.payload; })
      .addCase(fetchNotificationHistory.rejected,  (s, a) => { s.historyLoading = false; s.historyError = a.payload as string; })

      .addCase(fetchNotificationReveal.pending,   (s) => { s.revealLoading = true; s.revealError = null; })
      .addCase(fetchNotificationReveal.fulfilled, (s, a) => { s.revealLoading = false; s.reveal = a.payload; })
      .addCase(fetchNotificationReveal.rejected,  (s, a) => { s.revealLoading = false; s.revealError = a.payload as string; });
  },
});

export const { setPendingDeepLink, clearPendingDeepLink, clearReveal } = notificationsSlice.actions;
export default notificationsSlice.reducer;

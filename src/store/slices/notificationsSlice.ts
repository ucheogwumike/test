import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { notificationsApi } from '../../api/account';
import type { NotificationCategory, NotificationHistoryItem, NotificationReveal } from '../../types/api';
import type { SettingsScreenName } from '../../screens/app/settings/types';

// A push tap (or cold-start launch) routed from RootNavigator, consumed by
// HomeScreen once it's mounted: crisis -> Connect UI, weekly_recap -> the
// recap screen, chat -> switch to the Presence tab, fetch the reveal by
// ref_id, and seed a chat turn from it (fallbackMessage is the plain-text
// lock_screen_line, used only if that fetch fails).
export type PendingNotificationDeepLink =
  | { kind: 'crisis' }
  | { kind: 'weekly_recap' }
  | { kind: 'chat'; ref_id: string; category: NotificationCategory; fallbackMessage: string }
  // Not a push notification — the campaign feature (see navigation/CampaignNavigator.tsx)
  // reuses this same "arrive at Home and land somewhere specific" mechanism to
  // exit its own stack onto a particular tab, resource or settings screen.
  | { kind: 'tab'; tab: 'Presence' | 'Patterns' }
  | { kind: 'resource'; resource: 'reachout' | 'breathing' | 'voicenotes'; duration?: number; voiceNoteId?: string }
  | { kind: 'settings'; screen: SettingsScreenName }
  // A `type: "campaign"` push — HomeScreen re-fetches campaign state and
  // opens whichever screen its fresh `notification_type` points to.
  | { kind: 'campaign' }
  // A friend's shared-week link (`https://.../w/<token>`) — see
  // navigation/index.tsx's handleDeepLink. Resolve is public, but this only
  // gets consumed once HomeScreen (signed-in) mounts, same as every other
  // kind here.
  | { kind: 'shareInvite'; token: string };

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

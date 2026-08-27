import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { checkinApi, CheckinTimerPayload } from '../../api/account';
import type { CheckinTimer } from '../../types/api';

interface CheckinState {
  timers: CheckinTimer[];
  isLoading: boolean; // list fetch in flight
  saving: boolean;    // add/update/remove in flight
  error: string | null;
}

const initialState: CheckinState = {
  timers: [],
  isLoading: false,
  saving: false,
  error: null,
};

export const fetchCheckinTimers = createAsyncThunk<CheckinTimer[], void>(
  'checkin/list',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await checkinApi.list();
      return data.data?.checkin_timer ?? [];
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to load check-in times');
    }
  },
);

export const addCheckinTimer = createAsyncThunk<CheckinTimer, CheckinTimerPayload>(
  'checkin/add',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await checkinApi.add(payload);
      if (!data.data) return rejectWithValue(data.message || 'Failed to save check-in time');
      return data.data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save check-in time');
    }
  },
);

export const updateCheckinTimer = createAsyncThunk<CheckinTimer, { timer_id: string } & Partial<CheckinTimerPayload>>(
  'checkin/update',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await checkinApi.update(payload);
      if (!data.data) return rejectWithValue(data.message || 'Failed to update check-in time');
      return data.data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to update check-in time');
    }
  },
);

export const removeCheckinTimer = createAsyncThunk<string, string>(
  'checkin/remove',
  async (timerId, { rejectWithValue }) => {
    try {
      await checkinApi.remove(timerId);
      return timerId;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to remove check-in time');
    }
  },
);

const checkinSlice = createSlice({
  name: 'checkin',
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchCheckinTimers.pending,   (s) => { s.isLoading = true;  s.error = null; })
     .addCase(fetchCheckinTimers.fulfilled, (s, a) => { s.isLoading = false; s.timers = a.payload; })
     .addCase(fetchCheckinTimers.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(addCheckinTimer.pending,   (s) => { s.saving = true;  s.error = null; })
     .addCase(addCheckinTimer.fulfilled, (s, a) => { s.saving = false; s.timers.push(a.payload); })
     .addCase(addCheckinTimer.rejected,  (s, a) => { s.saving = false; s.error = a.payload as string; })

     .addCase(updateCheckinTimer.pending,   (s) => { s.saving = true;  s.error = null; })
     .addCase(updateCheckinTimer.fulfilled, (s, a) => {
       s.saving = false;
       const i = s.timers.findIndex(t => t.timer_id === a.payload.timer_id);
       if (i >= 0) s.timers[i] = a.payload; else s.timers.push(a.payload);
     })
     .addCase(updateCheckinTimer.rejected,  (s, a) => { s.saving = false; s.error = a.payload as string; })

     .addCase(removeCheckinTimer.pending,   (s) => { s.saving = true;  s.error = null; })
     .addCase(removeCheckinTimer.fulfilled, (s, a) => { s.saving = false; s.timers = s.timers.filter(t => t.timer_id !== a.payload); })
     .addCase(removeCheckinTimer.rejected,  (s, a) => { s.saving = false; s.error = a.payload as string; });
  },
});

export default checkinSlice.reducer;

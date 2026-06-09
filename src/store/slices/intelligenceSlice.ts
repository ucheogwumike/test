import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { intelligenceApi } from '../../api/intelligence';
import type { IntelligenceResponse, CompletionStatus } from '../../types/api';

export interface ChatMessage {
  id: string;
  response: IntelligenceResponse;
}

interface IntelligenceState {
  messages: ChatMessage[];
  lastResponse: IntelligenceResponse | null;
  completion: CompletionStatus | null;
  preferenceAnalysis: unknown | null;
  triggerAnalysis: unknown[] | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: IntelligenceState = {
  messages: [],
  lastResponse: null,
  completion: null,
  preferenceAnalysis: null,
  triggerAnalysis: null,
  isLoading: false,
  error: null,
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

export const sendMessage = createAsyncThunk<
  IntelligenceResponse,
  { message: string; user_id: string }
>(
  'intelligence/sendMessage',
  async ({ message, user_id }, { rejectWithValue }) => {
    try {
      const { data } = await intelligenceApi.sendMessage(message, user_id);
      return data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to reach Reviel');
    }
  },
);

export const checkCompletion = createAsyncThunk<CompletionStatus, { user_id: string }>(
  'intelligence/checkCompletion',
  async ({ user_id }, { rejectWithValue }) => {
    try {
      const { data } = await intelligenceApi.checkCompletion(user_id);
      return data.data!;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const runPreferenceAnalysis = createAsyncThunk(
  'intelligence/preferenceAnalysis',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await intelligenceApi.runPreferenceAnalysis();
      return data.data ?? null;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

export const runTriggerAnalysis = createAsyncThunk(
  'intelligence/triggerAnalysis',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await intelligenceApi.runTriggerAnalysis();
      return (data.data ?? []) as unknown[];
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed');
    }
  },
);

// ─── Slice ────────────────────────────────────────────────────────────────────

const intelligenceSlice = createSlice({
  name: 'intelligence',
  initialState,
  reducers: {
    clearIntelligenceError: (state) => { state.error = null; },
    clearLastResponse: (state) => { state.lastResponse = null; },
    clearMessages: (state) => { state.messages = []; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendMessage.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(sendMessage.fulfilled, (s, a) => {
        s.isLoading = false;
        s.lastResponse = a.payload;
        s.messages.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, response: a.payload });
      })
      .addCase(sendMessage.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      .addCase(checkCompletion.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(checkCompletion.fulfilled, (s, a) => { s.isLoading = false; s.completion = a.payload; })
      .addCase(checkCompletion.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      .addCase(runPreferenceAnalysis.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(runPreferenceAnalysis.fulfilled, (s, a) => { s.isLoading = false; s.preferenceAnalysis = a.payload; })
      .addCase(runPreferenceAnalysis.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      .addCase(runTriggerAnalysis.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(runTriggerAnalysis.fulfilled, (s, a) => { s.isLoading = false; s.triggerAnalysis = a.payload; })
      .addCase(runTriggerAnalysis.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; });
  },
});

export const { clearIntelligenceError, clearLastResponse, clearMessages } = intelligenceSlice.actions;
export default intelligenceSlice.reducer;

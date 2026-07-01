import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { intelligenceApi } from '../../api/intelligence';
import type { IntelligenceResponse } from '../../types/api';

export interface ChatMessage {
  id: string;
  userText: string;
  response: IntelligenceResponse;
}

interface IntelligenceState {
  messages: ChatMessage[];
  lastResponse: IntelligenceResponse | null;
  preferenceAnalysis: unknown | null;
  triggerAnalysis: unknown[] | null;
  isLoading: boolean;
  error: string | null;
  pendingUserText: string | null;
}

const initialState: IntelligenceState = {
  messages: [],
  lastResponse: null,
  preferenceAnalysis: null,
  triggerAnalysis: null,
  isLoading: false,
  error: null,
  pendingUserText: null,
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

export const sendMessage = createAsyncThunk<
  IntelligenceResponse,
  { message: string; user_id: string; silent?: boolean }
>(
  'intelligence/sendMessage',
  async ({ message, user_id }, { rejectWithValue }) => {
    try {
      const { data } = await intelligenceApi.sendMessage(message, user_id);
      console.log('[Reviel] response:', JSON.stringify(data, null, 2));
      return data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to reach Reviel');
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
    clearIntelligenceError: (state) => {
      state.error = null;
      state.pendingUserText = null;
    },
    clearLastResponse: (state) => { state.lastResponse = null; },
    clearMessages: (state) => {
      state.messages = [];
      state.error = null;
      state.pendingUserText = null;
    },
    deleteMessage: (state, action: PayloadAction<string>) => {
      state.messages = state.messages.filter(m => m.id !== action.payload);
    },
    seedWelcomeMessage: (state, action: PayloadAction<IntelligenceResponse>) => {
      state.messages.push({
        id: `welcome-${Date.now()}`,
        userText: '',
        response: action.payload,
      });
      state.lastResponse = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendMessage.pending, (s, a) => {
        s.isLoading = true;
        s.error = null;
        s.pendingUserText = a.meta.arg.silent ? null : a.meta.arg.message;
      })
      .addCase(sendMessage.fulfilled, (s, a) => {
        s.isLoading = false;
        const userText = s.pendingUserText ?? '';
        s.pendingUserText = null;
        s.lastResponse = a.payload;
        s.messages.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, userText, response: a.payload });
      })
      .addCase(sendMessage.rejected, (s, a) => {
        s.isLoading = false;
        s.error = a.payload as string;
        // pendingUserText kept so user can retry
      })

      .addCase(runPreferenceAnalysis.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(runPreferenceAnalysis.fulfilled, (s, a) => { s.isLoading = false; s.preferenceAnalysis = a.payload; })
      .addCase(runPreferenceAnalysis.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      .addCase(runTriggerAnalysis.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(runTriggerAnalysis.fulfilled, (s, a) => { s.isLoading = false; s.triggerAnalysis = a.payload; })
      .addCase(runTriggerAnalysis.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; });
  },
});

export const { clearIntelligenceError, clearLastResponse, clearMessages, deleteMessage, seedWelcomeMessage } = intelligenceSlice.actions;
export default intelligenceSlice.reducer;

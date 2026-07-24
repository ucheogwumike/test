import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { accountApi } from '../../api/account';
import type { ChatSession } from '../../api/account';

interface ChatHistoryState {
  sessions: ChatSession[];
  isLoading: boolean;
  error: string | null;
}

const initialState: ChatHistoryState = {
  sessions: [],
  isLoading: false,
  error: null,
};

export const fetchChatHistory = createAsyncThunk(
  'chatHistory/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await accountApi.getChatHistory();
      console.log(data.data.chats);
      return data.data.chats;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to load history');
    }
  },
);

const chatHistorySlice = createSlice({
  name: 'chatHistory',
  initialState,
  reducers: {
    removeSession: (state, action) => {
      state.sessions = state.sessions.filter(s => s.chat_id !== action.payload);
    },
    clearHistory: (state) => {
      state.sessions = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChatHistory.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(fetchChatHistory.fulfilled, (s, a) => { s.isLoading = false; s.sessions = a.payload; })
      .addCase(fetchChatHistory.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; });
  },
});

export const { removeSession, clearHistory } = chatHistorySlice.actions;
export default chatHistorySlice.reducer;

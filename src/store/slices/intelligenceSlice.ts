import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { intelligenceApi } from '../../api/intelligence';
import { chatSessionStore } from '../../lib/chatSession';
import { capture, captureFirstOnce } from '../../lib/analytics/posthog';
import { Sentry } from '../../lib/sentry';

// Above this, a reply isn't broken, just slow enough to be worth tracking
// against product's "time to first word" expectations for the AI chat.
const SLOW_REPLY_MS = 15_000;
import type { IntelligenceResponse, ReactionValue, SavedReaction } from '../../types/api';

// Ephemeral, in-memory only — just enough to compute first_ai_response_received's
// latency_ms and first_session_completed's message_count/duration_sec. A cold
// relaunch mid-session simply loses these, which only makes that one session's
// totals approximate, same tradeoff as the onboarding funnel's own module state
// (see lib/analytics/posthog.ts).
let activeSessionStartedAt: number | null = null;
let activeSessionMessageCount = 0;

export interface ChatMessage {
  id: string;
  userText: string;
  response: IntelligenceResponse;
  /** Thumbs up/down saved on this reply, if any — null once explicitly undone,
   * undefined when never reacted to. Restored from a chat history row's
   * meta_data.reaction when a past thread is reopened (see HistoryTab). */
  reaction?: SavedReaction | null;
}

interface IntelligenceState {
  messages: ChatMessage[];
  lastResponse: IntelligenceResponse | null;
  preferenceAnalysis: unknown | null;
  triggerAnalysis: unknown[] | null;
  isLoading: boolean;
  error: string | null;
  pendingUserText: string | null;
  // Groups every turn of the active Presence-tab conversation server-side.
  // Persists across app restarts (see chatSessionStore) and is only cleared
  // when the user explicitly closes the chat.
  chatSessionId: string | null;
  // id of the message whose reaction POST is in flight — at most one at a
  // time, since ReplyReactions disables its buttons while busy.
  reactionPendingId: string | null;
  reactionError: { messageId: string; message: string } | null;
}

const initialState: IntelligenceState = {
  messages: [],
  lastResponse: null,
  preferenceAnalysis: null,
  triggerAnalysis: null,
  isLoading: false,
  error: null,
  pendingUserText: null,
  chatSessionId: null,
  reactionPendingId: null,
  reactionError: null,
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

export const sendMessage = createAsyncThunk<
  IntelligenceResponse,
  {
    message: string;
    /** What the person actually said, if `message` was embellished before
     * being sent to the model (see PlanReviewScreen's date-anchoring) —
     * shown in Presence/History instead of the wire text. Defaults to
     * `message` when omitted. */
    displayMessage?: string;
    user_id: string;
    silent?: boolean;
    chat_session_id?: string | null;
  }
>(
  'intelligence/sendMessage',
  async ({ message, user_id, silent, chat_session_id }, { rejectWithValue }) => {
    const startedAt = Date.now();
    if (!silent) {
      activeSessionMessageCount += 1;
      captureFirstOnce('first_message_sent', user_id);
      // Fires on every user message (unlike first_message_sent, which is a
      // one-time-ever activation event) — this is what lets a "meaningful
      // session" (3+ user messages in one chat_session_id) actually be
      // counted. See the North Star definition this feeds.
      capture('chat_message_sent', {
        chat_session_id: chat_session_id ?? null,
        message_number: activeSessionMessageCount,
      });
    }
    try {
      const { data } = await intelligenceApi.sendMessage(message, user_id, chat_session_id);
      console.log('[Reviel] response:', JSON.stringify(data, null, 2));
      const latencyMs = Date.now() - startedAt;
      if (!silent) {
        captureFirstOnce('first_ai_response_received', user_id, { latency_ms: latencyMs });
      }
      // The request succeeded (200) but there's nothing to show — the #1
      // failure mode product cares about, and invisible unless flagged here:
      // axios never throws for this, so the generic API-failure net can't see it.
      if (!data?.message) {
        Sentry.captureMessage('AI chat returned an empty reply', {
          level: 'warning',
          tags: { feature: 'ai_chat' },
          extra: { latency_ms: latencyMs, message_length: message.length, has_chat_session: !!chat_session_id },
        });
      } else if (latencyMs > SLOW_REPLY_MS) {
        Sentry.captureMessage('AI chat reply was slow', {
          level: 'info',
          tags: { feature: 'ai_chat' },
          extra: { latency_ms: latencyMs },
        });
      }
      return data;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to reach Reviel');
    }
  },
);

// Restores a chat_session_id saved from a previous app session, so a
// conversation left open survives the app being backgrounded/killed.
export const hydrateChatSession = createAsyncThunk<string | null>(
  'intelligence/hydrateChatSession',
  async () => chatSessionStore.get(),
);

// Mints a fresh chat_session_id for a new conversation thread — call only
// when no session is already active (see PresenceTab's ensure-session logic).
export const startChatSession = createAsyncThunk<string, { user_id: string }>(
  'intelligence/startChatSession',
  async ({ user_id }, { rejectWithValue }) => {
    try {
      const { data } = await intelligenceApi.newSession(user_id);
      await chatSessionStore.save(data.chat_session_id);
      activeSessionStartedAt = Date.now();
      activeSessionMessageCount = 0;
      captureFirstOnce('first_chat_started', user_id);
      return data.chat_session_id;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to start chat session');
    }
  },
);

// Ends the active thread — the next message will mint a new chat_session_id.
export const endChatSession = createAsyncThunk<void, void>(
  'intelligence/endChatSession',
  async (_, { getState }) => {
    const user_id = (getState() as { auth: { user: { user_id: string } | null } }).auth.user?.user_id;
    const durationSec = activeSessionStartedAt ? Math.round((Date.now() - activeSessionStartedAt) / 1000) : null;
    captureFirstOnce('first_session_completed', user_id, {
      message_count: activeSessionMessageCount,
      duration_sec: durationSec,
    });
    activeSessionStartedAt = null;
    activeSessionMessageCount = 0;
    await chatSessionStore.clear();
  },
);

// Fire-and-forget usage ping sent after a resource (breathing, grounding,
// coping, sleep, reach out) is actually completed/used — never surfaces a
// failure to the user, since it's analytics rather than app-critical state.
export const logFunctionUsage = createAsyncThunk<
  void,
  { functions: string; domain: string; payload?: Record<string, unknown>; user_id: string }
>(
  'intelligence/logFunctionUsage',
  async ({ functions, domain, payload, user_id }) => {
    try {
      const { data } = await intelligenceApi.logFunctionUsage(user_id, {
        functions,
        time_fired: new Date().toISOString(),
        domain,
        payload: payload ?? {},
      });
      console.log('[Reviel] functions/store response:', JSON.stringify(data, null, 2));
    } catch (e: any) {
      console.log('[Reviel] functions/store failed:', e?.response?.status, JSON.stringify(e?.response?.data));
      // best-effort — swallow, this must never block or surface to the user
    }
  },
);

// Thumbs up/down on a reply. `value: null` undoes a previously saved
// reaction. `option`/`sub_option`/`note` are the feedback-sheet picks on a
// "down" — all optional, a bare down sends none of them. `detail` is
// deliberately never sent: left out, the backend defaults it to this turn's
// own function (see the integration doc's "Not this exercise" note).
export const submitReaction = createAsyncThunk<
  { messageId: string; reaction: SavedReaction | null },
  {
    messageId: string;
    chatId: string;
    value: ReactionValue | null;
    option?: string;
    sub_option?: string;
    note?: string;
    functionName?: string;
    state?: string;
  },
  { rejectValue: { messageId: string; message: string } }
>(
  'intelligence/submitReaction',
  async ({ messageId, chatId, value, option, sub_option, note, functionName, state }, { rejectWithValue }) => {
    try {
      const { data } = await intelligenceApi.submitReaction({
        chat_id: chatId,
        reaction: value,
        ...(option ? { option } : {}),
        ...(sub_option ? { sub_option } : {}),
        ...(note ? { note } : {}),
      });
      // The note's text is never sent to analytics — has_note is a boolean only.
      capture('reply_reaction', {
        value,
        option: option ?? null,
        sub_option: sub_option ?? null,
        has_note: !!note,
        function: functionName ?? null,
        state: state ?? null,
        undo: value === null,
      });
      return { messageId, reaction: data.reaction };
    } catch (e: any) {
      return rejectWithValue({
        messageId,
        message: e.response?.data?.message ?? 'Feedback could not be saved',
      });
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
    // Loads a past conversation (picked up from HistoryTab) into the live chat so
    // the user can carry on typing where it left off. Replaces rather than appends —
    // continuing an old thread swaps out whatever's currently on screen.
    seedHistoryMessages: (state, action: PayloadAction<ChatMessage[]>) => {
      state.messages = action.payload;
      state.lastResponse = action.payload.length ? action.payload[action.payload.length - 1].response : null;
      state.error = null;
      state.pendingUserText = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendMessage.pending, (s, a) => {
        s.isLoading = true;
        s.error = null;
        s.pendingUserText = a.meta.arg.silent ? null : (a.meta.arg.displayMessage ?? a.meta.arg.message);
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
      .addCase(runTriggerAnalysis.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      .addCase(hydrateChatSession.fulfilled, (s, a) => { s.chatSessionId = a.payload; })
      .addCase(startChatSession.fulfilled,   (s, a) => { s.chatSessionId = a.payload; })
      .addCase(endChatSession.fulfilled,     (s)    => { s.chatSessionId = null; })

      .addCase(submitReaction.pending, (s, a) => {
        s.reactionPendingId = a.meta.arg.messageId;
        s.reactionError = null;
      })
      .addCase(submitReaction.fulfilled, (s, a) => {
        s.reactionPendingId = null;
        const message = s.messages.find(m => m.id === a.payload.messageId);
        if (message) message.reaction = a.payload.reaction;
      })
      .addCase(submitReaction.rejected, (s, a) => {
        s.reactionPendingId = null;
        if (a.payload) s.reactionError = a.payload;
      });
  },
});

export const { clearIntelligenceError, clearLastResponse, clearMessages, deleteMessage, seedWelcomeMessage, seedHistoryMessages } = intelligenceSlice.actions;
export default intelligenceSlice.reducer;

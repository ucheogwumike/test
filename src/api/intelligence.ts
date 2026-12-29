import apiClient, { phoneTimezone } from './client';
import type {
  ApiEnvelope, IntelligenceResponse, OnboardingInsightCard, OnboardingInsightsAnswers, OnboardingReflectionEnvelope, WeeklyReflection,
  PatternsRequest, PatternsSuccessResponse, ReachoutLink, ReachoutVoiceNote, WowReflectionResponse,
  SubmitReactionBody, SubmitReactionResponse, VoiceChoice, VoiceSettings,
} from '../types/api';

// WAV clips, fetched by lib/voice/player.ts rather than axios. `pace` is how
// fast the person was speaking.
export const speechPath = (chatId: string, pace: string) =>
  `/api/intelligence/v2/reviel/speech/${encodeURIComponent(chatId)}?pace=${pace}`;
export const voicePreviewPath = (voiceId: string) =>
  `/api/intelligence/v2/reviel/voice/${encodeURIComponent(voiceId)}/preview`;

export const intelligenceApi = {
  getVoiceSettings: () =>
    apiClient.get<ApiEnvelope<VoiceSettings>>('/api/intelligence/v2/reviel/voice'),

  saveVoiceSettings: (change: Partial<VoiceChoice>) =>
    apiClient.patch<ApiEnvelope<VoiceSettings>>('/api/intelligence/v2/reviel/voice', change),

  // timezone is also sent as the X-Timezone header on every request (see
  // client.ts) — repeated here too since this route already reads it off
  // the body, same "never send a guessed default" rule as the header.
  sendMessage: (message: string, user_id: string, chat_session_id?: string | null) => {
    const zone = phoneTimezone();
    return apiClient.post<IntelligenceResponse>('/api/intelligence/v2/reviel/intelligence', {
      message,
      user_id,
      ...(chat_session_id ? { chat_session_id } : {}),
      ...(zone ? { timezone: zone } : {}),
    });
  },

  // Mints a fresh chat_session_id for a new conversation thread. Pure value
  // generator on the backend — the id only becomes real once sent back on
  // the first sendMessage call above.
  newSession: (user_id: string) =>
    apiClient.post<{ success: boolean; chat_session_id: string }>(
      '/api/intelligence/v2/reviel/session/new',
      { user_id },
    ),

  // Logs that a resource's function (breathing, grounding, coping, sleep,
  // reach out) was actually used — a fire-and-forget analytics ping, distinct
  // from accountApi.setup's meta_data.completed_resources flag.
  logFunctionUsage: (
    user_id: string,
    data: { functions: string; time_fired: string; domain: string; payload: Record<string, unknown> },
  ) =>
    apiClient.post('/api/intelligence/v2/reviel/functions/store', { user_id, data }),

  // Reflective pre-onboarding questionnaire (OnboardingChatScreen) — answers are
  // option letters ("A", "B", …) keyed by question number, arrays for
  // multi-select questions. Returns the personalized reflection shown on the
  // "A first reflection for …" summary screen.
  submitOnboardingAnswers: (answers: Record<string, string | string[]>) =>
    apiClient.post<OnboardingReflectionEnvelope>('/api/intelligence/v2/reviel/onboarding', { answers }),

  // Persists the nine onboarding answers independently of the reflection call
  // above. Can be called before, after, or instead of submitOnboardingAnswers.
  saveOnboardingAnswers: (user_id: string, answers: Record<string, string | string[]>) =>
    apiClient.post<{ success: boolean; message: string }>(
      '/api/intelligence/v2/reviel/onboarding/answers',
      { user_id, answers },
    ),

  // First call after the post-paywall name/profession step (PostOnboardingChatScreen).
  // `message` is the ONLY field this endpoint reads from the body — user_id comes
  // from the JWT — so it carries name + profession + the nine reflective
  // pre-onboarding answers as one free-text string (see buildWowMessage there).
  // Returns the personalized reflection shown on PostOnboardingWizardScreen's
  // first step (response's `message` field is HTML — see stripHtml there).
  submitWow: (message: string) =>
    apiClient.post<WowReflectionResponse>('/api/intelligence/v2/reviel/wow', { message }),

  runPreferenceAnalysis: () =>
    apiClient.post<ApiEnvelope>('/api/companion/v2/reviel/preference/analysis'),

  runTriggerAnalysis: () =>
    apiClient.post<ApiEnvelope>('/api/companion/v2/reviel/trigger/analysis'),

  runCadenceAnalysis: (user_id: string, user_profession: string) =>
    apiClient.post<ApiEnvelope>('/api/companion/v2/reviel/cadence/analysis', { user_id, user_profession }),

  // Last weekly_reflection persisted onto Profiles.meta_data by the weekly job —
  // does not re-run the analysis, just reads what's already stored.
  getWeeklyReflection: (user_id: string) =>
    apiClient.get<ApiEnvelope<{ data: WeeklyReflection; updated_at: string }>>(
      '/api/companion/v2/reviel/weekly_reflection',
      { params: { user_id } },
    ),

  // The 3 reading-screen insight cards (title/headline/meaning), computed
  // instantly from the q1–q8 answers — no AI call behind it, unlike the
  // other endpoints here. Replaces OnboardingChatScreen's locally-computed
  // chapter headline/meaning text (see toInsightsAnswers in
  // src/components/onboarding/insightsAnswers.ts for the answers mapping).
  getOnboardingInsights: (answers: OnboardingInsightsAnswers) =>
    apiClient.post<ApiEnvelope<{ insights: OnboardingInsightCard[] }>>(
      '/api/intelligence/v2/reviel/onboarding/insights',
      { answers },
    ),

  // Persists the same q1–q8 answers onto the user's profile — independent of
  // getOnboardingInsights above, so call it once a user_id exists (not
  // during the unauthenticated Part One). A failure here shouldn't block
  // anything the cards already showed.
  saveOnboardingInsightsAnswers: (user_id: string, answers: OnboardingInsightsAnswers) =>
    apiClient.post<{ success: boolean; message: string }>(
      '/api/intelligence/v2/reviel/onboarding/insights/answers',
      { user_id, answers },
    ),

  // One-shot patterns call: send today's signals, receive a short overview of
  // the day so far, up to four next steps for the rest of the day, and the
  // numbers behind them. Called when the Patterns tab opens; cached 30 min
  // on the device so each re-open doesn't cost a fresh AI request.
  getPatterns: (body: PatternsRequest) =>
    apiClient.post<PatternsSuccessResponse>('/api/intelligence/v2/reviel/patterns', body),

  // Thumbs up/down on a chat reply (chat_id comes from that reply's own
  // response, or from a chat history row's chat_id — see ReplyReactions in
  // PresenceTab.tsx). A 404 here means the turn doesn't accept reactions
  // (wow thread, onboarding chats) and the caller should just hide the buttons.
  submitReaction: (body: SubmitReactionBody) =>
    apiClient.post<SubmitReactionResponse>('/api/intelligence/v2/reviel/chat/reaction', body),
};

// ─── Reach Out voice notes ──────────────────────────────────────────────────
//
// "Invite someone you trust" — the user generates a single-use link and sends
// it to an outsider (no Reviel account), who opens it on the reachout web app
// to leave a short voicenote. The web app's own upload steps (minting the
// Azure SAS URL, submitting the recording) are public/token-gated and happen
// over there, not in this app — only the authed owner-facing endpoints below
// are called from here.
export const reachoutApi = {
  // Creates a pending reach-out and returns its shareable link.
  generate: (payload?: { prompt?: string; expires_in_days?: number }) =>
    apiClient.post<ApiEnvelope<ReachoutLink>>('/api/intelligence/v2/reachout/generate', payload ?? {}),

  // All reach-outs the current user has created (pending + completed).
  listVoiceNotes: () =>
    apiClient.get<ApiEnvelope<{ reachouts: ReachoutVoiceNote[]; count: number }>>(
      '/api/intelligence/v2/reachout/voice-notes',
    ),

  getVoiceNote: (utilitiesId: string) =>
    apiClient.get<ApiEnvelope<ReachoutVoiceNote>>(`/api/intelligence/v2/reachout/voice-note/${utilitiesId}`),

  // Revokes a pending link, or removes a completed one from the list (soft-delete).
  deleteVoiceNote: (utilitiesId: string) =>
    apiClient.delete<ApiEnvelope>(`/api/intelligence/v2/reachout/voice-note/${utilitiesId}`),

  // "Record for future you" — uploads a self-recorded note plus its on-device
  // transcript in one call; the backend saves it already completed (no link,
  // no outsider). `audio` is the local recording file as RN's FormData file
  // shape ({uri, name, type}).
  selfRecord: (audio: { uri: string; name: string; type: string }, transcription: string, title?: string) => {
    const form = new FormData();
    form.append('file', audio as unknown as Blob);
    form.append('content_type', audio.type);
    form.append('transcription', transcription);
    if (title) form.append('title', title);
    return apiClient.post<ApiEnvelope<ReachoutVoiceNote>>(
      '/api/intelligence/v2/reachout/self-record',
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
  },
};

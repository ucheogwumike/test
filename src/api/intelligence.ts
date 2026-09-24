import apiClient from './client';
import type { ApiEnvelope, IntelligenceResponse, OnboardingReflectionEnvelope, WeeklyReflection } from '../types/api';

export const intelligenceApi = {
  sendMessage: (message: string, user_id: string, chat_session_id?: string | null) =>
    apiClient.post<IntelligenceResponse>('/api/intelligence/v1/reviel/intelligence', {
      message,
      user_id,
      ...(chat_session_id ? { chat_session_id } : {}),
    }),

  // Mints a fresh chat_session_id for a new conversation thread. Pure value
  // generator on the backend — the id only becomes real once sent back on
  // the first sendMessage call above.
  newSession: (user_id: string) =>
    apiClient.post<{ success: boolean; chat_session_id: string }>(
      '/api/intelligence/v1/reviel/session/new',
      { user_id },
    ),

  // Logs that a resource's function (breathing, grounding, coping, sleep,
  // reach out) was actually used — a fire-and-forget analytics ping, distinct
  // from accountApi.setup's meta_data.completed_resources flag.
  logFunctionUsage: (
    user_id: string,
    data: { functions: string; time_fired: string; domain: string; payload: Record<string, unknown> },
  ) =>
    apiClient.post('/api/intelligence/v1/reviel/functions/store', { user_id, data }),

  // Reflective pre-onboarding questionnaire (OnboardingChatScreen) — answers are
  // option letters ("A", "B", …) keyed by question number, arrays for
  // multi-select questions. Returns the personalized reflection shown on the
  // "A first reflection for …" summary screen.
  submitOnboardingAnswers: (answers: Record<string, string | string[]>) =>
    apiClient.post<OnboardingReflectionEnvelope>('/api/intelligence/v2/reviel/onboarding', { answers }),

  runPreferenceAnalysis: () =>
    apiClient.post<ApiEnvelope>('/api/companion/v1/reviel/preference/analysis'),

  runTriggerAnalysis: () =>
    apiClient.post<ApiEnvelope>('/api/companion/v1/reviel/trigger/analysis'),

  runCadenceAnalysis: (user_id: string, user_profession: string) =>
    apiClient.post<ApiEnvelope>('/api/companion/v1/reviel/cadence/analysis', { user_id, user_profession }),

  // Last weekly_reflection persisted onto Profiles.meta_data by the weekly job —
  // does not re-run the analysis, just reads what's already stored.
  getWeeklyReflection: (user_id: string) =>
    apiClient.get<ApiEnvelope<{ data: WeeklyReflection; updated_at: string }>>(
      '/api/companion/v1/reviel/weekly_reflection',
      { params: { user_id } },
    ),
};

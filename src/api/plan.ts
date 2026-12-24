import apiClient from './client';
import type { ApiEnvelope, PlanDoc, PlanTask, PlanRemindPrefs } from '../types/api';

// Plan Your Day has no "create" REST route by design — a plan only ever comes
// from the Presence chat's `planDay` function (see intelligenceApi.sendMessage
// and planSlice's extraReducer on sendMessage.fulfilled). These five cover
// everything else: reading the stored plan, and the three direct (no model
// round-trip) writes the reveal/review UI makes on its own.
export const planApi = {
  // `date` defaults server-side to the user's LOCAL today. Returns
  // `data: null` (never 404) when nothing has been planned for that date yet.
  getToday: (date?: string) =>
    apiClient.get<ApiEnvelope<PlanDoc | null>>('/api/intelligence/v2/plan/today', {
      params: date ? { date } : undefined,
    }),

  // Reveal-screen Done/Skipped tap (PRD D6). Also drops a truthful ack line
  // into the user's latest chat thread server-side — nothing to do here for that.
  confirmTask: (date: string, task_id: string, status: 'done' | 'skipped') =>
    apiClient.post<ApiEnvelope<{ task: PlanTask }>>('/api/intelligence/v2/plan/confirm', {
      date,
      task_id,
      status,
    }),

  // At least one of lead/filter is required by the backend.
  setReminder: (date: string, prefs: PlanRemindPrefs) =>
    apiClient.post<ApiEnvelope<{ remind: PlanRemindPrefs; tasks: PlanTask[] }>>(
      '/api/intelligence/v2/plan/remind',
      { date, ...prefs },
    ),

  // Save-to-Reflections (P7) — copies the end-of-day compiled report. 404 if
  // the background day_compile job hasn't produced one yet for that date.
  saveReflection: (date: string) =>
    apiClient.post<ApiEnvelope<{ date: string; reflection: unknown }>>(
      '/api/intelligence/v2/plan/compile/save',
      { date },
    ),
};

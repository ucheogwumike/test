import apiClient from './client';
import type { ApiEnvelope, IntelligenceResponse } from '../types/api';

export const intelligenceApi = {
  sendMessage: (message: string, user_id: string) =>
    apiClient.post<IntelligenceResponse>('/api/intelligence/v1/reviel/intelligence', {
      message,
      user_id,
    }),

  runPreferenceAnalysis: () =>
    apiClient.post<ApiEnvelope>('/api/companion/v1/reviel/preference/analysis'),

  runTriggerAnalysis: () =>
    apiClient.post<ApiEnvelope>('/api/companion/v1/reviel/trigger/analysis'),

  runCadenceAnalysis: (user_id: string, user_profession: string) =>
    apiClient.post<ApiEnvelope>('/api/companion/v1/reviel/cadence/analysis', { user_id, user_profession }),
};

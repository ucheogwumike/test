import axios from 'axios';
import apiClient from './client';
import { API_BASE_URL, API_KEY } from '../constants';
import type { ApiEnvelope } from '../types/api';
import type { CampaignActionResult, LiveCampaignState } from '../types/campaigns';
import type { CampaignAction } from '../lib/campaigns';

export const campaignsApi = {
  getState: () =>
    apiClient.get<ApiEnvelope<LiveCampaignState>>('/api/campaign/v2/state'),

  // Raw envelope, not just `data` — cancelFinish adds top-level `step`/`manageUrl`.
  action: (body: CampaignAction & { campaignId?: string; campaign_id?: string }) =>
    apiClient.post<CampaignActionResult>('/api/campaign/v2/action', body),

  list: () =>
    apiClient.get<ApiEnvelope<unknown>>('/api/campaign/v2/list'),

  cancel: (campaign_id: string) =>
    apiClient.post<ApiEnvelope<LiveCampaignState>>('/api/campaign/v2/cancel', { campaign_id }),

  shareAccept: (t: string) =>
    apiClient.post<ApiEnvelope<unknown>>('/api/campaign/v2/share/accept', { t }),

  // Public: no signed-in headers, so it goes through a bare axios call rather
  // than the shared apiClient (which always sends x-api-key + Authorization).
  shareResolve: (t: string) =>
    axios.get<ApiEnvelope<{ title: string; kind: string; message: string }>>(
      '/api/campaign/v2/share/resolve',
      { baseURL: API_BASE_URL, params: { t }, headers: { 'x-api-key': API_KEY } },
    ),
};

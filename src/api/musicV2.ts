import apiClient from './client';
import type { ApiEnvelope } from '../types/api';
import type {
  MusicMoment, MusicV2PlayEvent, MusicV2PlaysSubmitResult,
  MusicV2SearchData, MusicV2SetupData, MusicV2SetupPatch, MusicV2TodayData,
} from '../types/musicV2';

export const musicV2Api = {
  // 3+ characters searches the catalog; shorter only searches the user's own
  // playlists; empty returns all their playlists. Call 400ms after typing stops.
  search: (params: { q: string; country: string; types?: string }, signal?: AbortSignal) =>
    apiClient.get<ApiEnvelope<MusicV2SearchData>>('/api/account/v2/music/search', { params, signal }),

  getSetup: () =>
    apiClient.get<ApiEnvelope<MusicV2SetupData>>('/api/account/v2/music/setup'),

  // Only the keys sent change; the response is always the whole saved setup.
  saveSetup: (patch: MusicV2SetupPatch) =>
    apiClient.post<ApiEnvelope<MusicV2SetupData>>('/api/account/v2/music/setup', patch),

  // Leave `moment` out on first load — the server picks the one that fits now.
  today: (moment?: MusicMoment) =>
    apiClient.get<ApiEnvelope<MusicV2TodayData>>('/api/account/v2/music/today', {
      params: moment ? { moment } : undefined,
    }),

  // Batched, not one request per song — max 200 events a request.
  postPlays: (events: MusicV2PlayEvent[]) =>
    apiClient.post<ApiEnvelope<MusicV2PlaysSubmitResult>>('/api/account/v2/music/plays', { events }),

  clearPlays: (kind?: 'played' | 'requested') =>
    apiClient.delete<ApiEnvelope<{ removed: number }>>('/api/account/v2/music/plays', {
      params: kind ? { kind } : undefined,
    }),
};

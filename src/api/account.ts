import apiClient from './client';
import type { AxiosRequestConfig } from 'axios';
import type {
  ApiEnvelope,
  PresenceCheckInPayload,
  PresenceSaveResult,
  MergedPresence,
  User,
  WorkDetails,
  WeatherData,
  SpotifyListeningData,
  SpotifyPlaylist,
  AppleMusicListeningData,
  NotificationReveal,
  NotificationHistoryItem,
  NotificationPreferences,
  SubscriptionStatus,
  CheckoutSession,
  UnifiedSubscriptionStatus,
  GooglePlayStatus,
  GooglePlayPlan,
  AppleVerifyPayload,
  CouponInfo,
  BillingPlansCatalogue,
  ReferralValidation,
  ReferralRedemption,
  CheckinTimer,
  CheckinRoutine,
  CheckinPriority,
  CheckinStatus,
} from '../types/api';
import type {
  ArtistDailyStat,
  ContextDailyStat,
  DailyMusicSummary,
  GenreDailyStat,
  MusicContext,
} from '../lib/music/types';

export interface SetupPayload {
  phone?: string;
  [key: string]: unknown;
}

export interface UpdateProfilePayload {
  first_name?: string;
  last_name?: string;
  phone?: string;
  [key: string]: unknown;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

// ─── Account API ──────────────────────────────────────────────────────────────────

export interface ChatSession {
  chat_id: string;
  owner_user_id: string;
  meta_data: Record<string, unknown>;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export const accountApi = {
  getProfile: () =>
    apiClient.get<ApiEnvelope<{ user: User }>>('/api/account/v2/profile/information'),

  getChatHistory: () =>
    apiClient.get<{ success: boolean; count: number; data: { chats: ChatSession[] } }>(
      '/api/account/v2/user/chat/history',
    ),

  setup: (payload: SetupPayload) =>
    apiClient.put<ApiEnvelope>('/api/account/v2/user/setup', payload),

  updateProfile: (payload: UpdateProfilePayload) =>
    apiClient.put<ApiEnvelope<{ user: User }>>('/api/account/v2/update/profile/information', payload),

  changePassword: (payload: ChangePasswordPayload) =>
    apiClient.post<ApiEnvelope>('/api/account/v2/account/change-password', payload),

  // Permanently deletes the authenticated user's own account (hard delete + cascade).
  // Password-backed accounts re-confirm with their password; OAuth-only accounts
  // send {confirm: true} instead. DELETE with a JSON body needs `data`, not `params`.
  // Pass skipAuthHandler for best-effort/background calls (see authSlice.ts's
  // finishPendingDeletion) where a 401 shouldn't trigger the global sign-out.
  deleteSelf: (payload: { password: string } | { confirm: true }, skipAuthHandler = false) =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/account/delete', { data: payload, skipAuthHandler }),
};

// ─── Google Health ─────────────────────────────────────────────────────────────

export const googleHealthApi = {
  getAuthUrl: (redirectUri: string) =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>(
      '/api/account/v2/connect/google/health/initiate',
      { params: { redirect_uri: redirectUri } },
    ),

    //https://server.reviel.app/api/account/v2/integrations

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v2/connect/google/health/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/connect/google/health/disconnect'),

  getHRV: (date: string) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/google/health/hrv', { params: { date } }),

  getRecentHeartRate: (hours?: number) =>
    apiClient.get<ApiEnvelope>(
      '/api/account/v2/connect/google/health/heart-rate/recent',
      hours !== undefined ? { params: { hours } } : undefined,
    ),

  getSteps: (days?: number) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/google/health/steps', days !== undefined ? { params: { days } } : undefined),

  getSleep: (days?: number) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/google/health/sleep', days !== undefined ? { params: { days } } : undefined),
};

// ─── Spotify ──────────────────────────────────────────────────────────────────

export const spotifyApi = {
  initiate: () =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>('/api/account/v2/connect/spotify/initiate'),

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v2/connect/spotify/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/connect/spotify/disconnect'),

  // `config` lets the background presence check-in override the client-wide
  // 65s timeout with something a background window can actually afford.
  getListeningData: (config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope<SpotifyListeningData>>('/api/account/v2/connect/spotify/listening', config),

  // NOT YET BUILT on the backend — this is the proposed shape (wraps
  // Spotify's GET /me/playlists). Backs the Playlists tab in MusicLibrary.tsx,
  // which treats a failure here as "not available yet" rather than an error.
  // See the conversation this was specced from for the full writeup.
  getPlaylists: () =>
    apiClient.get<ApiEnvelope<SpotifyPlaylist[]>>('/api/account/v2/connect/spotify/playlists'),
};

// ─── Music stats (cross-provider daily aggregates) ───────────────────────────
//
// Device-push, mirroring Apple Calendar's sync pattern: the on-device engine
// (src/lib/music) computes one DailyMusicSummary per day and pushes it here;
// the backend only stores and hands rows back raw — see src/lib/music/sync.ts
// for the local queue this drains into these calls. userId comes from the
// auth token server-side, never the body.

export interface MusicStatsRow {
  date: string;
  scoreVersion: number;
  artistStats: ArtistDailyStat[];
  genreStats: GenreDailyStat[];
  trackStats: unknown[];
  contextStats: Partial<Record<MusicContext, ContextDailyStat>>;
}

export const musicApi = {
  sync: (summary: DailyMusicSummary) =>
    apiClient.post<ApiEnvelope<{ date: string; created: boolean }>>('/api/account/v2/music/sync', summary),

  // `from`/`to` are optional "YYYY-MM-DD" — omit both for every stored day.
  getStats: (from?: string, to?: string) =>
    apiClient.get<ApiEnvelope<MusicStatsRow[]>>(
      '/api/account/v2/music/stats',
      from || to ? { params: { from, to } } : undefined,
    ),
};

// ─── Google Calendar ──────────────────────────────────────────────────────────

// Mirrors BaseCalendarHandler._account_public() in calendar_common.py — never
// includes tokens/secrets. `account_id` is the lowercased email (account_key()).
export interface CalendarAccountSummary {
  account_id: string;
  email: string | null;
  username: string | null;
  label: string | null;
  is_connected: boolean;
  connected_at: string | null;
  last_synced: string | null;
  token_expires_at: string | null;
  scopes: string | null;
}

export const calendarApi = {
  getAuthUrl: (redirectUri: string) =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>(
      '/api/account/v2/connect/google/calendar/initiate',
      { params: { redirect_uri: redirectUri } },
    ),

  // BaseCalendarHandler.get_status() — the only status/listing endpoint; there's
  // no separate /accounts route. `accounts` lists every connected Google account.
  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean; accounts: CalendarAccountSummary[]; count: number }>>(
      '/api/account/v2/connect/google/calendar/status',
    ),

  // Single route — google_calendar_disconnect reads account_id via a
  // _account_id() helper (query string), not a URL path segment. Omit
  // accountId to disconnect every Google account at once.
  disconnect: (accountId?: string) =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/connect/google/calendar/disconnect', {
      params: accountId ? { account_id: accountId } : undefined,
    }),

  // The optional `config` on the calendar reads below is for the background
  // presence check-in — see the note on spotifyApi.getListeningData.
  getMeetings: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/google/calendar/meetings', {
      ...config,
      params: { start_date, end_date },
    }),

  getMeetingDensity: (date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/google/calendar/meeting-density', {
      ...config,
      params: { date },
    }),

  saveWorkDetails: (payload: WorkDetails) =>
    apiClient.post<ApiEnvelope>('/api/account/v2/connect/google/calendar/work-details', payload),

  getWorkDetails: (config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope<{ work_details: WorkDetails }>>('/api/account/v2/connect/google/calendar/work-details', config),

  getAfterHours: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/google/calendar/after-hours', {
      ...config,
      params: { start_date, end_date },
    }),
};

// ─── Outlook Calendar ─────────────────────────────────────────────────────────

const OUTLOOK_CALENDAR_BASE = '/api/account/v2/connect/outlook/calendar';

export const outlookCalendarApi = {
  getAuthUrl: (redirectUri: string) =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>(
      `${OUTLOOK_CALENDAR_BASE}/initiate`,
      { params: { redirect_uri: redirectUri } },
    ),

  // OAuthCalendarHandler.get_status() (inherited from BaseCalendarHandler) —
  // no separate /accounts route; `accounts` lists every connected Outlook account.
  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean; accounts: CalendarAccountSummary[]; count: number }>>(
      `${OUTLOOK_CALENDAR_BASE}/status`,
    ),

  // Single route, account_id via query string — same pattern confirmed for
  // Google's disconnect route. Omit accountId to disconnect every account.
  disconnect: (accountId?: string) =>
    apiClient.delete<ApiEnvelope>(`${OUTLOOK_CALENDAR_BASE}/disconnect`, {
      params: accountId ? { account_id: accountId } : undefined,
    }),

  getMeetings: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>(`${OUTLOOK_CALENDAR_BASE}/meetings`, {
      ...config,
      params: { start_date, end_date },
    }),

  getMeetingDensity: (date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>(`${OUTLOOK_CALENDAR_BASE}/meeting-density`, {
      ...config,
      params: { date },
    }),

  saveWorkDetails: (payload: WorkDetails) =>
    apiClient.post<ApiEnvelope>(`${OUTLOOK_CALENDAR_BASE}/work-details`, payload),

  getWorkDetails: (config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope<{ work_details: WorkDetails }>>(`${OUTLOOK_CALENDAR_BASE}/work-details`, config),

  getAfterHours: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>(`${OUTLOOK_CALENDAR_BASE}/after-hours`, {
      ...config,
      params: { start_date, end_date },
    }),
};

// ─── Apple Calendar (EventKit, device-push) ──────────────────────────────────
//
// No OAuth: the iOS app reads events on-device via EventKit and POSTs them to
// `sync`. The read endpoints below mirror calendarApi's shape so the rest of
// the app can treat either source identically once connected.

export interface AppleCalendarEventPayload {
  id: string;
  title: string;
  start: string;
  end: string;
  is_all_day: boolean;
}

export const appleCalendarApi = {
  sync: (events: AppleCalendarEventPayload[], config?: AxiosRequestConfig) =>
    apiClient.post<ApiEnvelope>('/api/account/v2/connect/apple/calendar/sync', { events }, config),

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v2/connect/apple/calendar/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/connect/apple/calendar/disconnect'),

  getMeetings: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/apple/calendar/meetings', {
      ...config,
      params: { start_date, end_date },
    }),

  getMeetingDensity: (date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/apple/calendar/meeting-density', {
      ...config,
      params: { date },
    }),

  saveWorkDetails: (payload: WorkDetails) =>
    apiClient.post<ApiEnvelope>('/api/account/v2/connect/apple/calendar/work-details', payload),

  getWorkDetails: (config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope<{ work_details: WorkDetails }>>('/api/account/v2/connect/apple/calendar/work-details', config),

  getAfterHours: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/connect/apple/calendar/after-hours', {
      ...config,
      params: { start_date, end_date },
    }),
};

// ─── Calendars aggregator (cross-provider, read-only) ────────────────────────
//
// Merges + de-duplicates events across every connected calendar — all
// providers AND all accounts within a provider — server-side. Prefer these
// over the per-provider read endpoints above for any "what does my day look
// like" view; the per-provider endpoints above remain for provider-scoped
// reads only (e.g. this file's own getAccounts/connect/disconnect).

const CALENDARS_BASE = '/api/account/v2/connect/calendars';

export const calendarsAggregatorApi = {
  getConnected: () =>
    apiClient.get<ApiEnvelope<{ connected_calendars: string[]; connected_count: number }>>(
      `${CALENDARS_BASE}/connected`,
    ),

  getMeetings: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>(`${CALENDARS_BASE}/meetings`, {
      ...config,
      params: { start_date, end_date },
    }),

  getMeetingDensity: (date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>(`${CALENDARS_BASE}/meeting-density`, {
      ...config,
      params: { date },
    }),

  getAfterHours: (start_date: string, end_date: string, config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope>(`${CALENDARS_BASE}/after-hours`, {
      ...config,
      params: { start_date, end_date },
    }),
};

// ─── iTunes ───────────────────────────────────────────────────────────────────

export const itunesApi = {
  getDeveloperToken: () =>
    apiClient.get<ApiEnvelope<{ developer_token: string }>>('/api/account/v2/connect/itunes/developer-token'),

  connect: (user_token: string) =>
    apiClient.post<ApiEnvelope>('/api/account/v2/connect/itunes/connect', { user_token }),

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v2/connect/itunes/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/connect/itunes/disconnect'),

  // Response shape here is a best guess (recently-played + heavy-rotation
  // tracks, per the spec) — not yet confirmed against a real payload the way
  // Spotify's was. Adjust AppleMusicListeningData in types/api.ts once the
  // actual response is seen.
  getListeningData: (config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope<AppleMusicListeningData>>('/api/account/v2/connect/itunes/listening', config),
};

// ─── YouTube Music (Google OAuth) ─────────────────────────────────────────────
// No listening-history API — numbers are pushed from the device instead, via
// the same cross-provider musicApi.sync/getStats every provider shares.

export const youtubeMusicApi = {
  initiate: () =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>(
      '/api/account/v2/connect/youtube/music/initiate',
    ),

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean; channel_id?: string; channel_title?: string }>>(
      '/api/account/v2/connect/youtube/music/status',
    ),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/connect/youtube/music/disconnect'),
};

// ─── Weather ──────────────────────────────────────────────────────────────────

export const weatherApi = {
  getCurrent: (lat: number, lon: number) =>
    apiClient.get<ApiEnvelope<WeatherData>>('/api/account/v2/weather/current', { params: { lat, lon } }),

  getCached: (config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope<WeatherData>>('/api/account/v2/weather/cached', config),
};

// ─── Notifications ────────────────────────────────────────────────────────────

export const notificationsApi = {
  registerPushToken: (push_token: string) =>
    apiClient.post<ApiEnvelope>('/api/notifications/v2/register', { push_token }),

  fetchReveal: (ref_id: string) =>
    apiClient.get<ApiEnvelope<NotificationReveal>>(`/api/notifications/v2/${ref_id}`),

  getHistory: () =>
    apiClient.get<ApiEnvelope<{ notifications: NotificationHistoryItem[]; count: number }>>(
      '/api/notifications/v2/history',
    ),

  getSettings: () =>
    apiClient.get<ApiEnvelope<NotificationPreferences>>('/api/notifications/v2/settings'),

  updateSettings: (prefs: Partial<NotificationPreferences>) =>
    apiClient.patch<ApiEnvelope<NotificationPreferences>>('/api/notifications/v2/settings', prefs),

  trigger: (
    event: 'onboarding_complete' | 'integration_connected' | 'integration_disconnected',
    integration?: 'calendar' | 'health' | 'spotify',
  ) =>
    apiClient.post<ApiEnvelope<{ sent: boolean }>>(
      '/api/notifications/v2/trigger',
      integration ? { event, integration } : { event },
    ),
};

// ─── Screen Time ──────────────────────────────────────────────────────────────

export interface ScreenTimePayload {
  total_screen_time_ms: number;
  late_night_usage_ms:  number;
  doomscrolling_sessions: number;
}

export const screenTimeApi = {
  save: (payload: ScreenTimePayload) =>
    apiClient.post<ApiEnvelope>('/api/account/v2/screen-time', payload),

  get: (days?: number) =>
    apiClient.get<ApiEnvelope>('/api/account/v2/screen-time', days !== undefined ? { params: { days } } : undefined),
};

// ─── Presence ─────────────────────────────────────────────────────────────────

export const presenceApi = {
  // One device check-in snapshot. The backend stamps it with a server
  // `recorded_at`, appends it to the rolling 3-day buffer and composes
  // immediately, so a retrieve() right after reflects it.
  //
  // `config` exists for the background check-in (see src/services/presence.ts),
  // which runs headless: the Authorization header set on apiClient.defaults at
  // login isn't there in a background JS context, so the task passes the token
  // it read out of SecureStore explicitly, along with a shorter timeout than
  // the client-wide 65s — a background window won't wait that long.
  save: (payload: PresenceCheckInPayload, config?: AxiosRequestConfig) =>
    apiClient.post<ApiEnvelope<PresenceSaveResult>>('/api/account/v2/save/presence', payload, config),

  // The user's merged 3-day presence, assembled from both stores. No params.
  // A user who has never checked in gets empty history arrays and latest: null.
  retrieve: (config?: AxiosRequestConfig) =>
    apiClient.get<ApiEnvelope<MergedPresence>>('/api/account/v2/retrieve/presence', config),
};

// ─── Check-in timers ──────────────────────────────────────────────────────────

export interface CheckinTimerPayload {
  time: string;
  routine: CheckinRoutine;
  priority: CheckinPriority;
  status?: CheckinStatus | null;
}

export const checkinApi = {
  add: (payload: CheckinTimerPayload) =>
    apiClient.post<ApiEnvelope<CheckinTimer>>('/api/account/v2/checkin/timer', payload),

  update: (payload: { timer_id: string } & Partial<CheckinTimerPayload>) =>
    apiClient.put<ApiEnvelope<CheckinTimer>>('/api/account/v2/checkin/update/timer', payload),

  list: (includeDeleted = false) =>
    apiClient.get<ApiEnvelope<{ checkin_timer: CheckinTimer[] }>>(
      '/api/account/v2/checkin/get/timer',
      includeDeleted ? { params: { include_deleted: 'true' } } : undefined,
    ),

  remove: (timerId: string) =>
    apiClient.delete<ApiEnvelope>('/api/account/v2/checkin/delete/timer', { data: { timer_id: timerId } }),
};

// ─── Billing ────────────────────────────────────────────────────────────────

export const billingApi = {
  // Live, env-driven plan catalogue (includes "free" + every configured paid
  // plan) — source of truth for plan keys/prices instead of hardcoding them.
  getPlans: () =>
    apiClient.get<ApiEnvelope<BillingPlansCatalogue>>('/api/account/v2/billing/plans'),

  // Creates a Stripe Checkout session for a NEW subscription. Returns a hosted
  // checkout_url to open. 409 if the user already has an active subscription.
  // Pass `coupon` to apply a validated coupon code to the new subscription.
  subscribe: (plan: string, coupon?: string) =>
    apiClient.post<ApiEnvelope<CheckoutSession>>(
      '/api/account/v2/billing/subscribe',
      coupon ? { plan, coupon } : { plan },
    ),

  // Looks up a coupon code against Stripe without redeeming it, so the UI can
  // show its discount before the user commits to checkout.
  validateCoupon: (code: string) =>
    apiClient.post<ApiEnvelope<CouponInfo>>('/api/account/v2/billing/coupon/validate', { code }),

  // refresh=true re-syncs from Stripe (use right after returning from checkout/portal).
  getStatus: (refresh = false) =>
    apiClient.get<ApiEnvelope<SubscriptionStatus>>(
      '/api/account/v2/billing/status',
      refresh ? { params: { refresh: 'true' } } : undefined,
    ),

  // Stripe Billing Portal — change plan, update card, or cancel. 404 if never subscribed.
  portal: () =>
    apiClient.post<ApiEnvelope<{ portal_url: string }>>('/api/account/v2/billing/portal'),

  // Cancel at period end (keeps access until current_period_end).
  cancel: () =>
    apiClient.post<ApiEnvelope<{ cancel_at_period_end: boolean; current_period_end: string | null }>>(
      '/api/account/v2/billing/cancel',
    ),
};

// ─── Referral ─────────────────────────────────────────────────────────────────

export const referralApi = {
  // Looks up a referral code before the paywall, without redeeming it, so the
  // onboarding screen can confirm it's real (and whose) before the user pays.
  validate: (code: string) =>
    apiClient.post<ApiEnvelope<ReferralValidation>>('/api/account/v2/referral/validate', { code }),

  // Redeems a previously-validated code once the user has an active subscription.
  // 400 with a clear message on invalid/self/already-redeemed.
  redeem: (code: string) =>
    apiClient.post<ApiEnvelope<ReferralRedemption>>('/api/account/v2/referral/redeem', { code }),
};

// ─── Subscriptions (cross-provider) ──────────────────────────────────────────

/**
 * The docs show the unified object at the top level of the response next to
 * `success`, while the per-provider status endpoints nest theirs under `data`.
 * Typing both shapes lets callers unwrap with `body.data ?? body` without a
 * cast, and keeps working if the backend settles on one convention later.
 */
type Enveloped<T> = ApiEnvelope<T> & Partial<T>;

export const subscriptionApi = {
  // Cross-provider truth, and the mandatory pre-purchase check: a user may hold
  // at most one active subscription across Stripe / Play / Apple, so this is
  // what decides whether a purchase flow may start at all.
  getUnifiedStatus: () =>
    apiClient.get<Enveloped<UnifiedSubscriptionStatus>>('/api/account/v2/subscription/status'),
};

// ─── Google Play Billing ─────────────────────────────────────────────────────

export const googlePlayApi = {
  // Hands a completed Play purchase to the backend, which validates the token
  // against the Play Developer API, acknowledges it (Google auto-refunds
  // unacknowledged purchases after 3 days), stores the entitlement, and returns
  // the unified status. The token is the whole request — everything else is
  // read from Google, so the client cannot influence what gets granted.
  // Idempotent: re-sending the same token is safe and expected on retry.
  // 409 { code: 'subscription_already_active' } means active on ANOTHER provider.
  verify: (purchaseToken: string) =>
    apiClient.post<Enveloped<UnifiedSubscriptionStatus>>(
      '/api/account/v2/google-play/verify',
      { purchase_token: purchaseToken },
    ),

  // refresh=true re-queries Google (subject to a short server-side cooldown).
  getStatus: (refresh = false) =>
    apiClient.get<Enveloped<GooglePlayStatus>>(
      '/api/account/v2/google-play/status',
      refresh ? { params: { refresh: 'true' } } : undefined,
    ),

  // The backend's Play product_id → plan key/tier mapping.
  getPlans: () =>
    apiClient.get<Enveloped<{ plans: GooglePlayPlan[] }>>('/api/account/v2/google-play/plans'),
};

// ─── Apple App Store ─────────────────────────────────────────────────────────

export const appleApi = {
  // Hands a completed StoreKit 2 purchase to the backend, which re-verifies the
  // signed transaction against Apple directly and returns the unified status.
  // Same contract as googlePlayApi.verify: idempotent, and a 409
  // { code: 'subscription_already_active' } means active on ANOTHER provider.
  verify: (payload: AppleVerifyPayload) =>
    apiClient.post<Enveloped<UnifiedSubscriptionStatus>>(
      '/api/account/v2/apple/verify',
      payload,
    ),
};

import apiClient from './client';
import type {
  ApiEnvelope,
  User,
  WorkDetails,
  WeatherData,
  SpotifyListeningData,
  NotificationReveal,
  NotificationHistoryItem,
  NotificationPreferences,
  SubscriptionStatus,
  CheckoutSession,
  IapVerifyPayload,
  CouponInfo,
  BillingPlansCatalogue,
  CheckinTimer,
  CheckinRoutine,
  CheckinPriority,
  CheckinStatus,
} from '../types/api';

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
    apiClient.get<ApiEnvelope<{ user: User }>>('/api/account/v1/profile/information'),

  getChatHistory: () =>
    apiClient.get<{ success: boolean; count: number; data: { chats: ChatSession[] } }>(
      '/api/account/v1/user/chat/history',
    ),

  setup: (payload: SetupPayload) =>
    apiClient.put<ApiEnvelope>('/api/account/v1/user/setup', payload),

  updateProfile: (payload: UpdateProfilePayload) =>
    apiClient.put<ApiEnvelope<{ user: User }>>('/api/account/v1/update/profile/information', payload),

  changePassword: (payload: ChangePasswordPayload) =>
    apiClient.post<ApiEnvelope>('/api/account/v1/account/change-password', payload),

  // Permanently deletes the authenticated user's own account (hard delete + cascade).
  // Password-backed accounts re-confirm with their password; OAuth-only accounts
  // send {confirm: true} instead. DELETE with a JSON body needs `data`, not `params`.
  // Pass skipAuthHandler for best-effort/background calls (see authSlice.ts's
  // finishPendingDeletion) where a 401 shouldn't trigger the global sign-out.
  deleteSelf: (payload: { password: string } | { confirm: true }, skipAuthHandler = false) =>
    apiClient.delete<ApiEnvelope>('/api/account/v1/account/delete', { data: payload, skipAuthHandler }),
};

// ─── Google Health ─────────────────────────────────────────────────────────────

export const googleHealthApi = {
  getAuthUrl: (redirectUri: string) =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>(
      '/api/account/v1/connect/google/health/initiate',
      { params: { redirect_uri: redirectUri } },
    ),

    //https://server.reviel.app/api/account/v1/integrations

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v1/connect/google/health/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v1/connect/google/health/disconnect'),

  getHRV: (date: string) =>
    apiClient.get<ApiEnvelope>('/api/account/v1/connect/google/health/hrv', { params: { date } }),

  getRecentHeartRate: (hours?: number) =>
    apiClient.get<ApiEnvelope>(
      '/api/account/v1/connect/google/health/heart-rate/recent',
      hours !== undefined ? { params: { hours } } : undefined,
    ),

  getSteps: (days?: number) =>
    apiClient.get<ApiEnvelope>('/api/account/v1/connect/google/health/steps', days !== undefined ? { params: { days } } : undefined),

  getSleep: (days?: number) =>
    apiClient.get<ApiEnvelope>('/api/account/v1/connect/google/health/sleep', days !== undefined ? { params: { days } } : undefined),
};

// ─── Spotify ──────────────────────────────────────────────────────────────────

export const spotifyApi = {
  initiate: () =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>('/api/account/v1/connect/spotify/initiate'),

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v1/connect/spotify/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v1/connect/spotify/disconnect'),

  getListeningData: () =>
    apiClient.get<ApiEnvelope<SpotifyListeningData>>('/api/account/v1/connect/spotify/listening'),
};

// ─── Google Calendar ──────────────────────────────────────────────────────────

export const calendarApi = {
  getAuthUrl: (redirectUri: string) =>
    apiClient.get<ApiEnvelope<{ auth_url: string }>>(
      '/api/account/v1/connect/google/calendar/initiate',
      { params: { redirect_uri: redirectUri } },
    ),

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v1/connect/google/calendar/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v1/connect/google/calendar/disconnect'),

  getMeetings: (start_date: string, end_date: string) =>
    apiClient.get<ApiEnvelope>('/api/account/v1/connect/google/calendar/meetings', {
      params: { start_date, end_date },
    }),

  getMeetingDensity: (date: string) =>
    apiClient.get<ApiEnvelope>('/api/account/v1/connect/google/calendar/meeting-density', {
      params: { date },
    }),

  saveWorkDetails: (payload: WorkDetails) =>
    apiClient.post<ApiEnvelope>('/api/account/v1/connect/google/calendar/work-details', payload),

  getWorkDetails: () =>
    apiClient.get<ApiEnvelope<{ work_details: WorkDetails }>>('/api/account/v1/connect/google/calendar/work-details'),

  getAfterHours: (start_date: string, end_date: string) =>
    apiClient.get<ApiEnvelope>('/api/account/v1/connect/google/calendar/after-hours', {
      params: { start_date, end_date },
    }),
};

// ─── iTunes ───────────────────────────────────────────────────────────────────

export const itunesApi = {
  getDeveloperToken: () =>
    apiClient.get<ApiEnvelope<{ developer_token: string }>>('/api/account/v1/connect/itunes/developer-token'),

  connect: (user_token: string) =>
    apiClient.post<ApiEnvelope>('/api/account/v1/connect/itunes/connect', { user_token }),

  getStatus: () =>
    apiClient.get<ApiEnvelope<{ is_connected: boolean }>>('/api/account/v1/connect/itunes/status'),

  disconnect: () =>
    apiClient.delete<ApiEnvelope>('/api/account/v1/connect/itunes/disconnect'),
};

// ─── Weather ──────────────────────────────────────────────────────────────────

export const weatherApi = {
  getCurrent: (lat: number, lon: number) =>
    apiClient.get<ApiEnvelope<WeatherData>>('/api/account/v1/weather/current', { params: { lat, lon } }),

  getCached: () =>
    apiClient.get<ApiEnvelope<WeatherData>>('/api/account/v1/weather/cached'),
};

// ─── Notifications ────────────────────────────────────────────────────────────

export const notificationsApi = {
  registerPushToken: (push_token: string) =>
    apiClient.post<ApiEnvelope>('/api/notifications/v1/register', { push_token }),

  fetchReveal: (ref_id: string) =>
    apiClient.get<ApiEnvelope<NotificationReveal>>(`/api/notifications/v1/${ref_id}`),

  getHistory: () =>
    apiClient.get<ApiEnvelope<{ notifications: NotificationHistoryItem[]; count: number }>>(
      '/api/notifications/v1/history',
    ),

  getSettings: () =>
    apiClient.get<ApiEnvelope<NotificationPreferences>>('/api/notifications/v1/settings'),

  updateSettings: (prefs: Partial<NotificationPreferences>) =>
    apiClient.patch<ApiEnvelope<NotificationPreferences>>('/api/notifications/v1/settings', prefs),

  trigger: (
    event: 'onboarding_complete' | 'integration_connected' | 'integration_disconnected',
    integration?: 'calendar' | 'health' | 'spotify',
  ) =>
    apiClient.post<ApiEnvelope<{ sent: boolean }>>(
      '/api/notifications/v1/trigger',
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
    apiClient.post<ApiEnvelope>('/api/account/v1/screen-time', payload),

  get: (days?: number) =>
    apiClient.get<ApiEnvelope>('/api/account/v1/screen-time', days !== undefined ? { params: { days } } : undefined),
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
    apiClient.post<ApiEnvelope<CheckinTimer>>('/api/account/v1/checkin/timer', payload),

  update: (payload: { timer_id: string } & Partial<CheckinTimerPayload>) =>
    apiClient.put<ApiEnvelope<CheckinTimer>>('/api/account/v1/checkin/update/timer', payload),

  list: (includeDeleted = false) =>
    apiClient.get<ApiEnvelope<{ checkin_timer: CheckinTimer[] }>>(
      '/api/account/v1/checkin/get/timer',
      includeDeleted ? { params: { include_deleted: 'true' } } : undefined,
    ),

  remove: (timerId: string) =>
    apiClient.delete<ApiEnvelope>('/api/account/v1/checkin/delete/timer', { data: { timer_id: timerId } }),
};

// ─── Billing ────────────────────────────────────────────────────────────────

export const billingApi = {
  // Live, env-driven plan catalogue (includes "free" + every configured paid
  // plan) — source of truth for plan keys/prices instead of hardcoding them.
  getPlans: () =>
    apiClient.get<ApiEnvelope<BillingPlansCatalogue>>('/api/account/v1/billing/plans'),

  // Creates a Stripe Checkout session for a NEW subscription. Returns a hosted
  // checkout_url to open. 409 if the user already has an active subscription.
  // Pass `coupon` to apply a validated coupon code to the new subscription.
  subscribe: (plan: string, coupon?: string) =>
    apiClient.post<ApiEnvelope<CheckoutSession>>(
      '/api/account/v1/billing/subscribe',
      coupon ? { plan, coupon } : { plan },
    ),

  // Looks up a coupon code against Stripe without redeeming it, so the UI can
  // show its discount before the user commits to checkout.
  validateCoupon: (code: string) =>
    apiClient.post<ApiEnvelope<CouponInfo>>('/api/account/v1/billing/coupon/validate', { code }),

  // Hands a completed App Store / Play Store transaction to the backend, which
  // validates it against Apple/Google and writes the entitlement. Replaces the
  // old Apple Pay / Google Pay payment-sheet call: store subscriptions never
  // touch Stripe, so this is the only way the server learns about them.
  // Returns the freshly-written status; 402 when the store rejects the receipt.
  verifyIapPurchase: (payload: IapVerifyPayload) =>
    apiClient.post<ApiEnvelope<SubscriptionStatus>>('/api/account/v1/billing/iap/verify', payload),

  // refresh=true re-syncs from Stripe (use right after returning from checkout/portal).
  getStatus: (refresh = false) =>
    apiClient.get<ApiEnvelope<SubscriptionStatus>>(
      '/api/account/v1/billing/status',
      refresh ? { params: { refresh: 'true' } } : undefined,
    ),

  // Stripe Billing Portal — change plan, update card, or cancel. 404 if never subscribed.
  portal: () =>
    apiClient.post<ApiEnvelope<{ portal_url: string }>>('/api/account/v1/billing/portal'),

  // Cancel at period end (keeps access until current_period_end).
  cancel: () =>
    apiClient.post<ApiEnvelope<{ cancel_at_period_end: boolean; current_period_end: string | null }>>(
      '/api/account/v1/billing/cancel',
    ),
};

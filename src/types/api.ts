// ─── User ─────────────────────────────────────────────────────────────────────

export interface User {
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: 'guest' | 'user' | 'admin';
  status: 'pending' | 'active' | 'suspended';
  last_login?: string;
  phone?: string;
  created_at?: string;
  updated_at?: string;
  meta_data?: {
    completed_resources?: string[];
    user_registration_stat?: Record<string, unknown>;
    /** The person the user chose during onboarding as their go-to for Reach Out. */
    reach_out_contact?: ReachOutContact;
    connected_integrations?: ConnectedIntegrationsMeta;
    notification_prefs?: NotificationPrefsMeta;
    [key: string]: unknown;
  };
}

/** A saved "reach out" person. Phone may be empty when typed by hand. */
export interface ReachOutContact {
  name: string;
  phone: string;
}

/** Mirrors integrationsSlice's connect/disconnect state server-side, kept in meta_data. */
export interface ConnectedIntegrationsMeta {
  health?: { connected: boolean; source?: 'api' | 'health_connect' | 'healthkit' | null };
  calendar?: { connected: boolean };
  spotify?: { connected: boolean };
  itunes?: { connected: boolean };
  screen_time?: { connected: boolean };
}

/** Toggle state for feature-level notification switches, kept in meta_data (there is
 * no dedicated backend endpoint for these — see NotificationPreferences below, which
 * is keyed by a different, category-based enum). */
export interface NotificationPrefsMeta {
  weekly_report?: boolean;
  breathing_reminders?: boolean;
}

// ─── Common API envelope ──────────────────────────────────────────────────────

export interface ApiEnvelope<T = undefined> {
  success: boolean;
  message: string;
  data?: T;
}

// ─── Billing ──────────────────────────────────────────────────────────────────

export type SubscriptionPlan = 'free' | 'elite' | 'elite_plus';

export interface SubscriptionStatus {
  plan: SubscriptionPlan;
  tier: number;                       // 0 free, 1 elite, 2 elite_plus
  status: string;                     // trialing | active | past_due | canceled | none
  is_active: boolean;                 // true while the paid plan grants access
  cancel_at_period_end: boolean;
  current_period_end: string | null;  // ISO
  trial_end: string | null;           // ISO
}

export interface CheckoutSession {
  checkout_url: string;
  session_id: string;
}

/**
 * Body of POST /billing/iap/verify — one completed App Store / Play Store
 * transaction, handed to the backend so it can validate the receipt with Apple
 * or Google and write the entitlement. The client never grants access itself.
 */
export interface IapVerifyPayload {
  platform: 'ios' | 'android';
  /** Backend plan key the purchased SKU maps to (see src/constants/iap.ts). */
  plan: string;
  /** Store product ID that was actually purchased. */
  product_id: string;
  /** iOS: the StoreKit 2 JWS. Android: the Play purchaseToken. */
  purchase_token: string;
  /** iOS: StoreKit transaction ID. Android: the order ID, when present. */
  transaction_id?: string;
  /** Android only — Play's validation API is scoped by package name. */
  package_name?: string;
}

export interface CouponInfo {
  code: string;
  couponId: string | null;
  name: string | null;
  amountOff: number | null;
  amountOffDisplay: string | null;
  percentOff: number | null;
  currency: string | null;
  duration: string | null;
  durationInMonths: number | null;
  valid?: boolean;
}

/** One entry from GET /billing/plans — the live, env-driven plan catalogue (includes "free"). */
export interface BillingPlan {
  key: string;
  name: string;
  tier: number;
  price_id: string | null;
  price: {
    cents: number;
    amount: number;
    currency: string;
    interval: string | null;
    interval_count?: number;
  };
  trial_days: number;
}

export interface BillingPlansCatalogue {
  currency: string;
  trial_days: number;
  plans: BillingPlan[];
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface LoginData {
  token: string;
  session_id: string;
  expires_in: number;
  user: User;
}

export interface RegisterData {
  user: User;
  verification: {
    email_sent: boolean;
    sms_sent: boolean;
    dev_email_token: string;
  };
}

export interface VerifyData {
  user: User;
  token?: string;
}

// ─── Integrations ─────────────────────────────────────────────────────────────

export interface ConnectionStatus {
  connected: boolean;
}

export interface HRVData {
  date: string;
  value: number;
  [key: string]: unknown;
}

export interface DailySteps {
  date: string;
  steps: number;
}

export interface StepsData {
  days: number;
  total_steps: number;
  daily: DailySteps[];
}

export interface SleepStageMinutes {
  awake: number;
  sleep: number;
  out_of_bed: number;
  light: number;
  deep: number;
  rem: number;
}

export interface SleepData {
  days: number;
  total_sleep_minutes: number;
  stage_minutes: SleepStageMinutes;
  segments_count: number;
  sources_found: number;
}

export interface HeartRateReading {
  time: string;
  bpm: number;
  [key: string]: unknown;
}

export interface HeartRateData {
  readings: HeartRateReading[];
  [key: string]: unknown;
}

export interface Meeting {
  id: string;
  summary: string;
  start: string;
  end: string;
  is_all_day: boolean;
  meeting_day?: string;
  meeting_time?: string;
  reason?: string;
}

export interface WorkDetails {
  work_start: string;
  work_end: string;
  timezone: string;
}

export interface MeetingDensity {
  date: string;
  total_meeting_count: number;
  total_duration_minutes: number;
  after_hours_meeting_count: number;
  after_hours_duration_minutes: number;
  hourly_meeting_counts: Record<string, number>;
}

export interface WeatherData {
  day: {
    date: string;
    is_daytime: boolean;
    weekday: string;
  };
  location: {
    latitude: number;
    longitude: number;
    timezone: string;
  };
  observed_at: string;
  weather: {
    cloud_cover_percent: number;
    condition: string;
    condition_type: 'CLEAR' | 'CLOUDY' | 'RAIN' | 'SNOW' | 'STORM' | 'FOG' | string;
    feels_like_celsius: number;
    humidity_percent: number;
    temperature_celsius: number;
    uv_index: number;
    visibility_km: number;
    wind_speed_kph: number;
  };
}

// ─── Spotify ──────────────────────────────────────────────────────────────────

export interface SpotifyTrack {
  id: string;
  name: string;
  artist: string;
  album?: string;
  played_at?: string;
}

export interface SpotifyArtist {
  id: string;
  name: string;
  genres?: string[];
}

export interface SpotifyListeningData {
  recently_played: SpotifyTrack[];
  top_tracks: SpotifyTrack[];
  top_artists: SpotifyArtist[];
}

// ─── Intelligence ─────────────────────────────────────────────────────────────

export type IntelligenceStateValue = 'NEUTRAL' | 'SUPPORT' | 'CONTAINMENT' | 'CRISIS';

export interface IntelligenceResponse {
  request: string;
  state: IntelligenceStateValue;
  scores: {
    dysregulation: number;
    dependency_risk: number;
    crisis: number;
  };
  message: string;
  function: string;
  payload?: {
    type?: string;
    duration?: string;
  };
  options?: string[];
}

export interface CompletionStatus {
  completed: boolean;
  data?: unknown;
}

// ─── Notifications ────────────────────────────────────────────────────────────

export type NotificationCategory = 'behavioral' | 'calendar' | 'signal' | 'pattern' | 'inapp' | 'crisis';

export interface NotificationReveal {
  ref_id: string;
  category: NotificationCategory;
  reveal: string;
  is_crisis: boolean;
  fired_at: string | null;
  expires_at: string | null;
}

export interface NotificationHistoryItem {
  ref_id: string;
  category: NotificationCategory;
  lock_screen_line: string;
  is_read: boolean;
  is_crisis: boolean;
  fired_at: string | null;
  expires_at: string | null;
}

// ─── Check-in timers ──────────────────────────────────────────────────────────

export type CheckinRoutine = 'daily' | 'weekly' | 'monthly';
export type CheckinPriority = 'Urgent' | 'Important' | 'Mild';
/** "snooze" is set by the backend's hourly evaluator, never by the client. */
export type CheckinStatus = 'active' | 'snooze' | 'cancelled' | 'deleted';

/** One configured check-in time (max 6 active per user). Time is a 12-hour
 * clock label like "9 AM" or "11 PM" — no minutes, validated server-side. */
export interface CheckinTimer {
  timer_id: string;
  time: string;
  routine: CheckinRoutine;
  priority: CheckinPriority;
  status: CheckinStatus;
  created_at: string;
  last_fired_at: string | null;
}

// ─── Weekly reflection ────────────────────────────────────────────────────────

export type WeeklyReflectionDayName =
  'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';

export type WeeklyReflectionEnergyLevel =
  'Drained' | 'Low' | 'Getting by' | 'Neutral' | 'Fully Charged';

export type WeeklyReflectionOutcome = 'helped' | 'did_not_help' | 'unclear';

export interface WeeklyReflectionDay {
  day: WeeklyReflectionDayName;
  date: string;
  available: boolean;
  emotional_report: string;
  energy_level: WeeklyReflectionEnergyLevel | null;
  coping_techniques: { technique: string; outcome: WeeklyReflectionOutcome }[];
  reach_outs: { name: string; relationship: string; outcome: WeeklyReflectionOutcome }[];
}

/** One of the week's top (up to 3) regulation techniques, aggregated server-side. */
export interface WeeklyReflectionRegulator {
  technique: string;
  label: string;
  sessions: number;
  helped_percentage: number | null;
}

/** A person the user reached out to during the week, deduplicated server-side. */
export interface WeeklyReflectionReachOut {
  name: string;
  relationship: string;
  times: number;
  days: string[];
}

export interface WeeklyReflection {
  user_id: string | null;
  week_start: string;
  week_end: string;
  days: WeeklyReflectionDay[];
  top_regulators: WeeklyReflectionRegulator[];
  reach_outs: WeeklyReflectionReachOut[];
}

export type NotificationPreferences = Record<NotificationCategory, boolean>;

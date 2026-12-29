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
    /** First-run tour seen. On the account rather than the device so it follows
     * the user to a new phone, and isn't skipped for a second account signing
     * in on a phone where someone else already saw it. */
    tour_completed?: boolean;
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
  calendar?: { connected: boolean; sources?: ('api' | 'apple_calendar' | 'outlook_calendar')[] };
  spotify?: { connected: boolean };
  itunes?: { connected: boolean };
  youtube_music?: { connected: boolean };
  screen_time?: { connected: boolean };
}

/** Toggle state for feature-level notification switches, kept in meta_data (there is
 * no dedicated backend endpoint for these — see NotificationPreferences below, which
 * is keyed by a different, category-based enum). */
export interface NotificationPrefsMeta {
  weekly_report?: boolean;
  breathing_reminders?: boolean;
  screen_time_alerts?: boolean;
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

// ─── Subscriptions: unified (cross-provider) ─────────────────────────────────

/**
 * The Google Play block of the unified status. Every field is optional because
 * a provider the user has never used comes back as `{}`, and the unified
 * endpoint returns a thinner block (`plan_key`, `is_active`) than
 * GET /google-play/status does.
 */
export interface GooglePlayBlock {
  /** Backend plan key. The unified endpoint names it `plan_key`; the dedicated
   *  Google Play status endpoint names the same thing `plan`. */
  plan_key?: string;
  plan?: string;
  plan_name?: string;
  tier?: number;
  is_active?: boolean;
  subscription_state?: string;
  expiry_time?: string | null;
  start_time?: string | null;
  auto_renew_enabled?: boolean;
  product_id?: string;
  purchase_token?: string;
  acknowledgement_state?: string;
}

/**
 * GET /api/account/v2/subscription/status — the cross-provider truth, and the
 * gate every purchase entry point must check first.
 *
 * A user may hold at most one active subscription across all providers, so
 * `subscription_status` is the single boolean that decides whether to offer a
 * purchase at all. Starting a flow anyway earns a 409 from the backend.
 */
export interface UnifiedSubscriptionStatus {
  /** Stripe detail. Deliberately untyped — the app reads Stripe through
   *  SubscriptionStatus and only needs `is_active` from here. */
  stripe?: Record<string, unknown>;
  googlePlay?: GooglePlayBlock;
  applePay?: AppStoreBlock;
  /** True when the user is active on *any* provider. */
  subscription_status: boolean;
}

/**
 * The Apple App Store block of the unified status, mirroring GooglePlayBlock's
 * shape (per the backend's /apple/verify contract: "same shape as
 * /google-play/verify"). Every field optional for the same reason — a user
 * who's never bought on this provider gets back `{}`.
 */
export interface AppStoreBlock {
  plan_key?: string;
  plan?: string;
  plan_name?: string;
  tier?: number;
  is_active?: boolean;
  subscription_state?: string;
  expiry_time?: string | null;
  start_time?: string | null;
  auto_renew_enabled?: boolean;
  product_id?: string;
  /** StoreKit 2's original transaction identifier — Apple's analogue of Play's purchase_token. */
  original_transaction_id?: string;
}

// ─── Subscriptions: Google Play ──────────────────────────────────────────────

/** GET /api/account/v2/google-play/status — the full Play-side entitlement. */
export interface GooglePlayStatus {
  provider: 'google_play';
  plan: string;
  plan_name: string;
  tier: number;
  is_active: boolean;
  /** Play's own state, e.g. SUBSCRIPTION_STATE_ACTIVE / _IN_GRACE_PERIOD. */
  subscription_state: string;
  expiry_time: string | null;
  start_time: string | null;
  auto_renew_enabled: boolean;
  product_id: string;
  purchase_token: string;
  acknowledgement_state: string;
}

/**
 * One entry from GET /api/account/v2/google-play/plans — the backend's mapping
 * of Play product IDs to plan keys and tiers.
 *
 * Note this keys a plan on `product_id` alone, which cannot distinguish two
 * base plans inside one Play subscription. See src/constants/iap.ts.
 */
export interface GooglePlayPlan {
  key: string;
  name: string;
  tier: number;
  product_id: string;
}

/**
 * Body of POST /api/account/v2/google-play/verify. The token is the entire
 * request — the backend re-reads product, plan, expiry and renewal state from
 * the Play Developer API, so nothing the client could claim is trusted or even
 * accepted. It also acknowledges the purchase server-side, which is what stops
 * Google auto-refunding it after three days.
 */
export interface GooglePlayVerifyPayload {
  purchase_token: string;
}

/**
 * Body of POST /api/account/v2/apple/verify. `jws_representation` is expo-iap's
 * `purchase.purchaseToken` on iOS (the signed StoreKit 2 transaction) — the
 * backend re-verifies it against Apple directly, so nothing else the client
 * could send would be trusted. `transaction_id` is accepted as a fallback when
 * the JWS isn't available.
 */
export interface AppleVerifyPayload {
  jws_representation?: string;
  transaction_id?: string;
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

// ─── Referral ─────────────────────────────────────────────────────────────────

/** Response data of POST /referral/validate — checked before the paywall, without redeeming it. */
export interface ReferralValidation {
  valid: boolean;
  partnerName: string | null;
  partnerId: string | null;
}

/** Response data of POST /referral/redeem — called once the user has an active subscription. */
export interface ReferralRedemption {
  partnerName: string;
  referralId: string;
  status: string;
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

/** One night of sleep, keyed by the local date you woke up on. */
export interface SleepDay {
  date: string;
  total_minutes: number;
  stage_minutes: SleepStageMinutes;
}

/** A day's resting heart rate as reported by the health platform (local date). */
export interface RestingHRDay {
  date: string;
  bpm: number;
}

/**
 * A previous day's steps at the same clock time as "now" (`by_now`) next to its
 * full-day total — lets Patterns compare today against *your own* usual pace
 * instead of a linear guess.
 */
export interface StepDayCurve {
  date: string;
  by_now: number;
  total: number;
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

// Proposed shape for GET /api/account/v2/connect/spotify/playlists — not yet
// built on the backend. See src/api/account.ts's spotifyApi.getPlaylists.
export interface SpotifyPlaylist {
  id: string;
  name: string;
  description?: string;
  image_url?: string;
  tracks_count: number;
  uri: string;
}

// ─── Apple Music (iTunes) ──────────────────────────────────────────────────────

// Best-effort shape for GET /api/account/v2/connect/itunes/listening — not yet
// confirmed against a real response (unlike Spotify's, which was verified live
// on-device). Mirrors Spotify's track/artist shape since both ultimately come
// from this same backend's conventions.
export interface AppleMusicTrack {
  track: string;
  artists: string[];
  played_at?: string;
}

export interface AppleMusicListeningData {
  recently_played: AppleMusicTrack[];
  heavy_rotation: AppleMusicTrack[];
}

// ─── Presence ─────────────────────────────────────────────────────────────────

/** Signal ids the backend recognizes and composes. Anything else is still
 * stored in the raw 3-day device buffer, but never makes it into `latest`. */
export type PresenceSignalId =
  // composed into the `integrations` store
  | 'hrv' | 'hr' | 'sleep' | 'steps' | 'weather' | 'meetings' | 'spotify' | 'spotify2'
  // composed into the `profile` store
  | 'screentime' | 'latenight' | 'doomscroll' | 'doomscrolltime' | 'afterhours';

/** One reading in a check-in snapshot. `value` is deliberately loose — the
 * backend passes it through verbatim (number, boolean, string or object,
 * depending on the signal). */
export interface PresenceSignal {
  id: PresenceSignalId;
  label?: string;
  value: unknown;
  unit?: string;
  /** Whether the device considers this signal's source connected. */
  connected?: boolean;
}

/** A meeting as sent up with a check-in — the app's own list, not Google's. */
export interface PresenceMeeting {
  id: string;
  title: string;
  start: string;
  after_hours: boolean;
}

/** Body of POST /save/presence. `captured_at` is the only required field. */
export interface PresenceCheckInPayload {
  /** ISO-8601. Drives the rolling 3-day window. */
  captured_at: string;
  /** Free-form label, e.g. "hourly". Stored as-is. */
  interval?: string;
  /** Free-form label, e.g. "background_check_in". Stored as-is. */
  source?: string;
  screen?: {
    signals?: PresenceSignal[];
    today_meetings?: PresenceMeeting[];
    work_details?: WorkDetails;
  };
}

/** Response of POST /save/presence. */
export interface PresenceSaveResult {
  /** The snapshot as stored, plus the server-added `recorded_at`. */
  saved: PresenceCheckInPayload & { recorded_at: string };
  /** Snapshots now in the rolling 3-day device buffer. */
  count: number;
}

/** Every composed signal carries its origin, so the UI never has to guess
 * whether a value came from Google or from this device. */
export type PresenceSource = 'google' | 'device';

export interface PresenceComposedField<T = unknown> {
  value: T | null;
  unit: string | null;
  source: PresenceSource;
  connected: boolean;
}

/** The `integrations` half of a composed snapshot. */
export interface PresenceIntegrationsSnapshot {
  captured_at: string;
  hrv:      PresenceComposedField<number>;
  hr:       PresenceComposedField<number>;
  sleep:    PresenceComposedField<number>;
  steps:    PresenceComposedField<number>;
  weather:  PresenceComposedField<Record<string, unknown>>;
  meetings: PresenceComposedField;
  spotify:  PresenceComposedField;
  spotify2: PresenceComposedField;
  /** List wrapper — carries a source tag but no unit/connected. */
  today_meetings: { value: PresenceMeeting[]; source: PresenceSource };
}

/** The `profile` half of a composed snapshot. These only ever come from the device. */
export interface PresenceProfileSnapshot {
  captured_at: string;
  screentime:     PresenceComposedField<number>;
  latenight:      PresenceComposedField<number>;
  doomscroll:     PresenceComposedField<boolean>;
  doomscrolltime: PresenceComposedField<number>;
  afterhours:     PresenceComposedField<boolean>;
  /** Object wrapper — carries a source tag but no unit/connected. */
  work_details: { value: WorkDetails | null; source: PresenceSource };
}

export interface PresenceStore<T> {
  /** Composed snapshots, oldest → newest, ≤ 3 days. */
  history: T[];
  /** Most recent composed snapshot — null if never composed. */
  latest: T | null;
  updated_at: string | null;
}

/** Response of GET /retrieve/presence — both stores merged back together. */
export interface MergedPresence {
  integrations: PresenceStore<PresenceIntegrationsSnapshot>;
  profile: PresenceStore<PresenceProfileSnapshot>;
  /** Always 3. */
  window_days: number;
}

// ─── Intelligence ─────────────────────────────────────────────────────────────

export type IntelligenceStateValue = 'NEUTRAL' | 'SUPPORT' | 'CONTAINMENT' | 'CRISIS';

// ─── Reviel's voice (spoken replies) ─────────────────────────────────────────

export interface VoiceOption {
  id: string;
  name: string;
  description: string;
}

export interface VoiceChoice {
  voice_id: string;
  /** Answer out loud when the person used the mic. */
  spoken_replies: boolean;
}

export interface VoiceSettings extends VoiceChoice {
  /** Off for everyone until the server turns spoken replies on. */
  enabled: boolean;
  voices: VoiceOption[];
}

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
  // Grab-bag of fields across every `function` the AI chat can return — only
  // the ones relevant to a given function are populated. The playMusic
  // fields (provider/title/artist/spotify_uri/...) are confirmed against a
  // live response with provider: 'spotify'; other providers' identifier
  // fields aren't confirmed yet (see PlayMusicPayload in lib/music/types.ts).
  payload?: {
    type?: string;
    duration?: string;
    voiceNoteId?: string;
    title?: string;
    artist?: string;
    artwork_url?: string;
    kind?: string;
    provider?: string;
    spotify_uri?: string | null;
    // planDay — day_plan.py's apply() always overwrites this with the FULL
    // saved plan doc (never a delta), so the client can replace its local
    // plan for `date` wholesale on every "planDay" response.
    action?: 'create' | 'update_status' | 'reprioritize';
    date?: string;
    advice?: string | null;
    tasks?: PlanTask[];
    offer?: PlanOffer | null;
    remind?: PlanRemind;
  };
  options?: string[];
  // Present on every chat reply unless saving the turn failed — reactions
  // are hidden on a reply with no chat_id (see submitReaction in
  // intelligenceSlice.ts and ReplyReactions in PresenceTab.tsx).
  chat_id?: string;
  crisis_support?: { show: boolean; urgency?: 'immediate_danger' | 'support' };
}

// ─── Reaction feedback (POST .../chat/reaction) ───────────────────────────────
// See "Reviel Frontend Integration: Reaction Feedback and Music" (2026-11-30).

export type ReactionValue = 'up' | 'down';

/** Mirrors meta_data.reaction on a chat history row, and the `reaction` field
 * of a successful (non-undo) POST .../chat/reaction response. */
export interface SavedReaction {
  value: ReactionValue;
  option?: string;
  sub_option?: string;
  detail?: string;
  note?: string;
  /** Informational only ("setting", etc.) — the app never acts on it. */
  outcome?: string;
  at?: string;
}

export interface SubmitReactionBody {
  chat_id: string;
  /** null undoes a previously saved reaction on this turn. */
  reaction: ReactionValue | null;
  option?: string;
  sub_option?: string;
  detail?: string;
  note?: string;
}

export interface SubmitReactionResponse {
  success: boolean;
  reaction: SavedReaction | null;
}

export interface CompletionStatus {
  completed: boolean;
  data?: unknown;
}

/**
 * Response from POST /api/intelligence/v2/reviel/onboarding — the personalized
 * reflection shown after the pre-onboarding questionnaire (OnboardingChatScreen).
 */
export interface OnboardingReflection {
  headline: string;
  reflection: string;
}

/** light_path's meaning isn't defined yet — carried through but unused for now. */
export interface OnboardingReflectionEnvelope {
  success: boolean;
  light_path: boolean;
  data: OnboardingReflection;
}

/**
 * Request body for POST /api/intelligence/v2/reviel/onboarding/insights and
 * its …/insights/answers sibling — a separate, fixed q1–q8 schema (not the
 * free-form `answers` map the /onboarding endpoint above takes). q8 has no
 * corresponding question anywhere in this app's onboarding flow, so it is
 * always sent as ''.
 */
export interface OnboardingInsightsAnswers {
  q1: string;
  q2: string[];
  q3: string[];
  q4: string[];
  q5: string[];
  q6: string;
  q6_text: string;
  q7: string;
  q8: string;
}

/** One of the 3 always-present cards from /onboarding/insights. Render as-is — don't truncate or parse. */
export interface OnboardingInsightCard {
  id: string;
  title: string;
  headline: string;
  meaning: string;
}

/**
 * Response from POST /api/intelligence/v2/reviel/wow — the "now that I've
 * heard you" reflection shown on PostOnboardingWizardScreen's first step,
 * generated from name + profession + the reflective pre-onboarding answers.
 * Flat shape (confirmed against a live response), not the {success, data}
 * envelope the sibling /v2/reviel/onboarding endpoint uses — `message` is
 * HTML (wrapped in <p> tags) and is the only field currently rendered.
 */
export interface WowReflectionResponse {
  incomplete_conversation: boolean;
  message: string;
  options: string[];
  request: string;
  scores: { crisis: number; dependency_risk: number; dysregulation: number };
  state: string;
  wow_reached: boolean;
}

// ─── Plan Your Day ──────────────────────────────────────────────────────────
// Mirrors server/v2/package/intelligence/handler/functions/day_plan.py's
// stored shape exactly (DayPlanHandler._build_task / _create / apply) — the
// client never invents fields the backend doesn't already send back.

/** `missed` is robot-owned (the reminder beat's rollover) — the model/UI may
 * only ever move a task between pending/done/skipped. */
export type PlanTaskStatus = 'pending' | 'done' | 'skipped' | 'missed';
/** Where the task came from: typed/said in chat, or pulled from `cal today:` context. */
export type PlanTaskSource = 'said' | 'calendar';
/** 'break' renders as the gold "rest" row (lunch, a named reset) instead of a task. */
export type PlanTaskKind = 'task' | 'break';

export interface PlanTask {
  task_id: string;
  task: string;
  start: string | null;
  end: string | null;
  priority: number;
  status: PlanTaskStatus;
  note?: string | null;
  source: PlanTaskSource;
  kind: PlanTaskKind;
}

export interface PlanRemindPrefs {
  lead?: 15 | 30;
  filter?: 'all' | 'big';
}

export interface PlanOfferRow {
  when: string;
  text: string;
}

/** The lighter-version nudge (P6) offered alongside a plan that's visibly overstuffed. */
export interface PlanOffer {
  summary: string;
  rows: PlanOfferRow[];
}

// Alias used on IntelligenceResponse.payload, which carries the same shape
// but under the chat function's own field names — kept distinct from
// PlanRemindPrefs (the dedicated POST /v2/plan/remind body) in case the two
// ever diverge.
export type PlanRemind = PlanRemindPrefs;

/** `GET /v2/plan/today`'s `data` — the full stored plan doc for one date, or
 * null when nothing has been planned yet. */
export interface PlanDoc {
  date: string;
  tasks: PlanTask[];
  advice?: string | null;
  offer?: PlanOffer | null;
  remind?: PlanRemindPrefs;
}

// ─── Notifications ────────────────────────────────────────────────────────────

// 'schedule' is Plan Your Day's category (upcoming-task reminders and
// end-of-day "done?" asks — see package/intelligence/handler/functions/day_plan.py's
// dispatch() calls on the backend). Routed the same generic way as every
// other non-crisis category — see NOTIFICATION_CATEGORIES in navigation/index.tsx.
export type NotificationCategory = 'behavioral' | 'calendar' | 'signal' | 'pattern' | 'inapp' | 'checkin' | 'reviel_checkin' | 'crisis' | 'schedule';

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

// ─── Reach Out voice notes (invite-someone-to-leave-a-voicenote links) ────────

export interface ReachoutLink {
  reachout_url: string;
  utilities_id: string;
  expires_at: string;
}

/**
 * Transcription timing for one chunk of a voice note. Whisper-style output —
 * present when the backend had timestamps to give us, absent (string instead)
 * when it only had plain text.
 */
export interface TranscriptionSegment {
  start: number;
  end: number;
  text: string;
}

/**
 * The backend isn't consistent about this field: plain text, a single
 * timestamped segment, or a full array of timestamped segments all occur.
 */
export type Transcription = string | TranscriptionSegment | TranscriptionSegment[] | null;

export interface ReachoutVoiceNote {
  utilities_id: string;
  status: 'pending' | 'completed';
  title: string | null;
  voicenote_url: string | null;
  transcription: Transcription;
  prompt: string | null;
  created_at: string;
  expires_at: string;
  completed_at: string | null;
}

// ─── Patterns API ─────────────────────────────────────────────────────────────

export interface PatternsRequestMeeting {
  id: string;
  summary: string;
  is_all_day: boolean;
  start: string;
  end: string;
}

export interface PatternsRequest {
  tz: string;
  sources?: { health?: string; screen_time?: string };
  metrics: {
    hrv_ms?: number | null;
    resting_hr_bpm?: number | null;
    sleep?: { total_minutes: number | null; stage_minutes: SleepStageMinutes | null } | null;
    steps?: { total: number; by_hour: number[] } | null;
    screen_time?: {
      total_minutes: number;
      late_night_minutes: number;
      by_hour_minutes: number[];
      doomscroll: {
        episodes: number;
        minutes: number;
        sessions: { start: string; end: string; minutes: number }[];
      };
    } | null;
  };
  meetings?: PatternsRequestMeeting[];
}

export type PatternsSignalLevel = 'typical' | 'high' | 'low' | 'very_high' | 'very_low' | null;
export type PatternsSignalBasis = 'personal' | 'typical' | 'none';

export interface PatternsSignal {
  id: string;
  label: string;
  unit: string;
  value: number;
  usual: number | null;
  delta?: number | null;
  delta_pct?: number | null;
  level: PatternsSignalLevel;
  basis: PatternsSignalBasis;
  n: number;
  note?: 'building_baseline' | 'too_early';
}

export interface PatternsStep {
  id: string;
  title: string;
  body: string;
  anchor?: { id: string; time: string };
  signal_ids: string[];
}

export interface PatternsData {
  overview: { headline: string; body: string; quiet: boolean };
  next_steps: { headline: string; intro: string; steps: PatternsStep[] };
  signals: PatternsSignal[];
  generated_at: string;
}

export interface PatternsSuccessResponse {
  success: true;
  data: PatternsData;
}

export interface PatternsErrorResponse {
  success: false;
  stage?: string;
  error?: string;
  message?: string;
  data?: { signals: PatternsSignal[] };
}

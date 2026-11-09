// Carries onboarding-answer fields across the signup funnel's screen hops
// (OnboardingChatScreen -> OnboardingLoading -> PostOnboardingChatScreen ->
// ReferralCode/Paywall -> PostOnboardingWowScreen -> PostOnboardingWizardScreen).
// Not part of Redux: this is throwaway, single-session data (re-derived every
// time someone goes through onboarding), so a plain module-level store avoids
// adding a reducer for something nothing else reads.

import type { BillingPlan, ReachOutContact } from '../types/api';

export interface OnboardingWizardData {
  /** Readable (not letter-coded) summary of Part One's reflective answers
   * (OnboardingChatScreen) — set there, read by PostOnboardingWowScreen to
   * build the /v2/reviel/wow request body. */
  reflectiveAnswersSummary: string;
  preferredName: string;
  /** What the person tapped on CarryWelcomeScreen, before any account exists.
   * Not read anywhere yet — kept only so a later screen can reference it. */
  carryLoads: string[];
  // Part One (OnboardingChatScreen) answers — not submitted anywhere yet;
  // kept here only so later screens can build readable summaries locally.
  cope: string[];
  copeTxt: string;
  trig: string[];
  trigTxt: string;
  wish: string[];
  show: string[];
  notice: string;
  noticeTxt: string;
  become: string;
  /** The rest of these fields are Part Two's questionnaire (work, tank/energy,
   * sleep, heaviest, hardest hours) — set by PostOnboardingChatScreen (now
   * shown before the paywall).
   * TODO(backend): payload shape for /v2/user/setup's meta_data.user_registration_stat
   * needs to be revisited for these field names — see PostOnboardingChatScreen. */
  profession: string;
  currentState: string;
  energyLevel: number;
  sleepState: string;
  heaviestOn: string[];
  heaviestNote: string;
  hardestHours: string;
  supportCircle: string[];
  reachOutContact: ReachOutContact | null;
  /** Personalized reflection from /v2/reviel/wow (its `message` field, HTML
   * tags stripped), set by PostOnboardingWowScreen once it runs after the
   * paywall, read by PostOnboardingWizardScreen's first step in place of a
   * locally-templated reflection. */
  wowMessage: string;
}

const DEFAULTS: OnboardingWizardData = {
  reflectiveAnswersSummary: '',
  preferredName: '',
  carryLoads: [],
  cope: [],
  copeTxt: '',
  trig: [],
  trigTxt: '',
  wish: [],
  show: [],
  notice: '',
  noticeTxt: '',
  become: '',
  profession: '',
  currentState: '',
  energyLevel: 50,
  sleepState: '',
  heaviestOn: [],
  heaviestNote: '',
  hardestHours: '',
  supportCircle: [],
  reachOutContact: null,
  wowMessage: '',
};

let _data: OnboardingWizardData = { ...DEFAULTS };

// Dev-only: the paywall's "Skip for now" defers its fake subscription until the
// wizard finishes, since activating it immediately would flip the root
// navigator to the app for an already-onboarded user and skip the wizard.
let _pendingDebugPlan: BillingPlan | null = null;

export function setPendingDebugPlan(plan: BillingPlan | null): void {
  _pendingDebugPlan = plan;
}

export function takePendingDebugPlan(): BillingPlan | null {
  const plan = _pendingDebugPlan;
  _pendingDebugPlan = null;
  return plan;
}

// Set when OnboardingChatScreen's finish() (end of Part One, after proof-one)
// sends someone to SignUp — read once there so it can show the "Keep your
// reading" write-up above the form. Signup reached any other way (e.g. a
// generic SignIn "create account" link) shows the plain form.
let _fromOnboarding = false;

export function markFromOnboarding(): void {
  _fromOnboarding = true;
}

export function takeFromOnboarding(): boolean {
  const fromOnboarding = _fromOnboarding;
  _fromOnboarding = false;
  return fromOnboarding;
}

// Also set by OnboardingChatScreen's finish() — separate from the flag above
// because this one has to survive longer. Email signup only creates a
// `pendingAuth` placeholder (no `token`), so RootNavigator stays on
// AuthNavigator all the way through Part Two/Paywall/Wizard, and
// takeFromOnboarding() above gets consumed immediately by SignUpChoiceScreen.
// Google/Apple sign-in sets `token` the moment it succeeds, which flips
// RootNavigator straight to SetupNavigator — whose initialRouteName this
// flag steers to OnboardingLoading (continue to Part Two) instead of its
// default YoureIn (fresh restart). Read once, by SetupNavigator itself.
let _partOneJustFinished = false;

export function markPartOneJustFinished(): void {
  _partOneJustFinished = true;
}

export function takePartOneJustFinished(): boolean {
  const justFinished = _partOneJustFinished;
  _partOneJustFinished = false;
  return justFinished;
}

// Also set by OnboardingChatScreen's finish(). Unlike the two flags above,
// this one is read (not consumed) by every screen in the SignUpChoice ->
// SignUp -> VerifyEmail detour, purely for PostHog analytics tagging (see
// onboarding_signup_gate_viewed/onboarding_signup_completed) — it needs to
// still read true in VerifyEmailScreen, by which point takeFromOnboarding()
// above has already been consumed by SignUpChoiceScreen.
let _onboardingSignupInProgress = false;

export function markOnboardingSignupInProgress(): void {
  _onboardingSignupInProgress = true;
}

export function isOnboardingSignupInProgress(): boolean {
  return _onboardingSignupInProgress;
}

export function clearOnboardingSignupInProgress(): void {
  _onboardingSignupInProgress = false;
}

export function setOnboardingWizardData(data: Partial<OnboardingWizardData>): void {
  _data = { ..._data, ...data };
}

export function getOnboardingWizardData(): OnboardingWizardData {
  return { ..._data };
}

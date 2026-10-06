// Carries onboarding-answer fields across the signup funnel's screen hops
// (OnboardingChatScreen -> ReferralCode/Paywall -> PostOnboardingChatScreen ->
// PostOnboardingWizardScreen). Not part of Redux: this is throwaway,
// single-session data (re-derived every time someone goes through onboarding),
// so a plain module-level store avoids adding a reducer for something nothing
// else reads.

import type { BillingPlan } from '../types/api';

export interface OnboardingWizardData {
  /** Readable (not letter-coded) summary of the nine reflective pre-onboarding
   * answers from OnboardingChatScreen — set there, read by
   * PostOnboardingChatScreen to build the /v2/reviel/wow request body. */
  reflectiveAnswersSummary: string;
  preferredName: string;
  profession: string;
  /** Personalized reflection from /v2/reviel/wow (its `message` field, HTML
   * tags stripped), set by PostOnboardingChatScreen once the person answers
   * name + profession, read by PostOnboardingWizardScreen's first step in
   * place of a locally-templated reflection. */
  wowMessage: string;
}

const DEFAULTS: OnboardingWizardData = {
  reflectiveAnswersSummary: '',
  preferredName: '',
  profession: '',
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

export function setOnboardingWizardData(data: Partial<OnboardingWizardData>): void {
  _data = { ..._data, ...data };
}

export function getOnboardingWizardData(): OnboardingWizardData {
  return { ..._data };
}

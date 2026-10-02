// Carries a few onboarding-answer fields from OnboardingLoadingScreen across
// ReferralCode/Paywall to PostOnboardingWizardScreen, which now runs after
// checkout completes. Not part of Redux: this is throwaway, single-session
// data (re-derived every time someone goes through onboarding), so a plain
// module-level store avoids adding a reducer for something nothing else reads.

import type { BillingPlan } from '../types/api';

export interface OnboardingWizardData {
  preferredName: string;
  profession: string;
  currentState: string;
  energyLevel: number;
}

const DEFAULTS: OnboardingWizardData = {
  preferredName: '',
  profession: '',
  currentState: '',
  energyLevel: 50,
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

export function setOnboardingWizardData(data: OnboardingWizardData): void {
  _data = { ...data };
}

export function getOnboardingWizardData(): OnboardingWizardData {
  return { ..._data };
}

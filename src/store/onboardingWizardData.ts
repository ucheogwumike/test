// Carries a few onboarding-answer fields from OnboardingLoadingScreen across
// ReferralCode/Paywall to PostOnboardingWizardScreen, which now runs after
// checkout completes. Not part of Redux: this is throwaway, single-session
// data (re-derived every time someone goes through onboarding), so a plain
// module-level store avoids adding a reducer for something nothing else reads.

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

export function setOnboardingWizardData(data: OnboardingWizardData): void {
  _data = { ...data };
}

export function getOnboardingWizardData(): OnboardingWizardData {
  return { ..._data };
}

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { NotificationCategory } from './api';

export type AuthStackParamList = {
  Welcome: undefined;
  Help: undefined;
  SignIn: undefined;
  SignUpChoice: undefined;
  SignUp: undefined;
  VerifyEmail: { email: string };
  YoureIn: undefined;
  OnboardingChat: undefined;
  // Runs right after OnboardingChatScreen's nine reflective questions, showing
  // that reflection (headline + body) while the AI priming message is sent.
  OnboardingLoading: { headline: string; reflection: string };
  // The old registration-stat questionnaire (name, profession, state, energy,
  // sleep, heaviest, hardest hours, support circle, reach-out contact), shown
  // before the paywall. Submits straight to /v2/user/setup and stashes its
  // answers via src/store/onboardingWizardData.ts for PostOnboardingWowScreen
  // to use after the paywall.
  PostOnboardingChat: undefined;
  ReferralCode: undefined;
  Paywall: undefined;
  // Runs after a successful paywall purchase or the dev skip button (first-time
  // signup only — see PaywallScreen's setupComplete guard): a brief loading
  // beat that calls /v2/reviel/wow using the answers PostOnboardingChatScreen
  // already collected (no re-asking), producing the reflection
  // PostOnboardingWizardScreen opens with.
  PostOnboardingWow: undefined;
  PostOnboardingWizard: undefined;
  ConnectSources: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token: string; userId: string };
  PatternAfterOnboarding: undefined;
};

export type AppStackParamList = {
  Home: undefined;
  NotificationReveal: { ref_id: string; category: NotificationCategory };
  NotificationHistory: undefined;
  WeeklyRecap: undefined;
};

export type WelcomeScreenProps    = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;
export type HelpScreenProps       = NativeStackScreenProps<AuthStackParamList, 'Help'>;
export type SignInScreenProps     = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;
export type SignUpChoiceScreenProps = NativeStackScreenProps<AuthStackParamList, 'SignUpChoice'>;
export type SignUpScreenProps     = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;
export type VerifyEmailScreenProps = NativeStackScreenProps<AuthStackParamList, 'VerifyEmail'>;
export type YoureInScreenProps          = NativeStackScreenProps<AuthStackParamList, 'YoureIn'>;
export type OnboardingChatScreenProps    = NativeStackScreenProps<AuthStackParamList, 'OnboardingChat'>;
export type PostOnboardingChatScreenProps = NativeStackScreenProps<AuthStackParamList, 'PostOnboardingChat'>;
export type OnboardingLoadingScreenProps = NativeStackScreenProps<AuthStackParamList, 'OnboardingLoading'>;
export type ReferralCodeScreenProps      = NativeStackScreenProps<AuthStackParamList, 'ReferralCode'>;
export type PaywallScreenProps           = NativeStackScreenProps<AuthStackParamList, 'Paywall'>;
export type PostOnboardingWowScreenProps = NativeStackScreenProps<AuthStackParamList, 'PostOnboardingWow'>;
export type PostOnboardingWizardScreenProps = NativeStackScreenProps<AuthStackParamList, 'PostOnboardingWizard'>;
export type ConnectSourcesScreenProps    = NativeStackScreenProps<AuthStackParamList, 'ConnectSources'>;
export type ForgotPasswordScreenProps    = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;
export type ResetPasswordScreenProps     = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>;
export type PatternAfterOnboardingScreenProps = NativeStackScreenProps<AuthStackParamList, 'PatternAfterOnboarding'>;
export type HomeScreenProps       = NativeStackScreenProps<AppStackParamList, 'Home'>;
export type NotificationRevealScreenProps  = NativeStackScreenProps<AppStackParamList, 'NotificationReveal'>;
export type NotificationHistoryScreenProps = NativeStackScreenProps<AppStackParamList, 'NotificationHistory'>;
export type WeeklyRecapScreenProps         = NativeStackScreenProps<AppStackParamList, 'WeeklyRecap'>;

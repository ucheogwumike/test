import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { NotificationCategory } from './api';

export type AuthStackParamList = {
  Welcome: undefined;
  SignIn: undefined;
  SignUpChoice: undefined;
  SignUp: undefined;
  VerifyEmail: { email: string };
  YoureIn: undefined;
  OnboardingChat: undefined;
  PostOnboardingChat: undefined;
  OnboardingLoading: {
    preferredName: string;
    profession: string;
    currentState: string;
    energyLevel: number;
    sleepState: string;
    heaviestOn: string[];
    hardestHours: string;
    supportCircle: string[];
  };
  ReferralCode: undefined;
  Paywall: undefined;
  // Runs after a successful paywall purchase (first-time signup only — see
  // PaywallScreen's setupComplete guard), before the user is dropped into the
  // real app. Reads its recap data from src/store/onboardingWizardData.ts
  // rather than route params, since it's reached from Paywall either way.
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
export type PostOnboardingWizardScreenProps = NativeStackScreenProps<AuthStackParamList, 'PostOnboardingWizard'>;
export type ConnectSourcesScreenProps    = NativeStackScreenProps<AuthStackParamList, 'ConnectSources'>;
export type ForgotPasswordScreenProps    = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;
export type ResetPasswordScreenProps     = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>;
export type PatternAfterOnboardingScreenProps = NativeStackScreenProps<AuthStackParamList, 'PatternAfterOnboarding'>;
export type HomeScreenProps       = NativeStackScreenProps<AppStackParamList, 'Home'>;
export type NotificationRevealScreenProps  = NativeStackScreenProps<AppStackParamList, 'NotificationReveal'>;
export type NotificationHistoryScreenProps = NativeStackScreenProps<AppStackParamList, 'NotificationHistory'>;
export type WeeklyRecapScreenProps         = NativeStackScreenProps<AppStackParamList, 'WeeklyRecap'>;

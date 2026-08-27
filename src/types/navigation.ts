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
  Paywall: undefined;
  PremiumPlans: undefined;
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
export type OnboardingLoadingScreenProps = NativeStackScreenProps<AuthStackParamList, 'OnboardingLoading'>;
export type PaywallScreenProps           = NativeStackScreenProps<AuthStackParamList, 'Paywall'>;
export type PremiumPlansScreenProps      = NativeStackScreenProps<AuthStackParamList, 'PremiumPlans'>;
export type ForgotPasswordScreenProps    = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;
export type ResetPasswordScreenProps     = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>;
export type PatternAfterOnboardingScreenProps = NativeStackScreenProps<AuthStackParamList, 'PatternAfterOnboarding'>;
export type HomeScreenProps       = NativeStackScreenProps<AppStackParamList, 'Home'>;
export type NotificationRevealScreenProps  = NativeStackScreenProps<AppStackParamList, 'NotificationReveal'>;
export type NotificationHistoryScreenProps = NativeStackScreenProps<AppStackParamList, 'NotificationHistory'>;
export type WeeklyRecapScreenProps         = NativeStackScreenProps<AppStackParamList, 'WeeklyRecap'>;

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NotificationCategory } from './api';

// The campaign feature's own internal navigation (see navigation/CampaignNavigator.tsx)
// — mirrors the Replit export's `/campaign-*` Expo Router routes.
export type CampaignStackParamList = {
  CampaignOffer: undefined;
  CampaignStory: { history?: '1'; past?: string; setup?: '1' } | undefined;
  CampaignKnows: undefined;
  CampaignBilling: undefined;
  CampaignCancel: undefined;
  CampaignShare: undefined;
  // A friend's shared-week link (`/w/<token>`) — `t` is that token.
  CampaignShareInvite: { t: string } | undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  Help: undefined;
  // Reached from WelcomeScreen's "Begin" — a pre-signup teaser (no account
  // needed to tap through it) ported from Replit's app-root CarryWelcomeScreen.
  // Its CTA continues straight into OnboardingChat — Part One runs fully
  // unauthenticated; account creation happens at the end of it (see SignUp).
  CarryWelcome: undefined;
  SignIn: undefined;
  SignUpChoice: undefined;
  // Shows the "Keep your reading" write-up above the form when reached from
  // OnboardingChatScreen's finish() (end of Part One) — see
  // onboardingWizardData.ts's markFromOnboarding/takeFromOnboarding. Reached
  // any other way (e.g. SignIn's "create account" link), it's a plain form.
  SignUp: undefined;
  VerifyEmail: { email: string };
  YoureIn: undefined;
  OnboardingChat: undefined;
  // The Part One -> Part Two transition screen. Reached unconditionally after
  // a successful signup/verification (regardless of entry point), and from
  // OnboardingChatScreen's finish().
  OnboardingLoading: undefined;
  // The old registration-stat questionnaire (name, profession, state, energy,
  // hardest hours, reach-out contact), shown before the paywall. Submits
  // straight to /v2/user/setup and stashes its answers via
  // src/store/onboardingWizardData.ts for PostOnboardingWowScreen to use
  // after the paywall. Goes straight to Paywall now — the standalone
  // ReferralCode step was dropped; a code can be entered from a link at the
  // bottom of the paywall instead (see PaywallScreen's ReferralSheet).
  PostOnboardingChat: undefined;
  Paywall: undefined;
  // Runs after a successful paywall purchase or the dev skip button (first-time
  // signup only — see PaywallScreen's setupComplete guard): a brief loading
  // beat that calls /v2/reviel/wow using the answers PostOnboardingChatScreen
  // already collected (no re-asking), producing the reflection
  // PostOnboardingWizardScreen opens with.
  PostOnboardingWow: undefined;
  // Its final step (check_in_and_notifications) is this app's one true end
  // of onboarding — confirmAuth/markSetupComplete/redeemReferralCode fire
  // there, after an embedded connect-sources step earlier in the same wizard
  // (see PostOnboardingWizardScreen.tsx).
  PostOnboardingWizard: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token: string; userId: string };
  PatternAfterOnboarding: undefined;
};

export type AppStackParamList = {
  Home: undefined;
  NotificationReveal: { ref_id: string; category: NotificationCategory };
  NotificationHistory: undefined;
  WeeklyRecap: undefined;
  Campaign: NavigatorScreenParams<CampaignStackParamList> | undefined;
};

export type WelcomeScreenProps    = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;
export type HelpScreenProps       = NativeStackScreenProps<AuthStackParamList, 'Help'>;
export type CarryWelcomeScreenProps = NativeStackScreenProps<AuthStackParamList, 'CarryWelcome'>;
export type SignInScreenProps     = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;
export type SignUpChoiceScreenProps = NativeStackScreenProps<AuthStackParamList, 'SignUpChoice'>;
export type SignUpScreenProps     = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;
export type VerifyEmailScreenProps = NativeStackScreenProps<AuthStackParamList, 'VerifyEmail'>;
export type YoureInScreenProps          = NativeStackScreenProps<AuthStackParamList, 'YoureIn'>;
export type OnboardingChatScreenProps    = NativeStackScreenProps<AuthStackParamList, 'OnboardingChat'>;
export type PostOnboardingChatScreenProps = NativeStackScreenProps<AuthStackParamList, 'PostOnboardingChat'>;
export type OnboardingLoadingScreenProps = NativeStackScreenProps<AuthStackParamList, 'OnboardingLoading'>;
export type PaywallScreenProps           = NativeStackScreenProps<AuthStackParamList, 'Paywall'>;
export type PostOnboardingWowScreenProps = NativeStackScreenProps<AuthStackParamList, 'PostOnboardingWow'>;
export type PostOnboardingWizardScreenProps = NativeStackScreenProps<AuthStackParamList, 'PostOnboardingWizard'>;
export type ForgotPasswordScreenProps    = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;
export type ResetPasswordScreenProps     = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>;
export type PatternAfterOnboardingScreenProps = NativeStackScreenProps<AuthStackParamList, 'PatternAfterOnboarding'>;
export type HomeScreenProps       = NativeStackScreenProps<AppStackParamList, 'Home'>;
export type NotificationRevealScreenProps  = NativeStackScreenProps<AppStackParamList, 'NotificationReveal'>;
export type NotificationHistoryScreenProps = NativeStackScreenProps<AppStackParamList, 'NotificationHistory'>;
export type WeeklyRecapScreenProps         = NativeStackScreenProps<AppStackParamList, 'WeeklyRecap'>;

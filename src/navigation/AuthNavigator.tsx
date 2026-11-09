import React, { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../types/navigation';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { clearPendingPasswordReset } from '../store/slices/authSlice';
import WelcomeScreen           from '../screens/auth/WelcomeScreen';
import HelpScreen              from '../screens/auth/HelpScreen';
import CarryWelcomeScreen      from '../screens/auth/CarryWelcomeScreen';
import SignInScreen            from '../screens/auth/SignInScreen';
import SignUpChoiceScreen      from '../screens/auth/SignUpChoiceScreen';
import SignUpScreen            from '../screens/auth/SignUpScreen';
import VerifyEmailScreen       from '../screens/auth/VerifyEmailScreen';
import YoureInScreen           from '../screens/auth/YoureInScreen';
import OnboardingChatScreen    from '../screens/auth/OnboardingChatScreen';
import OnboardingLoadingScreen from '../screens/auth/OnboardingLoadingScreen';
import PostOnboardingChatScreen from '../screens/auth/PostOnboardingChatScreen';
import PostOnboardingWowScreen from '../screens/auth/PostOnboardingWowScreen';
import PostOnboardingWizardScreen from '../screens/auth/PostOnboardingWizardScreen';
import ConnectSourcesScreen    from '../screens/auth/ConnectSourcesScreen';
import ReferralCodeScreen      from '../screens/auth/ReferralCodeScreen';
import PaywallScreen           from '../screens/auth/PaywallScreen';
import ForgotPasswordScreen    from '../screens/auth/ForgotPasswordScreen';
import ResetPasswordScreen     from '../screens/auth/ResetPasswordScreen';

const Stack = createNativeStackNavigator<AuthStackParamList>();

const SCREEN_OPTIONS = {
  headerShown: false,
  contentStyle: { backgroundColor: 'transparent' },
} as const;

export default function AuthNavigator() {
  const dispatch = useAppDispatch();
  // This is the ROOT navigator's "Auth" screen navigation object (AuthNavigator
  // is itself used as a screen component — see navigation/index.tsx), not this
  // stack's own. That's what lets `navigate('Auth', {screen, params})` reach a
  // screen inside this nested stack from here.
  const navigation = useNavigation();
  const pendingPasswordReset = useAppSelector(s => s.auth.pendingPasswordReset);

  // The reset-password email link (reviel://auth/reset-password?token=…) is
  // parsed in RootNavigator before this stack necessarily exists yet, so it's
  // stashed in redux (see navigation/index.tsx) rather than navigated to
  // directly. This component stays mounted for as long as the user is
  // anywhere in the Auth stack, so it's the one place that can reliably catch
  // it regardless of which screen happens to be showing.
  useEffect(() => {
    if (!pendingPasswordReset) return;
    (navigation as any).navigate('Auth', {
      screen: 'ResetPassword',
      params: pendingPasswordReset,
    });
    dispatch(clearPendingPasswordReset());
  }, [pendingPasswordReset]);

  return (
    <Stack.Navigator screenOptions={SCREEN_OPTIONS}>
      <Stack.Screen name="Welcome"     component={WelcomeScreen} />
      <Stack.Screen name="Help"        component={HelpScreen} />
      <Stack.Screen name="CarryWelcome" component={CarryWelcomeScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="SignIn"      component={SignInScreen} />
      <Stack.Screen name="SignUpChoice" component={SignUpChoiceScreen} />
      <Stack.Screen name="SignUp"      component={SignUpScreen} />
      <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
      <Stack.Screen name="YoureIn"         component={YoureInScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="OnboardingChat"    component={OnboardingChatScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="OnboardingLoading" component={OnboardingLoadingScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="PostOnboardingChat" component={PostOnboardingChatScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="ReferralCode" component={ReferralCodeScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="Paywall"      component={PaywallScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="PostOnboardingWow" component={PostOnboardingWowScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="PostOnboardingWizard" component={PostOnboardingWizardScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="ConnectSources" component={ConnectSourcesScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="ForgotPassword"  component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword"   component={ResetPasswordScreen} />
    </Stack.Navigator>
  );
}

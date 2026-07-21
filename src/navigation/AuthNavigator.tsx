import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../types/navigation';
import WelcomeScreen           from '../screens/auth/WelcomeScreen';
import SignInScreen            from '../screens/auth/SignInScreen';
import SignUpScreen            from '../screens/auth/SignUpScreen';
import VerifyEmailScreen       from '../screens/auth/VerifyEmailScreen';
import YoureInScreen           from '../screens/auth/YoureInScreen';
import OnboardingChatScreen    from '../screens/auth/OnboardingChatScreen';
import OnboardingLoadingScreen from '../screens/auth/OnboardingLoadingScreen';
import PaywallScreen           from '../screens/auth/PaywallScreen';
import PremiumPlansScreen      from '../screens/auth/PremiumPlansScreen';
import ForgotPasswordScreen    from '../screens/auth/ForgotPasswordScreen';
import PatternAfterOnboardingScreen from '../screens/auth/PatternAfterOnboardingScreen';

const Stack = createNativeStackNavigator<AuthStackParamList>();

const SCREEN_OPTIONS = {
  headerShown: false,
  contentStyle: { backgroundColor: 'transparent' },
} as const;

export default function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={SCREEN_OPTIONS}>
      <Stack.Screen name="Welcome"     component={WelcomeScreen} />
      <Stack.Screen name="SignIn"      component={SignInScreen} />
      <Stack.Screen name="SignUp"      component={SignUpScreen} />
      <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
      <Stack.Screen name="YoureIn"         component={YoureInScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="OnboardingChat"    component={OnboardingChatScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="OnboardingLoading" component={OnboardingLoadingScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="Paywall"      component={PaywallScreen}
        options={{ gestureEnabled: false }} />
      <Stack.Screen name="PremiumPlans" component={PremiumPlansScreen} />
      <Stack.Screen name="ForgotPassword"  component={ForgotPasswordScreen} />
      <Stack.Screen name="PatternAfterOnboarding" component={PatternAfterOnboardingScreen}
        options={{ gestureEnabled: false }} />
    </Stack.Navigator>
  );
}

import React, { useEffect } from 'react';
import { Linking } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAppSelector } from '../hooks/useAppSelector';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { hydrateAuth, loginWithGoogle, checkSetup, syncIntegrationMeta } from '../store/slices/authSlice';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchSpotifyStatus,
} from '../store/slices/integrationsSlice';
import { fetchSubscriptionStatus } from '../store/slices/billingSlice';
import { useFocusMode } from '../hooks/useFocusMode';
import {
  registerForPushNotifications,
  addNotificationResponseListener,
  getLastNotificationResponse,
  NotificationTapData,
} from '../services/notifications';
import { notificationsApi } from '../api/account';
import { setPendingDeepLink } from '../store/slices/notificationsSlice';
import type { NotificationCategory } from '../types/api';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';
import YoureInScreen from '../screens/auth/YoureInScreen';
import OnboardingChatScreen from '../screens/auth/OnboardingChatScreen';
import OnboardingLoadingScreen from '../screens/auth/OnboardingLoadingScreen';
import PaywallScreen from '../screens/auth/PaywallScreen';
import PremiumPlansScreen from '../screens/auth/PremiumPlansScreen';
import PatternAfterOnboardingScreen from '../screens/auth/PatternAfterOnboardingScreen';

// Shown when a logged-in user is missing user_registration_stat
const SetupStack = createNativeStackNavigator();
function SetupNavigator() {
  return (
    <SetupStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, gestureEnabled: false }}>
      <SetupStack.Screen name="YoureIn"                  component={YoureInScreen as any} />
      <SetupStack.Screen name="OnboardingChat"           component={OnboardingChatScreen as any} />
      <SetupStack.Screen name="OnboardingLoading"        component={OnboardingLoadingScreen as any} />
      <SetupStack.Screen name="Paywall"                  component={PaywallScreen as any} />
      <SetupStack.Screen name="PremiumPlans"             component={PremiumPlansScreen as any} />
      <SetupStack.Screen name="PatternAfterOnboarding"   component={PatternAfterOnboardingScreen as any} />
    </SetupStack.Navigator>
  );
}

// Shown instead of AppNavigator when a fully-onboarded user has no active
// subscription (never subscribed, or a cancellation's period end has passed).
const SubscribeStack = createNativeStackNavigator();
function SubscribeNavigator() {
  return (
    <SubscribeStack.Navigator initialRouteName="Paywall" screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, gestureEnabled: false }}>
      <SubscribeStack.Screen name="Paywall"                  component={PaywallScreen as any} />
      <SubscribeStack.Screen name="PremiumPlans"             component={PremiumPlansScreen as any} />
      <SubscribeStack.Screen name="PatternAfterOnboarding"   component={PatternAfterOnboardingScreen as any} />
    </SubscribeStack.Navigator>
  );
}

const TransparentTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

const Root = createNativeStackNavigator();

const SCREEN_OPTIONS = {
  headerShown: false,
  contentStyle: { backgroundColor: 'transparent' },
  gestureEnabled: false,
} as const;

const NOTIFICATION_CATEGORIES = new Set<NotificationCategory>([
  'behavioral', 'calendar', 'signal', 'pattern', 'inapp', 'crisis',
]);

function parseOAuthCallback(url: string): { token?: string; sessionId?: string } | null {
  if (!url.startsWith('https://server.reviel.app/auth/bridge')) return null;
  const query = url.split('?')[1];
  if (!query) return null;
  const params: Record<string, string> = {};
  query.split('&').forEach(pair => {
    const [k, v] = pair.split('=');
    if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
  });
  if (!params.token) return null;
  return { token: params.token, sessionId: params.session_id };
}

export default function RootNavigator() {
  const dispatch = useAppDispatch();
  const { token, setupComplete, isHydrating } = useAppSelector((s) => s.auth);
  const { status: billingStatus, error: billingError } = useAppSelector((s) => s.billing);

  // Silences other apps' notifications while Reviel is foregrounded (opt-in, Android).
  useFocusMode();

  useEffect(() => {
    dispatch(hydrateAuth());
  }, []);

  // After hydration, if a token exists, check profile for setup status
  useEffect(() => {
    if (!isHydrating && token && setupComplete === null) {
      dispatch(checkSetup());
    }
  }, [isHydrating, token]);

  // Once fully onboarded, gate access to the app on an active subscription —
  // covers both "never subscribed" and "subscription lapsed after cancellation".
  useEffect(() => {
    if (token && setupComplete === true && billingStatus === null && billingError === null) {
      dispatch(fetchSubscriptionStatus());
    }
  }, [token, setupComplete, billingStatus, billingError]);

  // Register for push notifications once the user is fully authenticated
  useEffect(() => {
    if (!token || setupComplete !== true) return;
    registerForPushNotifications().then((pushToken) => {
      if (pushToken) notificationsApi.registerPushToken(pushToken).catch(() => {});
    });
  }, [token, setupComplete]);

  // Route notification taps: cold-start launch (getLastNotificationResponseAsync) plus taps
  // while running (foreground/background). Both funnel into the same redux deep-link slot,
  // which HomeScreen consumes once it's mounted (crisis -> Connect UI, else -> reveal screen).
  useEffect(() => {
    const handleTap = (data: NotificationTapData) => {
      if (!data.ref_id || !data.type || !NOTIFICATION_CATEGORIES.has(data.type as NotificationCategory)) return;
      dispatch(setPendingDeepLink({ type: data.type as NotificationCategory, ref_id: data.ref_id }));
    };

    getLastNotificationResponse().then((data) => { if (data) handleTap(data); });

    const sub = addNotificationResponseListener(handleTap);
    return () => sub.remove();
  }, []);

  // Handle OAuth deep links
  useEffect(() => {
    const parseIntegrationUrl = (url: string) => {
      const query = url.split('?')[1] ?? '';
      const params: Record<string, string> = {};
      query.split('&').forEach(pair => {
        const [k, v] = pair.split('=');
        if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
      });
      const service = params.service as 'health' | 'calendar' | 'spotify' | undefined;
      if (service === 'health')        dispatch(fetchGoogleHealthStatus());
      else if (service === 'calendar') dispatch(fetchCalendarStatus());
      else if (service === 'spotify')  dispatch(fetchSpotifyStatus());
      if (service === 'health' || service === 'calendar' || service === 'spotify') {
        notificationsApi.trigger('integration_connected', service).catch(() => {});
        dispatch(syncIntegrationMeta(
          service === 'health'
            ? { health: { connected: true, source: 'api' } }
            : { [service]: { connected: true } },
        ));
      }
    };

    const handleDeepLink = (url: string) => {
      if (url.startsWith('https://server.reviel.app/auth/bridge')) {
        const parsed = parseOAuthCallback(url);
        if (parsed?.token) {
          dispatch(loginWithGoogle({ token: parsed.token, sessionId: parsed.sessionId }));
        } else {
          // Stripe billing redirect (?to=payment/success|cancelled) — re-sync the
          // subscription so entitlement (webhook-written) is reflected app-wide.
          try {
            const to = new URL(url).searchParams.get('to') ?? '';
            if (to.startsWith('payment/')) dispatch(fetchSubscriptionStatus(true));
          } catch { /* ignore malformed url */ }
        }
      } else if (url.startsWith('reviel://integrations/callback')) {
        parseIntegrationUrl(url);
      } else if (url.startsWith('reviel://spotify/connected')) {
        dispatch(fetchSpotifyStatus());
        notificationsApi.trigger('integration_connected', 'spotify').catch(() => {});
        dispatch(syncIntegrationMeta({ spotify: { connected: true } }));
      }
    };

    // Cold-start only — handles auth + integrations when app is opened from a dead state
    Linking.getInitialURL().then(url => { if (url) handleDeepLink(url); });

    // Foreground only — integrations use Linking.openURL so they need addEventListener.
    // Auth callbacks are NOT handled here because WebBrowser.openAuthSessionAsync already
    // captures the redirect in SignInScreen — listening here too causes a double-dispatch
    // that clears the axios auth header and silently signs the user out.
    const sub = Linking.addEventListener('url', ({ url }) => handleDeepLink(url));

    return () => sub.remove();
  }, []);

  // During hydration, profile check, or the initial subscription check for a
  // fully-onboarded user, show nothing (background video already visible via AppBackground)
  if (
    isHydrating
    || (token && setupComplete === null)
    || (token && setupComplete === true && billingStatus === null && billingError === null)
  ) return null;

  return (
    <NavigationContainer theme={TransparentTheme}>
      <Root.Navigator screenOptions={SCREEN_OPTIONS}>
        {!token
          // Not logged in — auth flow (login, signup, YoureIn → OnboardingChat for new signups)
          ? <Root.Screen name="Auth" component={AuthNavigator} />
          // Logged in but registration stats missing — gate with onboarding
          : setupComplete === false
            ? <Root.Screen name="Setup" component={SetupNavigator} />
            // Fully set up but no active subscription (never subscribed, or a
            // cancellation's period end has passed) — paywall only, no app access
            : !billingStatus?.is_active
              ? <Root.Screen name="Subscribe" component={SubscribeNavigator} />
              // Fully set up and subscribed — show the app
              : <Root.Screen name="App" component={AppNavigator} />
        }
      </Root.Navigator>
    </NavigationContainer>
  );
}

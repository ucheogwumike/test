import React, { useEffect } from 'react';
import { Linking } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAppSelector } from '../hooks/useAppSelector';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { hydrateAuth, loginWithGoogle, checkSetup } from '../store/slices/authSlice';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchSpotifyStatus,
} from '../store/slices/integrationsSlice';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';
import YoureInScreen from '../screens/auth/YoureInScreen';
import OnboardingChatScreen from '../screens/auth/OnboardingChatScreen';

// Shown when a logged-in user is missing user_registration_stat
const SetupStack = createNativeStackNavigator();
function SetupNavigator() {
  return (
    <SetupStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, gestureEnabled: false }}>
      <SetupStack.Screen name="YoureIn"        component={YoureInScreen as any} />
      <SetupStack.Screen name="OnboardingChat" component={OnboardingChatScreen as any} />
    </SetupStack.Navigator>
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

function parseOAuthCallback(url: string): { token?: string; sessionId?: string } | null {
  if (!url.startsWith('reviel://auth/callback') && !url.startsWith('reviel://oauth')) return null;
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

  useEffect(() => {
    dispatch(hydrateAuth());
  }, []);

  // After hydration, if a token exists, check profile for setup status
  useEffect(() => {
    if (!isHydrating && token && setupComplete === null) {
      dispatch(checkSetup());
    }
  }, [isHydrating, token]);

  // Handle OAuth deep link — both cold-start and foreground
  useEffect(() => {
    const handleUrl = ({ url }: { url: string }) => {
      if (url.startsWith('reviel://auth/callback') || url.startsWith('reviel://oauth')) {
        const parsed = parseOAuthCallback(url);
        if (parsed?.token) {
          dispatch(loginWithGoogle({ token: parsed.token, sessionId: parsed.sessionId }));
        }
      } else if (url.startsWith('reviel://integrations/callback')) {
        const query = url.split('?')[1] ?? '';
        const params: Record<string, string> = {};
        query.split('&').forEach(pair => {
          const [k, v] = pair.split('=');
          if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
        });
        if (params.service === 'health')         dispatch(fetchGoogleHealthStatus());
        else if (params.service === 'calendar')  dispatch(fetchCalendarStatus());
        else if (params.service === 'spotify')   dispatch(fetchSpotifyStatus());
      }
    };

    const sub = Linking.addEventListener('url', handleUrl);
    Linking.getInitialURL().then(url => { if (url) handleUrl({ url }); });
    return () => sub.remove();
  }, []);

  // During hydration or profile check, show nothing (background video already visible via AppBackground)
  if (isHydrating || (token && setupComplete === null)) return null;

  return (
    <NavigationContainer theme={TransparentTheme}>
      <Root.Navigator screenOptions={SCREEN_OPTIONS}>
        {!token
          // Not logged in — auth flow (login, signup, YoureIn → OnboardingChat for new signups)
          ? <Root.Screen name="Auth" component={AuthNavigator} />
          // Logged in but registration stats missing — gate with onboarding
          : setupComplete === false
            ? <Root.Screen name="Setup" component={SetupNavigator} />
            // Fully set up — show the app
            : <Root.Screen name="App" component={AppNavigator} />
        }
      </Root.Navigator>
    </NavigationContainer>
  );
}

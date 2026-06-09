import React, { useEffect } from 'react';
import { Linking } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { useAppSelector } from '../hooks/useAppSelector';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { hydrateAuth, loginWithGoogle } from '../store/slices/authSlice';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchSpotifyStatus,
} from '../store/slices/integrationsSlice';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';

const TransparentTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

function parseOAuthCallback(url: string): { token?: string; sessionId?: string } | null {
  if (!url.startsWith('reviel://oauth')) return null;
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
  const { token, isHydrating } = useAppSelector((s) => s.auth);

  useEffect(() => {
    dispatch(hydrateAuth());
  }, []);

  // Handle OAuth deep link — both cold-start and foreground
  useEffect(() => {
    const handleUrl = ({ url }: { url: string }) => {
      if (url.startsWith('reviel://oauth')) {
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
        if (params.service === 'health')    dispatch(fetchGoogleHealthStatus());
        else if (params.service === 'calendar') dispatch(fetchCalendarStatus());
        else if (params.service === 'spotify')  dispatch(fetchSpotifyStatus());
      }
    };

    const sub = Linking.addEventListener('url', handleUrl);

    Linking.getInitialURL().then(url => {
      if (url) handleUrl({ url });
    });

    return () => sub.remove();
  }, []);

  if (isHydrating) return null;

  return (
    <NavigationContainer theme={TransparentTheme}>
      {token ? <AppNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}

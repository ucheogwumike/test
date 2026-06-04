import React from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { useAppSelector } from '../hooks/useAppSelector';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';

const TransparentTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

export default function RootNavigator() {
  const token = useAppSelector((s) => s.auth.token);

  return (
    <NavigationContainer theme={TransparentTheme}>
      {token ? <AppNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}

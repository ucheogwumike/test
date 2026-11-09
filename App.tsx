import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
} from '@expo-google-fonts/archivo';
import { CANELA_FONTS, FIGTREE_CORMORANT_FONTS, WELCOME_FONTS } from './src/constants/fonts';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { store } from './src/store';
import RootNavigator from './src/navigation';
import { AnimatedSplashScreen } from './components/AnimatedSplashScreen';
import AppBackground from './components/AppBackground';
import { initAppsFlyer } from './src/lib/appsflyer';
import { PostHogProvider } from 'posthog-react-native';
import { posthogClient, captureAppFirstOpened } from './src/lib/analytics/posthog';

export default function App() {
  const [fontsLoaded] = useFonts({
    ...CANELA_FONTS,
    ...FIGTREE_CORMORANT_FONTS,
    ...WELCOME_FONTS,
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
  });
  const [splashDone, setSplashDone] = useState(true);

  // Only on actual mount — not index.ts, which also runs on headless
  // background task launches where this component never renders.
  // Platform-specific lifecycle gating (e.g. iOS ATT/prewarming) lives in
  // appsflyer.ios.ts / appsflyer.android.ts, not here.
  useEffect(() => {
    initAppsFlyer();
    captureAppFirstOpened();
  }, []);

  if (!fontsLoaded) return null;

  const content = (
    <GestureHandlerRootView style={styles.root}>
      <Provider store={store}>
        <AppBackground />
        <SafeAreaProvider>
          <StatusBar style="light" />
          <RootNavigator />
        </SafeAreaProvider>
      </Provider>
    </GestureHandlerRootView>
  );

  // No-ops (renders children directly) when POSTHOG_API_KEY isn't configured
  // — posthogClient is null in that case, same pattern as lib/appsflyer.ts.
  // captureScreens is off: screens are tracked manually from RootNavigator's
  // NavigationContainer instead (see navigation/index.tsx), per PostHog's own
  // guidance for React Navigation v7's state shape.
  if (!posthogClient) return content;
  return (
    <PostHogProvider client={posthogClient} autocapture={{ captureScreens: false }}>
      {content}
    </PostHogProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

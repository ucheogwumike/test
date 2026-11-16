import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
import { initCustomerIO } from './src/lib/customerio';
import { Sentry } from './src/lib/sentry';

// Reassuring, generic — never render the actual error/stack to the user, and
// never let this screen itself depend on anything that could also be broken
// (fonts, store, navigation) since it renders when any of those already blew up.
function CrashFallback() {
  return (
    <View style={styles.crashFallback}>
      <Text style={styles.crashFallbackText}>Something went wrong. Please close and reopen Reviel.</Text>
    </View>
  );
}

function App() {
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
    initCustomerIO();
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
  const wrapped = !posthogClient ? content : (
    <PostHogProvider client={posthogClient} autocapture={{ captureScreens: false }}>
      {content}
    </PostHogProvider>
  );

  return (
    <Sentry.ErrorBoundary
      fallback={<CrashFallback />}
      beforeCapture={(scope) => scope.setTag('feature', 'app_crash_boundary')}
    >
      {wrapped}
    </Sentry.ErrorBoundary>
  );
}

export default Sentry.wrap(App);

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  crashFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
    paddingHorizontal: 32,
  },
  crashFallbackText: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
  },
});

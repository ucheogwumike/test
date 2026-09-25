import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
} from '@expo-google-fonts/archivo';
import { CANELA_FONTS } from './src/constants/fonts';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { store } from './src/store';
import RootNavigator from './src/navigation';
import { AnimatedSplashScreen } from './components/AnimatedSplashScreen';
import AppBackground from './components/AppBackground';
import { initAppsFlyer } from './src/lib/appsflyer';

export default function App() {
  const [fontsLoaded] = useFonts({
    ...CANELA_FONTS,
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
  });
  const [splashDone, setSplashDone] = useState(true);

  // Only on actual mount — not index.ts, which also runs on headless
  // background task launches where this component never renders.
  //
  // Gated on AppState being 'active': iOS can prewarm/launch the app into
  // memory in the background before it's actually visible. Calling the ATT
  // request during that window makes it resolve to .notDetermined with no
  // UI ever shown, and it never retries — this was flagged in App Review
  // (Guideline 2.1) as the ATT prompt being undetectable on device.
  useEffect(() => {
    if (AppState.currentState === 'active') {
      initAppsFlyer();
      return;
    }
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        initAppsFlyer();
        sub.remove();
      }
    });
    return () => sub.remove();
  }, []);

  if (!fontsLoaded) return null;

  return (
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
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

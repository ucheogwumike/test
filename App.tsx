

import { useState, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { CANELA_FONTS } from './src/constants/fonts';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { store } from './src/store';
import RootNavigator from './src/navigation';
import { AnimatedSplashScreen } from './components/AnimatedSplashScreen';
import AppBackground from './components/AppBackground'
import { initAnalytics } from './src/services/analytics';

export default function App() {
  const [fontsLoaded] = useFonts(CANELA_FONTS);
  const [splashDone, setSplashDone] = useState(true);

  useEffect(() => {
    initAnalytics();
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

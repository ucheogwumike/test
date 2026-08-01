import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { StripeProvider } from '@stripe/stripe-react-native';
import { CANELA_FONTS } from './src/constants/fonts';
import { STRIPE_PUBLISHABLE_KEY, STRIPE_MERCHANT_ID } from './src/constants';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { store } from './src/store';
import RootNavigator from './src/navigation';
import { AnimatedSplashScreen } from './components/AnimatedSplashScreen';
import AppBackground from './components/AppBackground';

export default function App() {
  const [fontsLoaded] = useFonts(CANELA_FONTS);
  const [splashDone, setSplashDone] = useState(true);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <StripeProvider publishableKey={STRIPE_PUBLISHABLE_KEY} merchantIdentifier={STRIPE_MERCHANT_ID}>
        <Provider store={store}>
          <AppBackground />
          <SafeAreaProvider>
            <StatusBar style="light" />
            <RootNavigator />
          </SafeAreaProvider>
        </Provider>
      </StripeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

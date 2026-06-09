require('dotenv').config();

module.exports = {
  expo: {
    name: 'reviel',
    slug: 'reviel',
    scheme: 'reviel',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.anonymous.reviel',
    },
    android: {
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
      softwareKeyboardLayoutMode: 'pan',
      package: 'com.anonymous.reviel',
      permissions: ['android.permission.INTERNET'],
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: [
      'expo-video',
      'expo-font',
      'expo-secure-store',
    ],
    extra: {
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://server.reviel.app',
      apiKey:     process.env.EXPO_PUBLIC_API_KEY     ?? '',
    },
  },
};

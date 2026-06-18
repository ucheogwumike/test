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
      bundleIdentifier: 'com.reviel.app',
    },
    android: {
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
      softwareKeyboardLayoutMode: 'resize',
      package: 'com.reviel.app',
      permissions: [
        'android.permission.INTERNET',
        'android.permission.READ_CONTACTS',
        'android.permission.PACKAGE_USAGE_STATS',
        'android.permission.ACCESS_COARSE_LOCATION',
      ],
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'reviel' }],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: [
      'expo-font',
      'expo-secure-store',
      'expo-web-browser',
      [
        'expo-contacts',
        {
          contactsPermission: 'Allow Reviel to access your contacts so you can reach out to someone you trust.',
        },
      ],
    ],
    extra: {
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://server.reviel.app',
      apiKey:     process.env.EXPO_PUBLIC_API_KEY     ?? '',
    },
  },
};

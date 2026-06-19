require('dotenv').config();

const { withAndroidManifest } = require('@expo/config-plugins');

// PACKAGE_USAGE_STATS is a privileged permission — it must be declared with
// tools:ignore="ProtectedPermissions" or the build tools may strip it, which
// prevents the app from appearing in Android's Usage Access settings screen.
const withUsageStatsPermission = (config) => {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;

    if (!manifest.$) manifest.$ = {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    const permissions = manifest['uses-permission'] ?? [];
    const alreadyAdded = permissions.some(
      (p) => p.$?.['android:name'] === 'android.permission.PACKAGE_USAGE_STATS',
    );

    if (!alreadyAdded) {
      permissions.push({
        $: {
          'android:name': 'android.permission.PACKAGE_USAGE_STATS',
          'tools:ignore': 'ProtectedPermissions',
        },
      });
      manifest['uses-permission'] = permissions;
    }

    return mod;
  });
};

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
      withUsageStatsPermission,
    ],
    extra: {
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://server.reviel.app',
      apiKey:     process.env.EXPO_PUBLIC_API_KEY     ?? '',
    },
  },
};

const path = require('path');
// Sentry's wrapper assigns unique Debug IDs to generated bundles/source maps
// so EAS Build (or a local sentry-cli upload) can match a stack trace back
// to the exact bundle that produced it. Same return shape as getDefaultConfig.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getSentryExpoConfig(__dirname);

// React Navigation 7 ships ESM modules that use explicit `.js` extension
// imports (e.g. `./Link.js`). Metro needs package-exports support to resolve them.
config.resolver.unstable_enablePackageExports = true;

// react-native-worklets has no `exports` field so Metro's package-exports mode
// fails to resolve it. Point it directly at the pre-built JS entry.
const workletsEntry = path.resolve(
  __dirname,
  'node_modules/react-native-worklets/lib/module/index.js'
);
const defaultResolver = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react-native-worklets') {
    return { filePath: workletsEntry, type: 'sourceFile' };
  }
  if (defaultResolver) {
    return defaultResolver(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

// Let `.svg` files be imported as React components (react-native-svg-transformer)
// instead of being handled as static image assets.
config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');
config.resolver.assetExts = config.resolver.assetExts.filter(ext => ext !== 'svg');
config.resolver.sourceExts = [...config.resolver.sourceExts, 'svg'];

module.exports = config;

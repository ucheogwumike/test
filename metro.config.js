const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// React Navigation 7 ships ESM modules that use explicit `.js` extension
// imports (e.g. `./Link.js`). Metro needs package-exports support to resolve them.
config.resolver.unstable_enablePackageExports = true;

// Let `.svg` files be imported as React components (react-native-svg-transformer)
// instead of being handled as static image assets.
config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');
config.resolver.assetExts = config.resolver.assetExts.filter(ext => ext !== 'svg');
config.resolver.sourceExts = [...config.resolver.sourceExts, 'svg'];

module.exports = config;

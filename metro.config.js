const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// React Navigation 7 ships ESM modules that use explicit `.js` extension
// imports (e.g. `./Link.js`). Metro needs package-exports support to resolve them.
config.resolver.unstable_enablePackageExports = true;

module.exports = config;

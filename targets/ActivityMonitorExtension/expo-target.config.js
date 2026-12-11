const {
  createConfig,
} = require("react-native-device-activity/config-plugin/createExpoTargetConfig");

// react-native-device-activity's own createConfig() doesn't set a deployment
// target, so @bacons/apple-targets falls back to its hardcoded 18.0 default
// (see node_modules/@kingstinct/expo-apple-targets/build/withWidget.js) —
// well above this project's 15.1 floor (the minimum Family Controls/
// DeviceActivity itself needs). Override it here. copyToTargetFolder:false
// on the react-native-device-activity plugin (app.config.js) keeps expo
// prebuild from overwriting this file back to the unmodified version.
const base = createConfig("device-activity-monitor");

module.exports = (config) => ({
  ...base(config),
  deploymentTarget: "15.1",
});

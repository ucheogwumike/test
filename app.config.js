require('dotenv').config();
const fs = require('fs');
const path = require('path');

// Org/project slugs for the Sentry config plugin below (source map upload at
// native build time) — not secret, safe to default here. The auth token is
// NEVER read here: it's picked up by Xcode/Gradle's own Sentry build phase
// from .env.sentry-build-plugin (local builds, gitignored) or SENTRY_AUTH_TOKEN
// (CI/EAS). See docs/sentry.md.
const SENTRY_ORG = process.env.SENTRY_ORG || 'your-sentry-org-slug';
const SENTRY_PROJECT = process.env.SENTRY_PROJECT || 'reviel';

// EAS sets EAS_BUILD_PROFILE to the profile name being built; it's unset for
// local builds (expo run:ios / expo prebuild), which we also want relaxed ATS
// for. Only an actual `production` EAS build should keep the strict default.
const IS_PRODUCTION_BUILD = process.env.EAS_BUILD_PROFILE === 'production';

// react-native-device-activity (iOS doomscrolling/night-usage monitoring, see
// src/lib/deviceActivity.ts) needs this to generate its DeviceActivityMonitor/
// Shield extension targets at prebuild time and to share data with them via
// an App Group. The team ID matches ios/reviel.xcodeproj's DEVELOPMENT_TEAM —
// it has to, since the main app and every extension target must share one
// team to share an App Group. Both are env-overridable for other signing
// teams (e.g. CI) without editing this file.
const APPLE_TEAM_ID = process.env.APPLE_TEAM_ID || '7N88T78Q4W';
const SCREEN_TIME_APP_GROUP = process.env.SCREEN_TIME_APP_GROUP || 'group.com.reviel.ios.screentime';

const { withAndroidManifest, withMainActivity, withAppBuildGradle, withProjectBuildGradle, withDangerousMod, withPodfileProperties } = require('@expo/config-plugins');

// Permissions that plugins inject but Reviel does not use.
const BLOCKED_PERMISSIONS = new Set([
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.WRITE_CONTACTS',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
]);

// const HEALTH_CONNECT_PERMISSIONS = [
//   'android.permission.health.READ_HEART_RATE_VARIABILITY',
//   'android.permission.health.READ_STEPS',
//   'android.permission.health.READ_SLEEP',
//   'android.permission.health.READ_HEART_RATE',
// ];

const withOnNewIntent = (config) => {
  return withMainActivity(config, (mod) => {
    const contents = mod.modResults.contents;

    if (contents.includes('onNewIntent')) return mod;

    // Add import after the last import line
    let patched = contents.replace(
      /((?:import [^\n]+\n)+)/,
      '$1import android.content.Intent\n'
    );

    // Insert method before the final closing brace of the class
    patched = patched.replace(
      /\n}\s*$/,
      '\n\n  override fun onNewIntent(intent: Intent) {\n    super.onNewIntent(intent)\n    setIntent(intent)\n  }\n}\n'
    );

    mod.modResults.contents = patched;
    return mod;
  });
};

// const withSingleTaskLaunchMode = (config) => {
//   return withAndroidManifest(config, (mod) => {
//     const activities = mod.modResults.manifest.application?.[0]?.activity ?? [];
//     const main = activities.find((a) => a.$?.['android:name'] === '.MainActivity');
//     if (main) {
//       main.$['android:launchMode'] = 'singleTask';

//       if (!main['intent-filter']) main['intent-filter'] = [];
//       const alreadyHasHC = main['intent-filter'].some((f) => {
//         const actions = f.action ?? [];
//         return actions.some(
//           (a) => (a?.$ ?? a)?.['android:name'] === 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE'
//         );
//       });
//       if (!alreadyHasHC) {
//         main['intent-filter'].push({
//           action: [{ $: { 'android:name': 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE' } }],
//         });
//       }
//     }
//     return mod;
//   });
// };

const withSingleTaskLaunchMode = (config) => {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const application = manifest.application?.[0];
    if (!application) return mod;

    const activities = application.activity ?? [];
    const main = activities.find((a) => a.$?.['android:name'] === '.MainActivity');

    if (main) {
      main.$['android:launchMode'] = 'singleTask';
      if (!main['intent-filter']) main['intent-filter'] = [];

      // Helper to cleanly check if an intent-filter contains a specific action name
      const hasAction = (filter, actionName) => {
        if (!filter.action) return false;
        const actions = Array.isArray(filter.action) ? filter.action : [filter.action];
        return actions.some((a) => (a.$?.['android:name'] || a['android:name']) === actionName);
      };

      // 1. Deduplicate and check for Core Android 14+ Rationale Intent
      const hasHC = main['intent-filter'].some((f) => hasAction(f, 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE'));
      if (!hasHC) {
        main['intent-filter'].push({
          action: [{ $: { 'android:name': 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE' } }],
        });
      } else {
        // Clean up pre-existing duplicates if they slipped through prior runs
        let foundFirst = false;
        main['intent-filter'] = main['intent-filter'].filter((f) => {
          if (hasAction(f, 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE')) {
            if (foundFirst) return false; // Drops the duplicate
            foundFirst = true;
          }
          return true;
        });
      }

      // 2. Check for Android 13 Backward-Compatibility Rationale Intent
      const hasLegacyHC = main['intent-filter'].some((f) => hasAction(f, 'android.intent.action.VIEW_PERMISSION_USAGE'));
      if (!hasLegacyHC) {
        main['intent-filter'].push({
          action: [{ $: { 'android:name': 'android.intent.action.VIEW_PERMISSION_USAGE' } }],
          category: [{ $: { 'android:name': 'android.intent.category.HEALTH_PERMISSIONS' } }],
        });
      }
    }

    // 3. Android 14+ Privacy Policy Activity Alias Setup
    if (!application['activity-alias']) application['activity-alias'] = [];
    const hasAlias = application['activity-alias'].some(
      (a) => a.$?.['android:name'] === 'ViewPermissionUsageActivity'
    );

    if (!hasAlias) {
      application['activity-alias'].push({
        $: {
          'android:name': 'ViewPermissionUsageActivity',
          'android:exported': 'true',
          'android:targetActivity': '.MainActivity',
          'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.intent.action.VIEW_PERMISSION_USAGE' } }],
            category: [{ $: { 'android:name': 'android.intent.category.HEALTH_PERMISSIONS' } }],
          },
        ],
      });
    }

    return mod;
  });
};



const withAndroidPermissions = (config) => {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;

    if (!manifest.$) manifest.$ = {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    // Remove unwanted permissions injected by third-party plugins
    if (manifest['uses-permission']) {
      manifest['uses-permission'] = manifest['uses-permission'].filter(
        (p) => !BLOCKED_PERMISSIONS.has(p.$?.['android:name']),
      );
    }

    // Add PACKAGE_USAGE_STATS with tools:ignore so the build tools don't strip it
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
    }

    // Add Health Connect read permissions
    // for (const name of HEALTH_CONNECT_PERMISSIONS) {
    //   if (!permissions.some((p) => p.$?.['android:name'] === name)) {
    //     permissions.push({ $: { 'android:name': name } });
    //   }
    // }
    manifest['uses-permission'] = permissions;

    // Add <queries> block so the app can detect Health Connect
    if (!manifest.queries) manifest.queries = [];
    const alreadyQueried = manifest.queries.some(
      (q) => q.package?.[0]?.$?.['android:name'] === 'com.google.android.apps.healthdata',
    );
    if (!alreadyQueried) {
      manifest.queries.push({ package: [{ $: { 'android:name': 'com.google.android.apps.healthdata' } }] });
    }

    // com.android.installreferrer:installreferrer (bundled by react-native-appsflyer)
    // binds to the Play Store's InstallReferrerService to read the install
    // referrer string AppsFlyer needs for attribution. Its own AAR manifest
    // doesn't declare visibility into com.android.vending, so on API 30+
    // package-visibility filtering silently blocks that bind without this —
    // meaning every Android install reports organic, not just Meta-driven ones.
    const alreadyQueriedPlayStore = manifest.queries.some(
      (q) => q.package?.[0]?.$?.['android:name'] === 'com.android.vending',
    );
    if (!alreadyQueriedPlayStore) {
      manifest.queries.push({ package: [{ $: { 'android:name': 'com.android.vending' } }] });
    }

    // Lets SpotifyAppRemote.isSpotifyInstalled() / connect() see the Spotify
    // app under Android 11+ package-visibility filtering (modules/spotify-remote).
    const alreadyQueriedSpotify = manifest.queries.some(
      (q) => q.package?.[0]?.$?.['android:name'] === 'com.spotify.music',
    );
    if (!alreadyQueriedSpotify) {
      manifest.queries.push({ package: [{ $: { 'android:name': 'com.spotify.music' } }] });
    }

    // Same story for WhatsApp: without this, canOpenURL('whatsapp://...')
    // always returns false under Android 11+ package-visibility filtering,
    // so the voice-note invite share sheet (VoiceNotesScreen) always falls
    // back to the wa.me web link instead of opening the app directly.
    const alreadyQueriedWhatsApp = manifest.queries.some(
      (q) => q.package?.[0]?.$?.['android:name'] === 'com.whatsapp',
    );
    if (!alreadyQueriedWhatsApp) {
      manifest.queries.push({ package: [{ $: { 'android:name': 'com.whatsapp' } }] });
    }

    return mod;
  });
};

// expo-dev-launcher pulls in Google's ML Kit barcode scanner (used for its
// "scan to connect" dev-client flow) via a plain `implementation` dependency
// in its build.gradle, not scoped to debug — so the scanner's own AAR
// manifest, which hardcodes android:screenOrientation="portrait" on its
// delegate activity, leaks into the release manifest too. Android's build
// tooling infers a required android.hardware.screen.portrait feature from
// that, which blocks install on tablets, Desktop, and Android XR devices
// (flagged by Play Console under "Required hardware feature declarations").
// Our own orientation is already 'default'/unspecified — this just overrides
// the inferred requirement to match.
const withOptionalScreenOrientationFeature = (config) => {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    if (!manifest['uses-feature']) manifest['uses-feature'] = [];
    const already = manifest['uses-feature'].some(
      (f) => f.$?.['android:name'] === 'android.hardware.screen.portrait',
    );
    if (!already) {
      manifest['uses-feature'].push({
        $: { 'android:name': 'android.hardware.screen.portrait', 'android:required': 'false' },
      });
    }
    return mod;
  });
};

const withReleaseSigning = (config) => {
  return withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;
    if (contents.includes('signingConfigs.release')) return mod;

    contents = contents.replace(
      "storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }",
      "storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n        release {\n            storeFile file('release.keystore')\n            storePassword System.getenv('KEYSTORE_PASSWORD')\n            keyAlias System.getenv('KEY_ALIAS')\n            keyPassword System.getenv('KEY_PASSWORD')\n        }\n    }"
    );

    contents = contents.replace(
      /\/\/ Caution! In production.*\n.*reactnative.*\n\s+signingConfig signingConfigs\.debug/,
      "signingConfig System.getenv('KEYSTORE_PASSWORD') ? signingConfigs.release : signingConfigs.debug"
    );

    mod.modResults.contents = contents;
    return mod;
  });
};

// Firebase's Swift pods (e.g. FirebaseCoreInternal) depend on GoogleUtilities,
// which doesn't define modules. Without this, `pod install` fails with
// "cannot yet be integrated as static libraries".
//
// This used to be the blanket `use_modular_headers!` instead of a pod scoped
// to just GoogleUtilities, but that forces DEFINES_MODULE on every pod,
// including React Native's own C++ pods. React-jsitooling and
// React-RuntimeCore both declare `header_dir = "react/runtime"` (an upstream
// RN packaging quirk — harmless under RCT_USE_PREBUILT_RNCORE, since then
// neither compiles from source at all), and modular headers makes CocoaPods
// synthesize a module named after that shared header_dir for each, so Clang
// sees two different modulemaps both declaring module 'react_runtime' and
// fails every target that transitively imports Foundation/UIKit with
// "Redefinition of module 'react_runtime'" — this only surfaces once
// withReactNativeCoreFromSource below forces those pods to actually build.
// Scoping modular headers to just the pod that needs them avoids the clash.
// Podfile is regenerated on every prebuild, so this has to be injected via
// plugin rather than hand-edited.
const withPodfileModularHeaders = (config) => {
  return withDangerousMod(config, [
    'ios',
    async (mod) => {
      const podfilePath = path.join(mod.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfilePath, 'utf-8');

      if (!contents.includes("GoogleUtilities', :modular_headers")) {
        contents = contents.replace(
          /(target 'reviel' do\n)/,
          "$1  pod 'GoogleUtilities', :modular_headers => true\n"
        );
        fs.writeFileSync(podfilePath, contents);
      }

      return mod;
    },
  ]);
};

// expo-dev-launcher's own podspec declares a bare `React-Core` dependency,
// which CocoaPods resolves to React-Core/Default only — React-Core's podspec
// explicitly excludes React/DevSupport/** from that default subspec. But
// EXDevLauncherController.m (inside expo-dev-launcher) uses
// RCTPackagerConnection, which only exists in DevSupport. Without this, any
// build fails at link time: "Undefined symbols... _OBJC_CLASS_$_RCTPackagerConnection".
// An upstream gap in expo-dev-launcher's podspec, not this project — Podfile
// is regenerated on every prebuild, so this has to be injected via plugin.
const withReactCoreDevSupportPod = (config) => {
  return withDangerousMod(config, [
    'ios',
    async (mod) => {
      const podfilePath = path.join(mod.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfilePath, 'utf-8');

      if (!contents.includes("React-Core/DevSupport")) {
        contents = contents.replace(
          /(:privacy_file_aggregation_enabled[^\n]*\n\s*\)\n)/,
          // Trailing slash matters: use_react_native!'s own internal
          // React-Core/RCTWebSocket declaration resolves to
          // '../node_modules/react-native/' (with the slash) — without
          // matching it exactly, CocoaPods treats this as a different
          // "source" for the same pod and refuses to install at all
          // ("multiple dependencies with different sources for `React-Core`").
          "$1\n  pod 'React-Core/DevSupport', :path => \"#{config[:reactNativePath]}/\"\n"
        );
        fs.writeFileSync(podfilePath, contents);
      }

      return mod;
    },
  ]);
};

// RCT_USE_PREBUILT_RNCORE (the speed-up Expo/RN enables by default, which
// react_native_pods.rb wires up from ios.buildReactNativeFromSource=false)
// fetches a prebuilt React.xcframework from Maven instead of compiling
// React-Core from source. That prebuilt binary doesn't include DevSupport's
// implementation (confirmed via `nm` — RCTPackagerConnection is absent from
// both its device and simulator slices, headers notwithstanding), so
// expo-dev-launcher fails to link with "Undefined symbols ...
// _OBJC_CLASS_$_RCTPackagerConnection" even with the withReactCoreDevSupportPod
// pod declaration above, because the whole React-Core target's compiled
// output — not just Default — gets redirected to the prebuilt artifact.
// Forcing a from-source build is the only way dev-client builds actually get
// a real DevSupport implementation. Podfile.properties.json is regenerated
// on every prebuild, so this has to be injected via plugin like the others
// here (see withFmtConstevalFix below for the from-source build's own
// toolchain workaround).
const withReactNativeCoreFromSource = (config) => {
  return withPodfileProperties(config, (mod) => {
    mod.modResults['ios.buildReactNativeFromSource'] = 'true';
    return mod;
  });
};

// With ios.buildReactNativeFromSource=true, CocoaPods compiles the `fmt`
// pod (11.0.2, vendored by glog/react-native) from source instead of using
// the prebuilt RNCore binary. This Xcode/Clang toolchain's __cpp_consteval
// detection is buggy for fmt 11.0.2's FMT_STRING-wrapped literals, so
// glog's own calls like `fmt::format_to(it, FMT_STRING("{}{}"), message,
// SEP)` fail with "call to consteval function ... is not a constant
// expression" (ios/Pods/fmt/include/fmt/format-inl.h). fmt's own header
// unconditionally #defines FMT_USE_CONSTEVAL based on compiler detection,
// so a command-line -D override is silently discarded — the only way to
// disable the consteval path for these specific calls is to strip the
// FMT_STRING(...) wrapper from the literals in the vendored header itself
// (it only enables fmt's compile-time format validation; dropping it just
// falls back to runtime parsing for these internal glog diagnostic
// strings). Podfile is regenerated on every prebuild, so this has to be
// injected via plugin, and it has to re-patch the header after every pod
// install since CocoaPods re-vendors it from the podspec each time.
const withFmtConstevalFix = (config) => {
  return withDangerousMod(config, [
    'ios',
    async (mod) => {
      const podfilePath = path.join(mod.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfilePath, 'utf-8');

      if (!contents.includes('format-inl.h')) {
        const rubySnippet = [
          "    fmt_header = File.join(installer.sandbox.root, 'fmt', 'include', 'fmt', 'format-inl.h')",
          "    if File.exist?(fmt_header)",
          "      fmt_contents = File.read(fmt_header)",
          String.raw`      fmt_patched = fmt_contents.gsub(/FMT_STRING\((".*?")\)/, '\1')`,
          "      if fmt_patched != fmt_contents",
          "        File.chmod(0644, fmt_header)",
          "        File.write(fmt_header, fmt_patched)",
          "      end",
          "    end",
          "",
          "    ",
        ].join('\n');
        contents = contents.replace(
          /(# Xcode only supports deployment targets[^\n]*\n)/,
          `${rubySnippet}$1`
        );
        fs.writeFileSync(podfilePath, contents);
      }

      return mod;
    },
  ]);
};

// react-native-appsflyer's own android/build.gradle pins its kotlin-stdlib
// dependency to a hardcoded fallback (2.4.10, a much newer Kotlin release
// than this project's compiler) whenever the `kotlin_stdlib_version` root
// ext property isn't set — the stdlib's metadata format then doesn't match
// what the 2.1.20 compiler this project actually uses expects, and
// compileDebugKotlin fails on basic stdlib symbols (mapOf, to, takeIf...).
// Setting it here makes AppsFlyer's dependency resolve to the same Kotlin
// version as everything else, whatever Expo pins that to.
const withAppsFlyerKotlinStdlibFix = (config) => {
  return withProjectBuildGradle(config, (mod) => {
    if (mod.modResults.contents.includes('kotlin_stdlib_version')) return mod;

    mod.modResults.contents += `\next.kotlin_stdlib_version = ext.has('kotlinVersion') ? ext.kotlinVersion : '2.1.20'\n`;
    return mod;
  });
};

// com.appsflyer:af-android-sdk's own AAR manifest declares android:dataExtractionRules
// and android:fullBackupContent on <application>, which collides with
// expo-secure-store's (secure_store_backup_rules.xml / secure_store_data_extraction_rules.xml)
// — those exclude the SecureStore sharedpref domain (auth tokens) from Android's
// cloud backup and device-transfer, so they must keep winning over AppsFlyer's,
// not get silently dropped or fail the manifest merge.
//
// But tools:replace only picks a winning *attribute value* — it can't merge
// the *contents* of the two XML resources each side points to. AppsFlyer's own
// rules (af-android-sdk-7.0.1.aar: res/xml/appsflyer_backup_rules.xml) exclude
// its own sharedpref file (appsflyer-data — holds uid/counter/firstLaunchDate)
// from backup for a reason: letting secure-store's rules fully win, with their
// blanket <include domain="sharedpref" path="."/>, means Android Auto Backup
// now also backs up and restores AppsFlyer's attribution state. A reinstall
// on the same device/Google account then comes back with a non-zero launch
// counter, AppsFlyer logs "[Referrer] Referrers collection disallowed by
// counter", and every non-organic install silently reports as organic. So we
// write one merged resource that keeps both exclusions (SecureStore + both
// AppsFlyer sharedprefs + its purchases db) and point both attributes at that
// instead of either library's own file.
const withAppsFlyerManifestConflictFix = (config) => {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    if (!manifest.$) manifest.$ = {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    const application = manifest.application?.[0];
    if (!application?.$) return mod;

    const xmlDir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    fs.mkdirSync(xmlDir, { recursive: true });

    // No <include domain="database" .../> below, so the database domain
    // (including AppsFlyer's afpurchases.db) is already excluded from backup
    // by omission — an explicit <exclude> for it would be invalid lint
    // (FullBackupContent: "not in an included path") since only sharedpref
    // is in explicit-include mode here.
    const exclusions = `  <exclude domain="sharedpref" path="SecureStore"/>
  <exclude domain="sharedpref" path="appsflyer-data"/>
  <exclude domain="sharedpref" path="appsflyer-purchase-data"/>`;

    fs.writeFileSync(
      path.join(xmlDir, 'app_backup_rules.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<full-backup-content>\n  <include domain="sharedpref" path="."/>\n${exclusions}\n</full-backup-content>\n`,
    );

    fs.writeFileSync(
      path.join(xmlDir, 'app_data_extraction_rules.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n  <cloud-backup>\n    <include domain="sharedpref" path="."/>\n${exclusions}\n  </cloud-backup>\n  <device-transfer>\n    <include domain="sharedpref" path="."/>\n${exclusions}\n  </device-transfer>\n</data-extraction-rules>\n`,
    );

    application.$['android:fullBackupContent'] = '@xml/app_backup_rules';
    application.$['android:dataExtractionRules'] = '@xml/app_data_extraction_rules';

    const needed = ['android:dataExtractionRules', 'android:fullBackupContent'];
    const existing = application.$['tools:replace']
      ? application.$['tools:replace'].split(',').map((s) => s.trim())
      : [];
    application.$['tools:replace'] = Array.from(new Set([...existing, ...needed])).join(',');

    return mod;
  });
};

const withMinSdkVersion26 = (config) => {
  return withAppBuildGradle(config, (mod) => {
    // expo-root-project Gradle plugin defaults minSdkVersion to 24.
    // Health Connect requires 26. Override it directly in app/build.gradle.
    mod.modResults.contents = mod.modResults.contents.replace(
      /minSdkVersion\s+rootProject\.ext\.minSdkVersion/,
      'minSdkVersion 26',
    );
    return mod;
  });
};

// @react-native-firebase/messaging's own AndroidManifest.xml declares this
// same meta-data key with an empty placeholder value (so the manifest merger
// has something to merge even for apps that never set a default channel).
// expo-notifications' `defaultChannel` option writes our actual value into
// the app module's manifest, and since both declarations now exist with
// different values, the merger fails ("Attribute ... value=(default-v2) ...
// is also present at [:react-native-firebase_messaging] ... value=()")
// unless this element is explicitly marked to let ours win.
const withFirebaseDefaultChannelManifestFix = (config) => {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const application = manifest.application?.[0];
    const metaData = application?.['meta-data'] ?? [];

    const entry = metaData.find(
      (m) => m.$?.['android:name'] === 'com.google.firebase.messaging.default_notification_channel_id',
    );
    if (entry) {
      entry.$['tools:replace'] = 'android:value';
    }

    return mod;
  });
};

module.exports = {
  expo: {
    name: 'reviel',
    slug: 'reviel',
    scheme: 'reviel',
    version: '2.0.6',
    orientation: 'default',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.reviel.ios',
      buildNumber: '24',
      // @bacons/apple-targets (used by react-native-device-activity's config
      // plugin to generate the extension targets below) reads this directly
      // off the Expo config to sign them — separate from the appleTeamId
      // plugin option further down, which only feeds the App Group.
      appleTeamId: APPLE_TEAM_ID,
      googleServicesFile: './GoogleService-Info.plist',
      usesAppleSignIn: true,
      config: {
        // No non-exempt encryption used; without this declared here, every
        // App Store submission asks the export-compliance question manually.
        usesNonExemptEncryption: false,
      },
      infoPlist: {
        // Expo's default Info.plist only exempts ATS for localhost/.local
        // (NSAllowsLocalNetworking), which covers the usual USB port-forwarded
        // `localhost:8081` dev-client connection but NOT a real LAN IP — the
        // only option for wireless dev-client debugging (confirmed via a
        // device-side "Failed to connect to http://<LAN IP>:8081" dialog that
        // didn't reproduce over Safari, which isn't bound by this app's ATS
        // policy). Production never talks to plain HTTP, so this is skipped
        // for that build profile to keep ATS strict for App Store review.
        ...(!IS_PRODUCTION_BUILD && {
          NSAppTransportSecurity: {
            NSAllowsArbitraryLoads: true,
          },
          // Separate from ATS above: iOS's Local Network privacy permission
          // (iOS 14+) silently denies all connections to other LAN devices
          // — confirmed via Console.app showing "failed resolver (unsatisfied
          // (Local network prohibited))" for the dev-client's connection to
          // Metro on 10.123.144.127:8081 — until this key exists, since
          // without it iOS never even shows the permission prompt. Loopback
          // (localhost, used by the normal USB-tunneled dev workflow) isn't
          // gated by this at all, which is why this never came up before.
          NSLocalNetworkUsageDescription: 'Reviel uses the local network to connect to your development server while building the app.',
        }),
        // Apple's binary scanner (error 90683) flags linked-but-unused Photos
        // framework symbols — most likely pulled in by AppsFlyer's cross-promotion /
        // share-invite helpers — and rejects the upload without this string
        // regardless of whether the app actually calls those APIs.
        NSPhotoLibraryUsageDescription: 'Reviel does not access your photo library.',
        // Without these, StoreKit has no ad network to send the SKAdNetwork
        // attribution postback to on install, so Meta clicks never reach
        // AppsFlyer and the install reports as organic even though Meta
        // logged the click. IDs per Meta's SKAdNetwork docs.
        SKAdNetworkItems: [
          { SKAdNetworkIdentifier: 'v9wttpbfk9.skadnetwork' },
          { SKAdNetworkIdentifier: 'n38lu8286q.skadnetwork' },
        ],
        // Routes a copy of every SKAdNetwork postback to AppsFlyer so it can
        // independently validate/report on them, separate from whatever each
        // ad network reports through its own channel.
        NSAdvertisingAttributionReportEndpoint: 'https://appsflyer-skadnetwork.com/',
        // Lets canOpenURL(spotify:) succeed, so modules/spotify-remote can
        // detect whether the Spotify app is installed before attempting to
        // connect to it (SPTAppRemote's App Remote SDK). 'whatsapp' is the
        // same story for the voice-note invite share sheet (VoiceNotesScreen) —
        // without it canOpenURL('whatsapp://...') always returns false, even
        // with WhatsApp installed, so sharing silently falls back to the wa.me
        // web link instead of opening the app.
        LSApplicationQueriesSchemes: ['spotify', 'whatsapp'],
        // Required by SKCloudServiceController.requestAuthorization()
        // (modules/apple-music) — without it the authorization prompt crashes
        // the app instead of showing, same pattern as the other usage strings here.
        NSAppleMusicUsageDescription: 'Reviel reads your Apple Music listening history to understand your mood and energy levels.',
      },
      associatedDomains: [
        'applinks:server.reviel.app',
        'applinks:development.reviel.app',
        'webcredentials:server.reviel.app',
        'webcredentials:development.reviel.app',
      ],
    },
    android: {
      versionCode: 36,
      minSdkVersion: 26,
      // minSdk 26 means every device uses the adaptive icon, so this block —
      // not `icon` — is what actually shows in the launcher.
      adaptiveIcon: {
        foregroundImage: './assets/icon.png',
        backgroundColor: '#2A6288',
      },
      googleServicesFile: './google-services.json',
      predictiveBackGestureEnabled: false,
      softwareKeyboardLayoutMode: 'resize',
      package: 'com.reviel.android',
      permissions: [
        'android.permission.INTERNET',
        'android.permission.READ_CONTACTS',
        'android.permission.ACCESS_COARSE_LOCATION',
        'android.permission.ACCESS_NOTIFICATION_POLICY',
        'android.permission.health.READ_HEART_RATE',
        'android.permission.health.READ_HEART_RATE_VARIABILITY',
        'android.permission.health.READ_RESTING_HEART_RATE',
        'android.permission.health.READ_SLEEP',
        'android.permission.health.READ_STEPS',
        // Required by react-native-appsflyer for install attribution on
        // Android 13+ — without it the advertising ID is zeroed out and
        // Play Console flags a mismatch against the Play Console ad-ID
        // declaration (Data safety section).
        'com.google.android.gms.permission.AD_ID',
      ],
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [
            { scheme: 'https', host: 'server.reviel.app', pathPrefix: '/auth/bridge' },
            { scheme: 'https', host: 'development.reviel.app', pathPrefix: '/auth/bridge' },
            { scheme: 'https', host: 'server.reviel.app', pathPrefix: '/apple/authentication' },
            { scheme: 'https', host: 'development.reviel.app', pathPrefix: '/apple/authentication' },
            // A friend's shared-week link (see navigation/index.tsx's handleDeepLink).
            { scheme: 'https', host: 'server.reviel.app', pathPrefix: '/w' },
            { scheme: 'https', host: 'development.reviel.app', pathPrefix: '/w' },
          ],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: [
      [
        'expo-build-properties',
        {
          // react-native-device-activity's extension targets require 15.1;
          // the main app's own podspecs (e.g. ExpoScreenTime) already pin to
          // it, so this just makes the project-wide minimum match.
          ios: { deploymentTarget: '15.1' },
        },
      ],
      [
        'react-native-device-activity',
        {
          appleTeamId: APPLE_TEAM_ID,
          appGroup: SCREEN_TIME_APP_GROUP,
          // false so our deploymentTarget override in each targets/*/expo-
          // target.config.js (15.1, not @bacons/apple-targets' 18.0 default)
          // survives the next `expo prebuild` instead of being overwritten
          // back to the library's unmodified copies.
          copyToTargetFolder: false,
        },
      ],
      [
        '@sentry/react-native/expo',
        {
          organization: SENTRY_ORG,
          project: SENTRY_PROJECT,
          url: 'https://sentry.io/',
        },
      ],
      '@react-native-firebase/app',
      // Links the native Customer.io SDK (lifecycle email triggers — see
      // src/lib/customerio.ts). No `config` block: init stays manual in JS so
      // it can no-op when EXPO_PUBLIC_CUSTOMERIO_CDP_API_KEY isn't set, same
      // as every other analytics key in this app. Push/in-app messaging are
      // deliberately not wired up — Firebase/expo-notifications already owns
      // push end-to-end. The plugin itself reads `props.config` unconditionally,
      // so it needs an explicit {} here — a bare string leaves props undefined
      // and crashes prebuild.
      ['customerio-expo-plugin', {}],
      [
        'expo-notifications',
        {
          sounds: ['./assets/sounds/notification_sound.wav'],
          // Backend-sent FCM pushes carry no android notification_channel_id
          // (see firebase.py payload discipline), so without this they land on
          // Firebase's own fallback channel — silent, since it's not the one
          // notifications.ts configures with our custom sound below.
          defaultChannel: 'default-v2',
        },
      ],
      // Adds UIBackgroundModes:processing + the BGTaskScheduler identifier to
      // Info.plist. Required for the hourly presence check-in (see
      // src/tasks/presenceTask.ts) — without it iOS refuses to schedule it.
      'expo-background-task',
      // 'react-native-health-connect',
      // SvgText on WelcomeScreen renders natively and needs the font linked
      // into the native project (Info.plist/UIAppFonts, Android assets) —
      // it doesn't get this from expo-font's JS-side useFonts() loading.
      [
        'expo-font',
        {
          fonts: ['./assets/fonts/Canela-Bold-Trial.otf'],
        },
      ],
      'expo-iap',
      'react-native-appsflyer',
      [
        'expo-tracking-transparency',
        {
          userTrackingPermission: 'Reviel uses this to measure how you found the app and improve it — it does not identify you to advertisers.',
        },
      ],
      'expo-secure-store',
      'expo-web-browser',
      'expo-speech-recognition',
      'expo-audio',
      // Required by posthog-react-native (device locale for person properties).
      'expo-localization',
      [
        'react-native-health-connect',
        {
          "readPermissions": [
            "Steps",
            "HeartRate",
            "HeartRateVariability",
            "Sleep"
          ],
          "writePermissions": []
        }
      ],
      [
        '@kingstinct/react-native-healthkit',
        {
          NSHealthShareUsageDescription: 'Reviel reads your steps, heart rate, HRV, and sleep to understand your energy and recovery cycles.',
          // Apple's binary scanner flags the linked HKHealthStore write APIs
          // even though the app never calls them, and rejects uploads (error
          // 90683) without this string — so it must be present regardless.
          NSHealthUpdateUsageDescription: 'Reviel does not write any data to Health.',
          background: false,
        },
      ],
      [
        'expo-contacts',
        {
          contactsPermission: 'Allow Reviel to access your contacts so you can reach out to someone you trust.',
        },
      ],
      [
        'expo-calendar',
        {
          calendarPermission: 'Reviel reads your calendar events to detect meeting overload and after-hours work pressure.',
          // expo-calendar's native module probes Reminders permission status at
          // startup even though this app never uses Reminders — without this
          // key it crashes on launch (MissingCalendarPListValueException).
          remindersPermission: 'Reviel does not use Reminders.',
        },
      ],
      [
        'expo-location',
        {
          locationWhenInUsePermission: 'Allow Reviel to use your location to show your local weather.',
        },
      ],
      withAndroidPermissions,
      withOptionalScreenOrientationFeature,
      withFirebaseDefaultChannelManifestFix,
      withSingleTaskLaunchMode,
      withOnNewIntent,
      withAppsFlyerKotlinStdlibFix,
      withAppsFlyerManifestConflictFix,
      withMinSdkVersion26,
      withReleaseSigning,
      withPodfileModularHeaders,
      withReactCoreDevSupportPod,
      withReactNativeCoreFromSource,
      withFmtConstevalFix,
    ],
    extra: {
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://server.reviel.app',
      apiKey:     process.env.EXPO_PUBLIC_API_KEY     ?? '',
      appsflyerDevKey: process.env.EXPO_PUBLIC_APPSFLYER_DEV_KEY ?? '',
      oauthRedirect: process.env.EXPO_PUBLIC_OAUTH_REDIRECT ?? 'https://server.reviel.app/auth/bridge',
       "eas": {
        "projectId": "8362d6f0-7923-4191-850e-2a2db8a79cc5"
      }
    },
  },
};

#!/usr/bin/env node
// Downloads Spotify's official App Remote SDK binaries from their public GitHub
// repos into vendor/ (gitignored — these are Spotify's binaries, not ours to
// commit). Pinned to specific commits so a `pod install` / gradle build today
// pulls the same bytes it did yesterday. Idempotent: skips files that already
// exist unless --force is passed.
//
// Run manually, or via the root `postinstall` script (see package.json).

const fs = require('fs');
const path = require('path');
const https = require('https');

const FORCE = process.argv.includes('--force');
const MODULE_ROOT = path.join(__dirname, '..');
const VENDOR_ROOT = path.join(MODULE_ROOT, 'vendor');
// CocoaPods' vendored_frameworks can't reach outside the podspec's own
// directory (relative "../" patterns are silently dropped, absolute paths
// and symlinks are both rejected/ignored — see ExpoSpotifyRemote.podspec),
// so the iOS xcframework has to physically live under ios/, unlike the
// Android .aar which has no such constraint and stays under the shared
// vendor/ directory.
const IOS_VENDOR_ROOT = path.join(MODULE_ROOT, 'ios', 'vendor');

const IOS_SDK_COMMIT = '8d3a71dc25282072f8aa8bb0611cea2324e18f28'; // spotify/ios-sdk@master
const ANDROID_SDK_COMMIT = '5aa4d62465f61a0677081ae9a3108177d0365fc3'; // spotify/android-sdk@master

const IOS_SLICES = ['ios-arm64', 'ios-arm64_x86_64-simulator'];
const IOS_HEADERS = [
  'SPTAppRemote.h', 'SPTAppRemoteAlbum.h', 'SPTAppRemoteArtist.h', 'SPTAppRemoteCommon.h',
  'SPTAppRemoteConnectionParams.h', 'SPTAppRemoteConnectivityAPI.h', 'SPTAppRemoteConnectivityState.h',
  'SPTAppRemoteContentAPI.h', 'SPTAppRemoteContentItem.h', 'SPTAppRemoteCrossfadeState.h',
  'SPTAppRemoteImageAPI.h', 'SPTAppRemoteImageRepresentable.h', 'SPTAppRemoteLibraryState.h',
  'SPTAppRemotePlaybackOptions.h', 'SPTAppRemotePlaybackRestrictions.h', 'SPTAppRemotePlayerAPI.h',
  'SPTAppRemotePlayerState.h', 'SPTAppRemotePodcastPlaybackSpeed.h', 'SPTAppRemoteTrack.h',
  'SPTAppRemoteUserAPI.h', 'SPTAppRemoteUserCapabilities.h', 'SPTConfiguration.h', 'SPTError.h',
  'SPTLogin.h', 'SPTMacros.h', 'SPTScope.h', 'SPTSession.h', 'SPTSessionManager.h',
  'SpotifyAppRemote.h', 'SpotifyiOS.h',
];

function iosPaths() {
  const paths = ['SpotifyiOS.xcframework/Info.plist'];
  for (const slice of IOS_SLICES) {
    const base = `SpotifyiOS.xcframework/${slice}/SpotifyiOS.framework`;
    paths.push(`${base}/Info.plist`, `${base}/Modules/module.modulemap`, `${base}/PrivacyInfo.xcprivacy`, `${base}/SpotifyiOS`);
    for (const header of IOS_HEADERS) paths.push(`${base}/Headers/${header}`);
  }
  return paths;
}

function download(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`${url} -> HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

async function fetchFile(url, destPath) {
  if (!FORCE && fs.existsSync(destPath)) {
    console.log(`[spotify-remote] skip (exists): ${path.relative(MODULE_ROOT, destPath)}`);
    return;
  }
  console.log(`[spotify-remote] fetching ${url}`);
  const buf = await download(url);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buf);
}

async function main() {
  const iosBase = `https://raw.githubusercontent.com/spotify/ios-sdk/${IOS_SDK_COMMIT}`;
  for (const relPath of iosPaths()) {
    await fetchFile(`${iosBase}/${relPath}`, path.join(IOS_VENDOR_ROOT, relPath));
  }

  const androidBase = `https://raw.githubusercontent.com/spotify/android-sdk/${ANDROID_SDK_COMMIT}`;
  const aarName = 'spotify-app-remote-release-0.8.0.aar';
  await fetchFile(`${androidBase}/app-remote-lib/${aarName}`, path.join(VENDOR_ROOT, 'android', aarName));

  console.log('[spotify-remote] done.');
}

main().catch((err) => {
  // Non-fatal: don't break `npm install` for everyone just because this
  // specific native SDK couldn't be fetched (e.g. no network in CI, or this
  // dev isn't building the native target right now). The podspec/build.gradle
  // warn clearly if the vendor files end up missing at build time.
  console.warn(`[spotify-remote] SDK fetch failed, continuing: ${err.message}`);
});

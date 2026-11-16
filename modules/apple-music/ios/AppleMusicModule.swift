import ExpoModulesCore
import StoreKit
import MediaPlayer

/**
 * Bridges Apple's MusicKit/StoreKit authorization so the app can obtain a
 * Music User Token and hand it to the backend (POST /v2/connect/itunes/connect),
 * which then calls Apple Music API server-side with it — the same
 * device-authorizes/backend-calls split used for the Spotify OAuth connection,
 * not the Spotify App Remote (on-device) one.
 *
 * Deliberately uses the older SKCloudServiceController API (StoreKit), not the
 * newer Swift `MusicKit` framework (iOS 15+) — the newer framework is built for
 * the app itself to call Apple Music API directly and doesn't straightforwardly
 * hand out a raw bearer token the way this backend's contract expects.
 *
 * Requires (set in the Apple Developer Portal / Xcode, not here):
 *  - "Apple Music API" / MusicKit capability enabled for the App ID
 *  - NSAppleMusicUsageDescription in Info.plist (see app.config.js)
 *
 * UNTESTED — written against Apple's documented API surface, but there is no
 * iOS device in this session to build or run it on.
 */
public class AppleMusicModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoAppleMusic")

    AsyncFunction("requestAuthorization") { (promise: Promise) in
      SKCloudServiceController.requestAuthorization { status in
        promise.resolve(status == .authorized)
      }
    }

    Function("authorizationStatus") { () -> String in
      switch SKCloudServiceController.authorizationStatus() {
      case .authorized: return "authorized"
      case .denied: return "denied"
      case .restricted: return "restricted"
      case .notDetermined: return "notDetermined"
      @unknown default: return "notDetermined"
      }
    }

    // `developerToken` comes from the backend (GET /v2/connect/itunes/developer-token,
    // already wired via itunesApi.getDeveloperToken) — Apple requires it to mint
    // the user token, but it's a different token with a different purpose.
    AsyncFunction("requestUserToken") { (developerToken: String, promise: Promise) in
      let controller = SKCloudServiceController()
      controller.requestUserToken(forDeveloperToken: developerToken) { token, error in
        if let error = error {
          promise.reject("ERR_USER_TOKEN", error.localizedDescription)
          return
        }
        guard let token = token else {
          promise.reject("ERR_USER_TOKEN", "No user token returned")
          return
        }
        promise.resolve(token)
      }
    }

    // Plays an Apple Music catalog track on MPMusicPlayerController's shared
    // systemMusicPlayer — the same player instance modules/now-playing reads
    // and controls, so pause/resume/skip and the merge logic in
    // src/lib/music/playback.ts pick this up automatically once playback
    // starts, with no extra wiring here.
    //
    // Gated by MPMediaLibrary's authorization, NOT SKCloudServiceController's
    // (requestAuthorization above) — the two are separate per Apple's docs,
    // same caveat as modules/now-playing/ios/NowPlayingModule.swift.
    //
    // setQueue/play don't themselves report "track unplayable" (no
    // subscription, catalog ID doesn't exist, etc.) — that only surfaces
    // later via playbackState, so a resolved promise here means the command
    // was issued, not that audio is confirmed playing. UNTESTED, same
    // caveat as the rest of this file.
    AsyncFunction("play") { (catalogId: String, promise: Promise) in
      func startPlayback() {
        let player = MPMusicPlayerController.systemMusicPlayer
        player.setQueue(with: MPMusicPlayerStoreQueueDescriptor(storeIDs: [catalogId]))
        player.play()
        promise.resolve(nil)
      }

      if MPMediaLibrary.authorizationStatus() == .authorized {
        startPlayback()
      } else {
        MPMediaLibrary.requestAuthorization { status in
          if status == .authorized {
            startPlayback()
          } else {
            promise.reject("ERR_NOT_AUTHORIZED", "Apple Music library access was not granted")
          }
        }
      }
    }
  }
}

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

    // Plays a single Apple Music catalog track — see playCatalogIds below,
    // which this and playQueue both share.
    AsyncFunction("play") { (catalogId: String, promise: Promise) in
      self.playCatalogIds([catalogId], promise: promise)
    }

    // Plays catalogIds[0] immediately with the rest queued to follow it, on
    // the same shared systemMusicPlayer — used for the Music V2 "mix" card's
    // single Play button (src/features/musicV2/play.ts's playMusicV2Queue).
    // Unlike Spotify's App Remote, MPMusicPlayerStoreQueueDescriptor already
    // accepts a whole list of store IDs, so no separate per-track enqueue
    // calls are needed here.
    AsyncFunction("playQueue") { (catalogIds: [String], promise: Promise) in
      self.playCatalogIds(catalogIds, promise: promise)
    }
  }

  // Plays catalogIds on MPMusicPlayerController's shared systemMusicPlayer —
  // the same player instance modules/now-playing reads and controls, so
  // pause/resume/skip and the merge logic in src/lib/music/playback.ts pick
  // this up automatically once playback starts, with no extra wiring here.
  //
  // Gated by MPMediaLibrary's authorization, NOT SKCloudServiceController's
  // (requestAuthorization above) — the two are separate per Apple's docs,
  // same caveat as modules/now-playing/ios/NowPlayingModule.swift.
  //
  // setQueue/play don't themselves report "track unplayable" (no
  // subscription, catalog ID doesn't exist, etc.) — that only surfaces later
  // via playbackState, so this watches for the state actually reaching
  // .playing (or a bounded timeout) before resolving/rejecting, rather than
  // assuming the command succeeded. UNTESTED, same caveat as the rest of
  // this file.
  private func playCatalogIds(_ catalogIds: [String], promise: Promise) {
    func startPlayback() {
      let player = MPMusicPlayerController.systemMusicPlayer
      player.setQueue(with: MPMusicPlayerStoreQueueDescriptor(storeIDs: catalogIds))
      player.beginGeneratingPlaybackNotifications()

      var settled = false
      var observer: NSObjectProtocol?
      let finish: (Bool) -> Void = { success in
        guard !settled else { return }
        settled = true
        if let observer = observer { NotificationCenter.default.removeObserver(observer) }
        player.endGeneratingPlaybackNotifications()
        if success {
          promise.resolve(nil)
        } else {
          promise.reject("ERR_PLAYBACK_FAILED", "Playback did not start — check for an active Apple Music subscription and that this track is available in your storefront")
        }
      }

      observer = NotificationCenter.default.addObserver(
        forName: .MPMusicPlayerControllerPlaybackStateDidChange, object: player, queue: .main
      ) { _ in
        if player.playbackState == .playing { finish(true) }
      }

      player.play()
      // No subscription / an invalid catalog ID never fires a state change
      // at all, so this bounds the wait instead of hanging indefinitely.
      DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) {
        finish(player.playbackState == .playing)
      }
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

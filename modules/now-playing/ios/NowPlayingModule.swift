import ExpoModulesCore
import MediaPlayer

/**
 * Wraps MPMusicPlayerController.systemMusicPlayer — Apple Music / local
 * library playback ONLY. Apple's sandboxing means this can never see
 * Spotify or any other app's now-playing state on iOS (there is no public
 * "read any app's now-playing info" API, unlike Android's
 * MediaSessionManager) — Spotify-on-iOS now-playing keeps flowing through
 * modules/spotify-remote's own App Remote SDK path; see the merge logic in
 * src/lib/music/playback.ts.
 *
 * Authorization: MPMediaLibrary/MPMusicPlayerController access is gated by
 * MPMediaLibrary's OWN authorization system — a different one from
 * SKCloudServiceController's (modules/apple-music, used only to mint a
 * backend Music User Token). Both prompts are documented by Apple to read
 * NSAppleMusicUsageDescription, but granting one is NOT confirmed to grant
 * the other automatically — each needs its own requestAuthorization call.
 *
 * UNTESTED — same caveat as modules/apple-music/ios/AppleMusicModule.swift:
 * written against Apple's documented API surface, no iOS device available
 * in this session to build or run it on. In particular, verify on-device:
 *  - whether MPMediaLibrary.authorizationStatus() returns .authorized
 *    automatically once SKCloudServiceController is authorized (or vice
 *    versa), or whether both prompts actually appear independently.
 *  - that nowPlayingItem / MPMediaItemArtwork decode correctly for a
 *    locally-playing Apple Music track.
 */
public class NowPlayingModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoNowPlaying")

    Events("onNowPlayingChanged")

    Function("hasPermission") { () -> Bool in
      MPMediaLibrary.authorizationStatus() == .authorized
    }

    // Unlike the Android implementation, this truly awaits the system
    // prompt and resolves the real result — see the Kotlin doc comment on
    // requestPermission for why the two aren't equivalent despite sharing
    // a Promise<Boolean> signature.
    AsyncFunction("requestPermission") { (promise: Promise) in
      MPMediaLibrary.requestAuthorization { status in
        promise.resolve(status == .authorized)
      }
    }

    AsyncFunction("getNowPlaying") { (promise: Promise) in
      promise.resolve(self.currentTrack())
    }

    Function("play") { () -> Bool in
      guard MPMediaLibrary.authorizationStatus() == .authorized else { return false }
      MPMusicPlayerController.systemMusicPlayer.play()
      return true
    }

    Function("pause") { () -> Bool in
      guard MPMediaLibrary.authorizationStatus() == .authorized else { return false }
      MPMusicPlayerController.systemMusicPlayer.pause()
      return true
    }

    Function("skipNext") { () -> Bool in
      guard MPMediaLibrary.authorizationStatus() == .authorized else { return false }
      MPMusicPlayerController.systemMusicPlayer.skipToNextItem()
      return true
    }

    Function("skipPrevious") { () -> Bool in
      guard MPMediaLibrary.authorizationStatus() == .authorized else { return false }
      MPMusicPlayerController.systemMusicPlayer.skipToPreviousItem()
      return true
    }

    OnStartObserving("onNowPlayingChanged") {
      let player = MPMusicPlayerController.systemMusicPlayer
      NotificationCenter.default.addObserver(
        self, selector: #selector(self.handleChange),
        name: .MPMusicPlayerControllerNowPlayingItemDidChange, object: player
      )
      NotificationCenter.default.addObserver(
        self, selector: #selector(self.handleChange),
        name: .MPMusicPlayerControllerPlaybackStateDidChange, object: player
      )
      player.beginGeneratingPlaybackNotifications()
      self.emitCurrentTrack()
    }

    OnStopObserving("onNowPlayingChanged") {
      NotificationCenter.default.removeObserver(self)
      MPMusicPlayerController.systemMusicPlayer.endGeneratingPlaybackNotifications()
    }
  }

  @objc private func handleChange() {
    emitCurrentTrack()
  }

  // sendEvent needs a non-optional [String: Any?], but a dictionary's
  // VALUES may be nil — so "nothing playing" is sent as a nil value under a
  // wrapper key rather than as a nil body. JS unwraps `track` in
  // modules/now-playing/src/index.ts; NowPlayingModule.kt mirrors this same
  // envelope for the same reason (Kotlin's sendEvent Map overload also
  // requires a non-null Map<String, Any?>, not a nullable one).
  private func emitCurrentTrack() {
    sendEvent("onNowPlayingChanged", ["track": currentTrack()])
  }

  private func currentTrack() -> [String: Any?]? {
    guard MPMediaLibrary.authorizationStatus() == .authorized else { return nil }
    let player = MPMusicPlayerController.systemMusicPlayer
    guard let item = player.nowPlayingItem else { return nil }

    var artworkBase64: String? = nil
    if let artwork = item.artwork, let image = artwork.image(at: CGSize(width: 512, height: 512)),
       let data = image.pngData() {
      artworkBase64 = "data:image/png;base64," + data.base64EncodedString()
    }

    return [
      "trackName": item.title ?? "",
      "artistName": item.artist ?? "",
      "albumName": item.albumTitle,
      "artworkBase64": artworkBase64,
      "isPlaying": player.playbackState == .playing,
      // Always the Music app's own identifier — this module only ever sees
      // Apple Music / local library playback, never a third-party app.
      "sourcePackage": "com.apple.Music",
    ]
  }
}

import ExpoModulesCore
import SpotifyiOS
import UIKit

/**
 * Bridges Spotify's App Remote SDK (SpotifyiOS.xcframework, vendored by
 * scripts/fetch-sdk.js) for playback control — separate from the backend-
 * mediated Spotify OAuth connection used elsewhere in the app. See the
 * conversation this was built from: App Remote talks to the Spotify app
 * installed on-device via IPC, not the Web API, and needs its own
 * authorization handshake (app-remote-control scope only).
 *
 * Connecting is two-step on iOS: `authorizeAndPlayURI` opens the Spotify app,
 * which redirects back to our `redirectUri` with an access token in the URL.
 * `handleAuthRedirect` (called from JS once the app's existing Linking
 * listener — see navigation/index.tsx — catches that redirect) feeds the
 * token back in and completes the connection. The original JS promise from
 * `connect` only resolves once `appRemoteDidEstablishConnection` fires, not
 * when the Spotify app merely opens.
 */
public class SpotifyRemoteModule: Module {
  private var appRemote: SPTAppRemote?
  private var connectPromise: Promise?

  private func isSpotifyAppInstalled() -> Bool {
    guard let url = URL(string: "spotify:") else { return false }
    if Thread.isMainThread { return UIApplication.shared.canOpenURL(url) }
    return DispatchQueue.main.sync { UIApplication.shared.canOpenURL(url) }
  }

  public func definition() -> ModuleDefinition {
    Name("ExpoSpotifyRemote")

    Events("onPlayerStateChanged", "onConnectionStatusChanged")

    Function("isAvailable") { () -> Bool in
      self.isSpotifyAppInstalled()
    }

    AsyncFunction("connect") { (clientId: String, redirectUri: String, playUri: String, promise: Promise) in
      guard let redirectUrl = URL(string: redirectUri) else {
        promise.reject("ERR_INVALID_REDIRECT", "Invalid redirect URI: \(redirectUri)")
        return
      }
      guard self.isSpotifyAppInstalled() else {
        promise.reject("ERR_SPOTIFY_NOT_INSTALLED", "The Spotify app is not installed on this device")
        return
      }

      let configuration = SPTConfiguration(clientID: clientId, redirectURL: redirectUrl)
      let remote = self.appRemote ?? SPTAppRemote(configuration: configuration, logLevel: .debug)
      remote.delegate = self
      self.appRemote = remote
      self.connectPromise = promise

      if remote.connectionParameters.accessToken != nil {
        // Already authorized in a previous session — reconnect without
        // round-tripping through the Spotify app's auth UI again.
        remote.connect()
      } else {
        remote.authorizeAndPlayURI(playUri) { opened in
          if !opened {
            self.connectPromise = nil
            promise.reject("ERR_SPOTIFY_NOT_INSTALLED", "Could not open the Spotify app to authorize")
          }
          // On success, wait for handleAuthRedirect + the delegate callback —
          // `opened` only means the Spotify app launched, not that we're connected.
        }
      }
    }

    // Called from JS once the app's Linking listener catches the
    // `redirectUri` callback from the Spotify app (iOS-only step — Android's
    // built-in auth view never leaves our app, see the Kotlin module).
    Function("handleAuthRedirect") { (url: String) -> Bool in
      guard let remote = self.appRemote, let nsurl = URL(string: url),
            let params = remote.authorizationParameters(from: nsurl) else { return false }

      if let token = params[SPTAppRemoteAccessTokenKey] {
        remote.connectionParameters.accessToken = token
        remote.connect()
        return true
      }
      if let errorDescription = params[SPTAppRemoteErrorDescriptionKey] {
        self.connectPromise?.reject("ERR_AUTH", errorDescription)
        self.connectPromise = nil
      }
      return false
    }

    Function("disconnect") {
      self.appRemote?.disconnect()
    }

    AsyncFunction("play") { (uri: String, promise: Promise) in
      guard let playerAPI = self.appRemote?.playerAPI else {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify")
        return
      }
      playerAPI.play(uri) { _, error in
        if let error = error { promise.reject("ERR_PLAY", error.localizedDescription) }
        else { promise.resolve(true) }
      }
    }

    AsyncFunction("pause") { (promise: Promise) in
      guard let playerAPI = self.appRemote?.playerAPI else {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify")
        return
      }
      playerAPI.pause { _, error in
        if let error = error { promise.reject("ERR_PAUSE", error.localizedDescription) }
        else { promise.resolve(true) }
      }
    }

    AsyncFunction("resume") { (promise: Promise) in
      guard let playerAPI = self.appRemote?.playerAPI else {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify")
        return
      }
      playerAPI.resume { _, error in
        if let error = error { promise.reject("ERR_RESUME", error.localizedDescription) }
        else { promise.resolve(true) }
      }
    }

    AsyncFunction("skipNext") { (promise: Promise) in
      guard let playerAPI = self.appRemote?.playerAPI else {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify")
        return
      }
      playerAPI.skipToNext { _, error in
        if let error = error { promise.reject("ERR_SKIP", error.localizedDescription) }
        else { promise.resolve(true) }
      }
    }

    AsyncFunction("skipPrevious") { (promise: Promise) in
      guard let playerAPI = self.appRemote?.playerAPI else {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify")
        return
      }
      playerAPI.skipToPrevious { _, error in
        if let error = error { promise.reject("ERR_SKIP", error.localizedDescription) }
        else { promise.resolve(true) }
      }
    }

    AsyncFunction("getCurrentTrack") { (promise: Promise) in
      guard let playerAPI = self.appRemote?.playerAPI else {
        promise.resolve(nil as [String: Any]?)
        return
      }
      playerAPI.getPlayerState { result, error in
        guard error == nil, let state = result as? SPTAppRemotePlayerState else {
          promise.resolve(nil as [String: Any]?)
          return
        }
        promise.resolve(Self.playerStateToDict(state))
      }
    }
  }

  private static func playerStateToDict(_ state: SPTAppRemotePlayerState) -> [String: Any] {
    [
      "trackName": state.track.name,
      "artistName": state.track.artist.name,
      "isPaused": state.isPaused,
    ]
  }
}

extension SpotifyRemoteModule: SPTAppRemoteDelegate {
  public func appRemoteDidEstablishConnection(_ appRemote: SPTAppRemote) {
    appRemote.playerAPI?.delegate = self
    appRemote.playerAPI?.subscribeToPlayerState(nil)

    sendEvent("onConnectionStatusChanged", ["connected": true])
    connectPromise?.resolve(true)
    connectPromise = nil
  }

  public func appRemote(_ appRemote: SPTAppRemote, didFailConnectionAttemptWithError error: Error?) {
    sendEvent("onConnectionStatusChanged", ["connected": false])
    connectPromise?.reject("ERR_CONNECT", error?.localizedDescription ?? "Failed to connect")
    connectPromise = nil
  }

  public func appRemote(_ appRemote: SPTAppRemote, didDisconnectWithError error: Error?) {
    sendEvent("onConnectionStatusChanged", ["connected": false])
  }
}

extension SpotifyRemoteModule: SPTAppRemotePlayerStateDelegate {
  public func playerStateDidChange(_ playerState: SPTAppRemotePlayerState) {
    sendEvent("onPlayerStateChanged", Self.playerStateToDict(playerState))
  }
}

package expo.modules.spotifyremote

import com.spotify.android.appremote.api.ConnectionParams
import com.spotify.android.appremote.api.Connector
import com.spotify.android.appremote.api.SpotifyAppRemote
import com.spotify.protocol.types.PlayerState
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Bridges Spotify's App Remote SDK (app-remote-lib AAR, vendored by
 * scripts/fetch-sdk.js) for playback control — separate from the backend-
 * mediated Spotify OAuth connection used elsewhere in the app.
 *
 * Unlike iOS, Android's `showAuthView(true)` lets App Remote handle the
 * `app-remote-control` authorization entirely inside its own system dialog —
 * there's no redirect back through our app to catch, so no Linking wiring is
 * needed here (contrast with SpotifyRemoteModule.swift's handleAuthRedirect).
 */
class SpotifyRemoteModule : Module() {
  private var appRemote: SpotifyAppRemote? = null

  private val context
    get() = appContext.reactContext ?: throw Exception("React context unavailable")

  override fun definition() = ModuleDefinition {
    Name("ExpoSpotifyRemote")

    Events("onPlayerStateChanged", "onConnectionStatusChanged")

    Function("isAvailable") {
      SpotifyAppRemote.isSpotifyInstalled(context)
    }

    // `playUri` is accepted for parity with the iOS signature (see
    // SpotifyRemoteModule.swift) but unused here — Android's built-in auth
    // view doesn't start playback as part of connecting; call play() after.
    AsyncFunction("connect") { clientId: String, redirectUri: String, _playUri: String, promise: Promise ->
      if (!SpotifyAppRemote.isSpotifyInstalled(context)) {
        promise.reject("ERR_SPOTIFY_NOT_INSTALLED", "The Spotify app is not installed on this device", null)
        return@AsyncFunction
      }

      val params = ConnectionParams.Builder(clientId)
        .setRedirectUri(redirectUri)
        .showAuthView(true)
        .build()

      SpotifyAppRemote.connect(context, params, object : Connector.ConnectionListener {
        override fun onConnected(remote: SpotifyAppRemote) {
          appRemote = remote
          remote.playerApi.subscribeToPlayerState().setEventCallback { state ->
            sendEvent("onPlayerStateChanged", playerStateToMap(state))
          }
          sendEvent("onConnectionStatusChanged", mapOf("connected" to true))
          promise.resolve(true)
        }

        override fun onFailure(error: Throwable) {
          sendEvent("onConnectionStatusChanged", mapOf("connected" to false))
          promise.reject("ERR_CONNECT", error.message ?: "Failed to connect", error)
        }
      })
    }

    Function("disconnect") {
      appRemote?.let { SpotifyAppRemote.disconnect(it) }
      appRemote = null
    }

    AsyncFunction("play") { uri: String, promise: Promise ->
      val api = appRemote?.playerApi
      if (api == null) {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify", null)
        return@AsyncFunction
      }
      api.play(uri)
        .setResultCallback { promise.resolve(true) }
        .setErrorCallback { promise.reject("ERR_PLAY", it.message ?: "Failed to play", it) }
    }

    AsyncFunction("pause") { promise: Promise ->
      val api = appRemote?.playerApi
      if (api == null) {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify", null)
        return@AsyncFunction
      }
      api.pause()
        .setResultCallback { promise.resolve(true) }
        .setErrorCallback { promise.reject("ERR_PAUSE", it.message ?: "Failed to pause", it) }
    }

    AsyncFunction("resume") { promise: Promise ->
      val api = appRemote?.playerApi
      if (api == null) {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify", null)
        return@AsyncFunction
      }
      api.resume()
        .setResultCallback { promise.resolve(true) }
        .setErrorCallback { promise.reject("ERR_RESUME", it.message ?: "Failed to resume", it) }
    }

    AsyncFunction("skipNext") { promise: Promise ->
      val api = appRemote?.playerApi
      if (api == null) {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify", null)
        return@AsyncFunction
      }
      api.skipNext()
        .setResultCallback { promise.resolve(true) }
        .setErrorCallback { promise.reject("ERR_SKIP", it.message ?: "Failed to skip", it) }
    }

    AsyncFunction("skipPrevious") { promise: Promise ->
      val api = appRemote?.playerApi
      if (api == null) {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify", null)
        return@AsyncFunction
      }
      api.skipPrevious()
        .setResultCallback { promise.resolve(true) }
        .setErrorCallback { promise.reject("ERR_SKIP", it.message ?: "Failed to skip", it) }
    }

    AsyncFunction("getCurrentTrack") { promise: Promise ->
      val api = appRemote?.playerApi
      if (api == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      api.getPlayerState()
        .setResultCallback { state -> promise.resolve(playerStateToMap(state)) }
        .setErrorCallback { promise.reject("ERR_STATE", it.message ?: "Failed to get player state", it) }
    }
  }

  private fun playerStateToMap(state: PlayerState): Map<String, Any?> = mapOf(
    "trackName" to state.track?.name,
    "artistName" to state.track?.artist?.name,
    "isPaused" to state.isPaused,
  )
}

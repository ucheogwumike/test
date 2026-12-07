package expo.modules.spotifyremote

import android.util.Log
import com.spotify.android.appremote.api.ConnectionParams
import com.spotify.android.appremote.api.ContentApi
import com.spotify.android.appremote.api.Connector
import com.spotify.android.appremote.api.SpotifyAppRemote
import com.spotify.protocol.types.ListItem
import com.spotify.protocol.types.PlayerState
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// JS console.log doesn't reach logcat in this project's release builds (the
// bridge that forwards it isn't active there) — android.util.Log is the only
// way to see what's actually happening on this side during release testing.
private const val TAG = "ReviSpotifyRemote"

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

  // SpotifyAppRemote.connect() with showAuthView(true) needs to launch the
  // SDK's own auth Activity — starting that from a plain Application-level
  // Context (reactContext above) rather than an Activity is a known way for
  // this SDK to silently stall and never call back onConnected/onFailure at
  // all, instead of throwing. Only used for the connect() call below.
  private val currentActivity
    get() = appContext.currentActivity ?: throw Exception("No current activity to connect from")

  override fun definition() = ModuleDefinition {
    Name("ExpoSpotifyRemote")

    Events("onPlayerStateChanged", "onConnectionStatusChanged")

    Function("isAvailable") {
      val installed = SpotifyAppRemote.isSpotifyInstalled(context)
      Log.d(TAG, "isAvailable() -> $installed")
      installed
    }

    // `playUri` is accepted for parity with the iOS signature (see
    // SpotifyRemoteModule.swift) but unused here — Android's built-in auth
    // view doesn't start playback as part of connecting; call play() after.
    AsyncFunction("connect") { clientId: String, redirectUri: String, _playUri: String, promise: Promise ->
      Log.d(TAG, "connect() clientId=$clientId redirectUri=$redirectUri")

      if (!SpotifyAppRemote.isSpotifyInstalled(context)) {
        Log.e(TAG, "connect() failed: Spotify app not installed")
        promise.reject("ERR_SPOTIFY_NOT_INSTALLED", "The Spotify app is not installed on this device", null)
        return@AsyncFunction
      }

      val params = ConnectionParams.Builder(clientId)
        .setRedirectUri(redirectUri)
        .showAuthView(true)
        .build()

      try {
        SpotifyAppRemote.connect(currentActivity, params, object : Connector.ConnectionListener {
          override fun onConnected(remote: SpotifyAppRemote) {
            Log.d(TAG, "connect() onConnected")
            appRemote = remote
            remote.playerApi.subscribeToPlayerState().setEventCallback { state ->
              sendEvent("onPlayerStateChanged", playerStateToMap(state))
            }
            sendEvent("onConnectionStatusChanged", mapOf("connected" to true))
            promise.resolve(true)
          }

          override fun onFailure(error: Throwable) {
            Log.e(TAG, "connect() onFailure: ${error.javaClass.name}: ${error.message}", error)
            sendEvent("onConnectionStatusChanged", mapOf("connected" to false))
            promise.reject("ERR_CONNECT", "${error.javaClass.simpleName}: ${error.message}", error)
          }
        })
      } catch (e: Throwable) {
        Log.e(TAG, "connect() threw synchronously: ${e.javaClass.name}: ${e.message}", e)
        promise.reject("ERR_CONNECT", "${e.javaClass.simpleName}: ${e.message}", e)
      }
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

    // Plays uris[0] immediately, then enqueues the rest one at a time so
    // they play back-to-back after it — used for the Music V2 "mix" card's
    // single Play button, since App Remote has no "play this list" call,
    // only play-one + queue-one. If an enqueue fails partway, the tracks
    // already queued still play; this resolves once every enqueue has been
    // attempted (best-effort, same as the iOS side).
    AsyncFunction("queueTracks") { uris: List<String>, promise: Promise ->
      val api = appRemote?.playerApi
      if (api == null) {
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify", null)
        return@AsyncFunction
      }
      val first = uris.firstOrNull()
      if (first == null) {
        promise.resolve(true)
        return@AsyncFunction
      }
      api.play(first)
        .setResultCallback {
          val rest = uris.drop(1)
          if (rest.isEmpty()) {
            promise.resolve(true)
            return@setResultCallback
          }
          var remaining = rest.size
          rest.forEach { uri ->
            api.queue(uri)
              .setResultCallback { remaining--; if (remaining == 0) promise.resolve(true) }
              .setErrorCallback { remaining--; if (remaining == 0) promise.resolve(true) }
          }
        }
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

    // "Favorites" (src/screens/app/resources/MusicLibrary.tsx) — a curated
    // mix of recently played + personal recommendations, not a literal list
    // of the user's playlists (no App Remote call does that — see the
    // Playlists tab, which is backend-sourced instead).
    AsyncFunction("getRecommendedContent") { promise: Promise ->
      val api = appRemote?.contentApi
      if (api == null) {
        Log.e(TAG, "getRecommendedContent() failed: contentApi is null (not connected)")
        promise.reject("ERR_NOT_CONNECTED", "Not connected to Spotify", null)
        return@AsyncFunction
      }
      api.getRecommendedContentItems(ContentApi.ContentType.DEFAULT)
        .setResultCallback { listItems ->
          Log.d(TAG, "getRecommendedContent() -> ${listItems.items.size} items")
          promise.resolve(listItems.items.map(::listItemToMap))
        }
        .setErrorCallback {
          Log.e(TAG, "getRecommendedContent() onError: ${it.javaClass.name}: ${it.message}", it)
          promise.reject("ERR_CONTENT", "${it.javaClass.simpleName}: ${it.message}", it)
        }
    }
  }

  private fun playerStateToMap(state: PlayerState): Map<String, Any?> = mapOf(
    "trackName" to state.track?.name,
    "artistName" to state.track?.artist?.name,
    "isPaused" to state.isPaused,
  )

  private fun listItemToMap(item: ListItem): Map<String, Any?> = mapOf(
    "uri" to item.uri,
    "title" to item.title,
    "subtitle" to item.subtitle,
    "isPlayable" to item.playable,
    "isContainer" to item.hasChildren,
  )
}

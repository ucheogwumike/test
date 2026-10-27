package expo.modules.nowplaying

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream

/**
 * Reads and controls whatever app currently owns the active media session —
 * Spotify, YouTube Music, podcast apps, etc. — via the platform
 * MediaSessionManager/MediaController APIs. Requires "notification access"
 * (NowPlayingListenerService), a special access granted in system Settings,
 * not a runtime permission dialog — same category as focus-mode's DND
 * access, except this one needs NO manifest <uses-permission> (see
 * AndroidManifest.xml's comment).
 *
 * Deliberately does NOT require the Spotify App Remote SDK / its own OAuth
 * handshake (modules/spotify-remote) — this sees any app's session once
 * notification access is granted, which is why src/lib/music/playback.ts
 * prefers this module over spotify-remote on Android.
 */
class NowPlayingModule : Module() {

  private val context: Context
    get() = appContext.reactContext ?: throw Exception("React context unavailable")

  private val componentName: ComponentName
    get() = ComponentName(context, NowPlayingListenerService::class.java)

  private var sessionsListener: MediaSessionManager.OnActiveSessionsChangedListener? = null
  private var controllerCallback: MediaController.Callback? = null
  private var observedController: MediaController? = null
  private var lastSnapshot: Map<String, Any?>? = null

  override fun definition() = ModuleDefinition {
    Name("ExpoNowPlaying")

    Events("onNowPlayingChanged")

    Function("hasPermission") { hasNotificationAccess() }

    // Fire-and-forget, like focus-mode/screen-time's requestPermission —
    // resolves true once the Settings screen was successfully launched, NOT
    // once access is actually granted (we have no way to know that until the
    // app returns to foreground and the JS layer calls hasPermission() again).
    // Wrapped in a Promise only so the TS signature matches iOS's
    // requestPermission, which DOES await a real result (see
    // NowPlayingModule.swift) — the two are not equivalent despite the
    // shared type.
    AsyncFunction("requestPermission") { promise: Promise ->
      promise.resolve(openNotificationAccessSettings())
    }

    AsyncFunction("getNowPlaying") { promise: Promise ->
      promise.resolve(bestController()?.let(::controllerToTrack))
    }

    Function("play") { withTransportControls { it.play() } }
    Function("pause") { withTransportControls { it.pause() } }
    Function("skipNext") { withTransportControls { it.skipToNext() } }
    Function("skipPrevious") { withTransportControls { it.skipToPrevious() } }

    OnStartObserving("onNowPlayingChanged") {
      val listener = MediaSessionManager.OnActiveSessionsChangedListener { emitIfChanged() }
      sessionsListener = listener
      try {
        sessionManager().addOnActiveSessionsChangedListener(listener, componentName)
      } catch (e: SecurityException) {
        // Not granted yet — JS calls requestPermission(), then hasPermission()
        // again on foreground; there's nothing to listen to until then.
      }
      emitIfChanged()
    }

    OnStopObserving("onNowPlayingChanged") {
      sessionsListener?.let { sessionManager().removeOnActiveSessionsChangedListener(it) }
      sessionsListener = null
      attachControllerCallback(null)
      lastSnapshot = null
    }
  }

  // ── Permission ────────────────────────────────────────────────────────────

  private fun hasNotificationAccess(): Boolean {
    val flat = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      ?: return false
    return flat.splitToSequence(":").any { ComponentName.unflattenFromString(it) == componentName }
  }

  private fun openNotificationAccessSettings(): Boolean {
    // ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS (API 30+) jumps straight to
    // this app's toggle row, same spirit as screen-time's package: URI trick
    // for usage access — but this action/extra pair is Settings-app
    // dependent (AOSP-documented, not guaranteed on every OEM skin), so it's
    // wrapped with a fallback to the plain list screen exactly like
    // screen-time's requestPermission().
    val detail = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).apply {
      putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, componentName.flattenToString())
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
    }
    return try {
      context.startActivity(detail)
      true
    } catch (_: Exception) {
      try {
        context.startActivity(
          Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
          },
        )
        true
      } catch (_: Exception) {
        false
      }
    }
  }

  // ── Session lookup ───────────────────────────────────────────────────────

  private fun sessionManager() =
    context.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager

  private fun activeControllers(): List<MediaController> {
    if (!hasNotificationAccess()) return emptyList()
    return try {
      sessionManager().getActiveSessions(componentName)
    } catch (e: SecurityException) {
      emptyList()
    }
  }

  // Prefer whichever session is actually playing; getActiveSessions() has no
  // documented strict ordering guarantee, so falling back to "first" when
  // none are playing is best-effort, not exact.
  private fun bestController(): MediaController? {
    val controllers = activeControllers()
    return controllers.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }
      ?: controllers.firstOrNull()
  }

  private fun withTransportControls(action: (MediaController.TransportControls) -> Unit): Boolean {
    val controller = bestController() ?: return false
    action(controller.transportControls)
    return true
  }

  // ── Mapping ───────────────────────────────────────────────────────────────

  private fun controllerToTrack(controller: MediaController): Map<String, Any?>? {
    val metadata = controller.metadata ?: return null
    return mapOf(
      "trackName" to (metadata.getString(MediaMetadata.METADATA_KEY_TITLE) ?: ""),
      "artistName" to (metadata.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: ""),
      "albumName" to metadata.getString(MediaMetadata.METADATA_KEY_ALBUM),
      "artworkBase64" to bitmapToBase64(
        metadata.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
          ?: metadata.getBitmap(MediaMetadata.METADATA_KEY_ART),
      ),
      "isPlaying" to (controller.playbackState?.state == PlaybackState.STATE_PLAYING),
      "sourcePackage" to controller.packageName,
    )
  }

  private fun bitmapToBase64(bitmap: Bitmap?): String? {
    if (bitmap == null) return null
    return try {
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) {
      null
    }
  }

  // ── Live updates ─────────────────────────────────────────────────────────

  private fun emitIfChanged() {
    val controller = bestController()
    val snapshot = controller?.let(::controllerToTrack)
    if (snapshot != lastSnapshot) {
      lastSnapshot = snapshot
      // sendEvent's Map overload requires a non-null *map*, but a map's
      // VALUES may be null — so "nothing playing" is sent as a null value
      // under a wrapper key rather than a null body. JS unwraps `track` in
      // modules/now-playing/src/index.ts; NowPlayingModule.swift mirrors
      // this same envelope for the same reason (Swift's sendEvent also
      // requires a non-optional [String: Any?], not Any?).
      sendEvent("onNowPlayingChanged", mapOf("track" to snapshot))
    }
    attachControllerCallback(controller)
  }

  private fun attachControllerCallback(controller: MediaController?) {
    if (controller?.sessionToken == observedController?.sessionToken) return
    observedController?.let { old -> controllerCallback?.let { old.unregisterCallback(it) } }
    observedController = controller
    if (controller == null) return
    val callback = object : MediaController.Callback() {
      override fun onPlaybackStateChanged(state: PlaybackState?) = emitIfChanged()
      override fun onMetadataChanged(metadata: MediaMetadata?) = emitIfChanged()
      override fun onSessionDestroyed() = emitIfChanged()
    }
    controllerCallback = callback
    controller.registerCallback(callback)
  }
}

package expo.modules.nowplaying

import android.service.notification.NotificationListenerService
import android.util.Log

private const val TAG = "ReviNowPlayingListener"

/**
 * Marker service only (see AndroidManifest.xml for why) — deliberately does
 * not override onNotificationPosted. NowPlayingModule talks to
 * MediaSessionManager directly using this class's ComponentName; it never
 * needs a live reference to a running instance of this service.
 */
class NowPlayingListenerService : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    Log.d(TAG, "onListenerConnected")
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    Log.d(TAG, "onListenerDisconnected")
  }
}

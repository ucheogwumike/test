package expo.modules.focusmode

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Toggles Do Not Disturb so other apps' notifications stay quiet while Reviel is in
 * the foreground. Changing the interruption filter requires "Do Not Disturb access",
 * a special access the user grants in system Settings (like usage access) — it is not
 * a runtime permission prompt.
 *
 * We use INTERRUPTION_FILTER_PRIORITY rather than _NONE so alarms and calls still get
 * through; silencing those is rarely what a user wants and is easy to leave stuck on.
 */
class FocusModeModule : Module() {

  private val context: Context
    get() = appContext.reactContext ?: throw Exception("React context unavailable")

  private val notificationManager: NotificationManager
    get() = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  override fun definition() = ModuleDefinition {
    Name("ExpoFocusMode")

    // Has the user granted DND access in Settings?
    Function("hasDndAccess") {
      notificationManager.isNotificationPolicyAccessGranted
    }

    // Opens the system screen where DND access is granted.
    Function("requestDndAccess") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      context.startActivity(intent)
    }

    // Turn focus (DND) on or off. Returns false if access hasn't been granted, so the
    // JS layer can prompt instead of silently doing nothing.
    Function("setFocus") { on: Boolean ->
      if (!notificationManager.isNotificationPolicyAccessGranted) return@Function false
      notificationManager.setInterruptionFilter(
        if (on) NotificationManager.INTERRUPTION_FILTER_PRIORITY
        else NotificationManager.INTERRUPTION_FILTER_ALL,
      )
      true
    }

    // Whether DND is currently active (any filter other than "allow all").
    Function("isFocusOn") {
      notificationManager.isNotificationPolicyAccessGranted &&
        notificationManager.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
    }
  }
}

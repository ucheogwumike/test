package expo.modules.screentime

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Calendar

class ScreenTimeModule : Module() {

  private val context: Context
    get() = appContext.reactContext ?: throw Exception("React context unavailable")

  override fun definition() = ModuleDefinition {
    Name("ExpoScreenTime")

    // Synchronous permission check
    Function("hasPermission") {
      hasUsagePermission()
    }

    // Opens Android Settings → Usage Access page; user must grant manually
    Function("requestPermission") {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      context.startActivity(intent)
    }

    // Returns daily stats. Resolves immediately if permission is missing.
    AsyncFunction("getDailyStats") { ->
      if (!hasUsagePermission()) {
        return@AsyncFunction mapOf(
          "hasPermission" to false,
          "totalScreenTimeMs" to 0L,
          "lateNightUsageMs" to 0L,
          "doomscrollingSessions" to 0,
        )
      }
      getDailyStats()
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  private fun hasUsagePermission(): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        android.os.Process.myUid(),
        context.packageName,
      )
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        android.os.Process.myUid(),
        context.packageName,
      )
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  private fun getDailyStats(): Map<String, Any> {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager

    val now = Calendar.getInstance()
    val endTime = now.timeInMillis

    // Midnight today
    val dayStart = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    // 10 pm — yesterday's if current hour < 22, else today's
    val lateNightStart = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 22)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
      if (now.get(Calendar.HOUR_OF_DAY) < 22) {
        add(Calendar.DAY_OF_MONTH, -1)
      }
    }.timeInMillis

    // Total daily screen time
    val dailyStats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, dayStart, endTime)
    val totalMs = dailyStats.filter { it.totalTimeInForeground > 0 }
                            .sumOf { it.totalTimeInForeground }

    // Late-night screen time — must use events because queryUsageStats with INTERVAL_DAILY
    // always returns the full-day total regardless of the queried start time.
    val lateEvents = usm.queryEvents(lateNightStart, endTime)
    val lateFgTs = mutableMapOf<String, Long>()
    var lateNightMs = 0L
    val lateEvent = UsageEvents.Event()
    while (lateEvents.hasNextEvent()) {
      lateEvents.getNextEvent(lateEvent)
      when (lateEvent.eventType) {
        UsageEvents.Event.MOVE_TO_FOREGROUND -> lateFgTs[lateEvent.packageName] = lateEvent.timeStamp
        UsageEvents.Event.MOVE_TO_BACKGROUND -> {
          val fg = lateFgTs.remove(lateEvent.packageName) ?: continue
          lateNightMs += lateEvent.timeStamp - fg
        }
      }
    }
    // Any app still in foreground at query time
    lateFgTs.forEach { (_, fgStart) -> lateNightMs += endTime - fgStart }

    // Doomscrolling: app sessions shorter than 3 minutes over the last 6 hours.
    // Each such short session = one "open and immediately leave" micro-use.
    val recentStart = endTime - 6 * 60 * 60_000L
    val foregroundTs = mutableMapOf<String, Long>()
    var doomscrollCount = 0
    val minSession = 5_000L        // ignore accidental taps < 5 s
    val maxSession = 3 * 60_000L   // anything < 3 min counts as doomscrolling

    val events = usm.queryEvents(recentStart, endTime)
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      when (event.eventType) {
        UsageEvents.Event.MOVE_TO_FOREGROUND -> foregroundTs[event.packageName] = event.timeStamp
        UsageEvents.Event.MOVE_TO_BACKGROUND -> {
          val fg = foregroundTs.remove(event.packageName) ?: continue
          val duration = event.timeStamp - fg
          if (duration in minSession..maxSession) doomscrollCount++
        }
      }
    }

    return mapOf(
      "hasPermission" to true,
      "totalScreenTimeMs" to totalMs,
      "lateNightUsageMs" to lateNightMs,
      "doomscrollingSessions" to doomscrollCount,
    )
  }
}

package expo.modules.screentime

import android.Manifest
import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.ByteArrayOutputStream
import java.util.Calendar

// ── Option records ──────────────────────────────────────────────────────────

class SessionsOptions : Record {
  // Epoch millis. Default range is midnight-today → now.
  @Field val start: Long? = null
  @Field val end: Long? = null
  // Include system / launcher / this app in the timeline. Default false.
  @Field val includeSystemApps: Boolean = false
}

class ScreenSummaryOptions : Record {
  @Field val start: Long? = null
  @Field val end: Long? = null
}

class InstalledAppsOptions : Record {
  // Icons are PNG base64 and add weight; opt in only when you need them.
  @Field val includeIcons: Boolean = false
}

/**
 * Raw on-device usage provider. This module intentionally contains NO behavioural
 * analysis — it hands JavaScript a clean session timeline and lets the analytics
 * engine derive screen time, night usage, doomscrolling, focus score, etc. That
 * way the algorithms can change without recompiling native code.
 */
class ScreenTimeModule : Module() {

  private val context: Context
    get() = appContext.reactContext ?: throw Exception("React context unavailable")

  override fun definition() = ModuleDefinition {
    Name("ExpoScreenTime")

    Function("hasPermission") { hasUsagePermission() }

    Function("requestPermission") {
      // Most OEMs honor a package: URI here and open Reviel's own toggle row
      // directly, skipping the full app list — there's no way to make the app
      // sort higher in that list itself, so jump past it instead.
      val deepLink = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
        data = Uri.parse("package:${context.packageName}")
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      try {
        context.startActivity(deepLink)
      } catch (_: Exception) {
        val fallback = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        context.startActivity(fallback)
      }
    }

    // Raw foreground app sessions reconstructed from usage events.
    AsyncFunction("getSessions") { options: SessionsOptions? ->
      if (!hasUsagePermission()) return@AsyncFunction emptyList<Map<String, Any>>()
      getSessions(options ?: SessionsOptions())
    }

    // Device-level screen-on time and unlock count.
    AsyncFunction("getScreenSummary") { options: ScreenSummaryOptions? ->
      if (!hasUsagePermission()) {
        return@AsyncFunction mapOf("screenOnMs" to 0L, "unlockCount" to 0)
      }
      getScreenSummary(options ?: ScreenSummaryOptions())
    }

    // Launchable apps with display names and (optionally) icons, for joining
    // package ids in the timeline to human-friendly labels.
    AsyncFunction("getInstalledApps") { options: InstalledAppsOptions? ->
      getInstalledApps(options ?: InstalledAppsOptions())
    }
  }

  // ── Permission ────────────────────────────────────────────────────────────

  private fun hasUsagePermission(): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), context.packageName,
      )
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), context.packageName,
      )
    }
    // MODE_DEFAULT means "defer to the manifest permission" — it's commonly
    // returned even when usage access is actually granted, so fall back to a real
    // permission check rather than treating it as denied.
    return when (mode) {
      AppOpsManager.MODE_ALLOWED -> true
      AppOpsManager.MODE_DEFAULT ->
        context.checkPermission(
          Manifest.permission.PACKAGE_USAGE_STATS,
          android.os.Process.myPid(), android.os.Process.myUid(),
        ) == PackageManager.PERMISSION_GRANTED
      else -> false
    }
  }

  // ── Sessions ──────────────────────────────────────────────────────────────

  private fun ignoredPackages(): Set<String> = setOf(
    "android",
    "com.android.systemui",
    "com.google.android.googlequicksearchbox",
    "com.android.launcher",
    "com.android.launcher3",
    "com.google.android.apps.nexuslauncher",
    "com.sec.android.app.launcher",
    context.packageName,
  )

  private fun getSessions(opts: SessionsOptions): List<Map<String, Any>> {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager

    val endTime = opts.end ?: System.currentTimeMillis()
    val startTime = opts.start ?: startOfDay()
    val ignored = if (opts.includeSystemApps) emptySet() else ignoredPackages()

    val sessions = ArrayList<Map<String, Any>>()

    // Only one app is truly foreground at a time. Track the current one and close
    // its session when another app resumes, it pauses, or the screen goes off.
    var curPkg: String? = null
    var curStart = 0L

    fun close(end: Long) {
      val pkg = curPkg ?: return
      curPkg = null
      if (pkg in ignored) return
      val s = maxOf(curStart, startTime)
      val duration = end - s
      if (duration <= 0) return
      sessions.add(mapOf(
        "packageName" to pkg,
        "start" to s,
        "end" to end,
        "durationMs" to duration,
      ))
    }

    val events = usm.queryEvents(startTime, endTime)
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED -> {
          if (curPkg != event.packageName) {
            close(event.timeStamp)
            curPkg = event.packageName
            curStart = event.timeStamp
          }
        }
        UsageEvents.Event.ACTIVITY_PAUSED ->
          if (curPkg == event.packageName) close(event.timeStamp)
        UsageEvents.Event.SCREEN_NON_INTERACTIVE,
        UsageEvents.Event.KEYGUARD_SHOWN,
        UsageEvents.Event.DEVICE_SHUTDOWN -> close(event.timeStamp)
      }
    }
    close(endTime)
    return sessions
  }

  // ── Screen summary ──────────────────────────────────────────────────────────

  private fun getScreenSummary(opts: ScreenSummaryOptions): Map<String, Any> {
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val endTime = opts.end ?: System.currentTimeMillis()
    val startTime = opts.start ?: startOfDay()

    var screenOnMs = 0L
    var unlockCount = 0
    var onSince: Long? = null

    val events = usm.queryEvents(startTime, endTime)
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      when (event.eventType) {
        UsageEvents.Event.SCREEN_INTERACTIVE ->
          if (onSince == null) onSince = event.timeStamp
        UsageEvents.Event.SCREEN_NON_INTERACTIVE,
        UsageEvents.Event.DEVICE_SHUTDOWN -> {
          // Screen was already on when the window opened.
          val from = onSince ?: startTime
          screenOnMs += event.timeStamp - from
          onSince = null
        }
        UsageEvents.Event.KEYGUARD_HIDDEN -> unlockCount++
      }
    }
    if (onSince != null) screenOnMs += endTime - onSince!!

    return mapOf("screenOnMs" to screenOnMs, "unlockCount" to unlockCount)
  }

  // ── Installed apps ────────────────────────────────────────────────────────

  private fun getInstalledApps(opts: InstalledAppsOptions): List<Map<String, Any>> {
    val pm = context.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val resolved = pm.queryIntentActivities(launcher, 0)

    val seen = HashSet<String>()
    val apps = ArrayList<Map<String, Any>>()
    for (info in resolved) {
      val pkg = info.activityInfo.packageName
      if (!seen.add(pkg)) continue
      val entry = HashMap<String, Any>()
      entry["packageName"] = pkg
      entry["appName"] = info.loadLabel(pm).toString()
      if (opts.includeIcons) {
        drawableToPngBase64(info.loadIcon(pm))?.let { entry["icon"] = it }
      }
      apps.add(entry)
    }
    return apps
  }

  private fun drawableToPngBase64(drawable: Drawable): String? {
    return try {
      val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
        drawable.bitmap
      } else {
        val w = drawable.intrinsicWidth.takeIf { it > 0 } ?: 96
        val h = drawable.intrinsicHeight.takeIf { it > 0 } ?: 96
        Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { bmp ->
          val canvas = Canvas(bmp)
          drawable.setBounds(0, 0, canvas.width, canvas.height)
          drawable.draw(canvas)
        }
      }
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) {
      null
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private fun startOfDay(): Long = Calendar.getInstance().apply {
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
  }.timeInMillis
}

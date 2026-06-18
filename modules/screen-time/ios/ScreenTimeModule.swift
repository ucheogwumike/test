import ExpoModulesCore

// iOS Screen Time API (ScreenTime.framework / DeviceActivity) requires the
// Family Controls entitlement which Apple only grants on request.
// Third-party apps cannot read system-wide screen time without it.
// This stub returns hasPermission: false so the UI can hide these signals on iOS.
public class ScreenTimeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoScreenTime")

    Function("hasPermission") { () -> Bool in
      return false
    }

    Function("requestPermission") {
      // No-op — cannot open Screen Time settings without Family Controls entitlement
    }

    AsyncFunction("getDailyStats") { () -> [String: Any] in
      return [
        "hasPermission": false,
        "totalScreenTimeMs": 0,
        "lateNightUsageMs": 0,
        "doomscrollingSessions": 0,
      ]
    }
  }
}

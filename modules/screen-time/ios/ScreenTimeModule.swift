import ExpoModulesCore

// iOS Screen Time (ScreenTime.framework / DeviceActivity) requires the Family
// Controls entitlement, which Apple only grants on request. Third-party apps
// cannot read system-wide usage without it, so every primitive returns empty and
// hasPermission stays false — the JS analytics layer degrades gracefully.
public class ScreenTimeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoScreenTime")

    Function("hasPermission") { () -> Bool in false }

    Function("requestPermission") {
      // No-op — cannot open Screen Time settings without Family Controls.
    }

    AsyncFunction("getSessions") { (_: [String: Any]?) -> [[String: Any]] in
      []
    }

    AsyncFunction("getScreenSummary") { (_: [String: Any]?) -> [String: Any] in
      ["screenOnMs": 0, "unlockCount": 0]
    }

    AsyncFunction("getInstalledApps") { (_: [String: Any]?) -> [[String: Any]] in
      []
    }
  }
}

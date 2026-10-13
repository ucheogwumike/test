require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'ExpoSpotifyRemote'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = { :type => 'MIT' }
  s.author         = { 'Reviel' => '' }
  s.homepage       = 'https://reviel.app'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Spotify's SpotifyiOS.xcframework, vendored by scripts/fetch-sdk.js (not
  # committed to git — it's Spotify's binary, pulled from their public repo).
  # CocoaPods requires vendored_frameworks/source_files patterns to stay
  # within the podspec's own directory: a relative "../vendor/..." pattern
  # is silently dropped (no match, no warning), an absolute path is a hard
  # validation error ("File patterns must be relative and cannot start
  # with a slash"), and a symlink into the pod root isn't followed either
  # (Pod::Sandbox::PathList builds its file list without traversing
  # symlinked directories). So the xcframework has to physically live
  # under ios/ — see scripts/fetch-sdk.js, which writes it directly to
  # ios/vendor/SpotifyiOS.xcframework (Android's .aar stays under the
  # shared ../vendor/android, which isn't subject to this constraint).
  #
  # `s.vendored_frameworks` is declared (CocoaPods uses it to validate the
  # podspec and for `pod spec lint`), but this project's CocoaPods version
  # never actually wires its "[CP] Copy XCFrameworks" phase or framework
  # search path into any target or the Pods.xcodeproj at all when the
  # vendoring pod's own Swift source is what imports it (as opposed to a
  # separate consuming target) — confirmed empirically: zero references to
  # "SpotifyiOS" anywhere in Pods.xcodeproj/project.pbxproj after install.
  # So the search path and link flag below are set explicitly rather than
  # relying on that automatic handling.
  vendored_framework = File.join(__dir__, 'vendor', 'SpotifyiOS.xcframework')
  if File.exist?(vendored_framework)
    s.vendored_frameworks = 'vendor/SpotifyiOS.xcframework'
    # pod_target_xcconfig covers compiling this pod's own Swift (`import
    # SpotifyiOS`); user_target_xcconfig is also needed because the final
    # app target does its own link step and needs the same search path to
    # resolve the `-framework SpotifyiOS` this pod's OTHER_LDFLAGS pulls in
    # (confirmed via "ld: warning: ... framework 'SpotifyiOS' not found"
    # followed by undefined symbols when only pod_target_xcconfig was set).
    # $(inherited) is required on these — an [sdk=...] conditional key takes
    # precedence over the unconditional FRAMEWORK_SEARCH_PATHS for a matching
    # build, so without it this *replaces* rather than extends the list,
    # silently dropping every other pod's search path (e.g. AppsFlyerLib's)
    # for that SDK and breaking their linking instead of just ours.
    xcframework_search_paths = {
      'FRAMEWORK_SEARCH_PATHS[sdk=iphoneos*]' => '$(inherited) "$(PODS_ROOT)/../../modules/spotify-remote/ios/vendor/SpotifyiOS.xcframework/ios-arm64"',
      'FRAMEWORK_SEARCH_PATHS[sdk=iphonesimulator*]' => '$(inherited) "$(PODS_ROOT)/../../modules/spotify-remote/ios/vendor/SpotifyiOS.xcframework/ios-arm64_x86_64-simulator"',
    }
    s.pod_target_xcconfig = xcframework_search_paths.merge(
      'OTHER_LDFLAGS' => '$(inherited) -framework SpotifyiOS'
    )
    s.user_target_xcconfig = xcframework_search_paths
  else
    Pod::UI.warn "[ExpoSpotifyRemote] ios/vendor/SpotifyiOS.xcframework is missing — " \
      "run `node modules/spotify-remote/scripts/fetch-sdk.js` before `pod install`."
  end

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
  # Without this, the recursive glob above also sweeps up SpotifyiOS.xcframework's
  # own internal headers (e.g. SpotifyAppRemote.h) as if they were this pod's
  # public headers, corrupting the generated umbrella header — it should only
  # ever be reached through vendored_frameworks, never through source_files.
  s.exclude_files = "vendor/**/*"
end

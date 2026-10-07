require 'json'

package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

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
  vendored_framework = File.join(__dir__, 'vendor', 'ios', 'SpotifyiOS.xcframework')
  if File.exist?(vendored_framework)
    s.vendored_frameworks = 'vendor/ios/SpotifyiOS.xcframework'
  else
    Pod::UI.warn "[ExpoSpotifyRemote] vendor/ios/SpotifyiOS.xcframework is missing — " \
      "run `node modules/spotify-remote/scripts/fetch-sdk.js` before `pod install`."
  end

  s.source_files = "ios/**/*.{h,m,mm,swift,hpp,cpp}"
end

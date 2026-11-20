import { useEffect, useRef, useState } from 'react';
import { Animated, ImageBackground, StyleSheet, View } from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { File, Paths } from 'expo-file-system';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { hydrateBackgroundTheme, setBackgroundLoading } from '../src/store/slices/appSlice';
import { getThemeById } from '../src/constants/themes';
import { selectIsInApp } from '../src/store';
import colors from '../src/constants/colors';

type VideoThemeId = 'ocean' | 'forest' | 'waterfall' | 'mountain' | 'desert';

const VIDEO_URLS: Record<VideoThemeId, string> = {
  ocean: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/ocean.mp4',
  forest: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/forest.mp4',
  waterfall: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/waterfall.mp4',
  mountain: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/mountain.mp4',
  desert: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/desert.mp4',
};

// Approximate dominant color of each theme's video, shown instantly beneath it
// so the screen reads as "loading that scene" rather than blank/broken while
// the real footage is still being fetched or decoded.
const THEME_TINTS: Record<VideoThemeId, string> = {
  ocean: '#0b3d59',
  forest: '#1e3a26',
  waterfall: '#1c3f47',
  mountain: '#33404a',
  desert: '#5a4632',
};

async function getCachedVideoUri(theme: VideoThemeId): Promise<string> {
  const url = VIDEO_URLS[theme];
  try {
    const cachedFile = new File(Paths.cache, `bg_${theme}.mp4`);
    if (cachedFile.exists) return cachedFile.uri;
    const downloaded = await File.downloadFileAsync(url, cachedFile);
    return downloaded.uri;
  } catch (e) {
    console.log('[AppBackground] cache fetch failed, falling back to remote url', theme, e);
    return url;
  }
}

export default function AppBackground() {
  const dispatch = useAppDispatch();
  const backgroundThemeId = useAppSelector((s) => s.app.backgroundTheme);
  const theme = getThemeById(backgroundThemeId);
  const isInApp = useAppSelector(selectIsInApp);
  // WelcomeScreen's zoom-into-wordmark reveal is built around this video (or
  // whatever theme a prior session on this device left set) showing through a
  // text-shaped cutout from its very first frame — it's the one pre-app screen
  // that's deliberately NOT a flat seaDeep overlay, so the gate below has to
  // let it through.
  const currentRouteName = useAppSelector((s) => s.app.currentRouteName);
  const showPersonalizedBackground = isInApp || currentRouteName === 'Welcome';

  // The currently-displayed video keeps playing until the next theme's video
  // has actually decoded a frame (onReadyForDisplay), so switching themes
  // never drops back to a blank screen while the new file downloads/decodes.
  const [activeUri, setActiveUri] = useState<string | null>(null);
  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const [pendingUri, setPendingUri] = useState<string | null>(null);
  const activeOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    dispatch(hydrateBackgroundTheme());
  }, []);

  // Only video themes have anything to fetch/decode.
  useEffect(() => {
    if (theme.kind !== 'video') return;
    let cancelled = false;
    const videoId = theme.id as VideoThemeId;
    getCachedVideoUri(videoId)
      .then((uri) => {
        console.log('[AppBackground] resolved video uri for', videoId, uri);
        if (!cancelled) setPendingUri(uri);
      })
      .catch((e) => {
        console.log('[AppBackground] getCachedVideoUri rejected for', videoId, e);
        if (!cancelled) setPendingUri(VIDEO_URLS[videoId]);
      });
    return () => { cancelled = true; };
  }, [theme.id, theme.kind]);

  // Image/color themes render instantly — nothing to await, so clear the
  // loading flag `changeBackgroundTheme` set as soon as they're picked,
  // rather than leaving EnvironmentDrawer's picker waiting on a video load
  // that will never happen for them.
  useEffect(() => {
    if (theme.kind !== 'video') dispatch(setBackgroundLoading(false));
  }, [theme.id, theme.kind]);

  const handlePendingReady = () => {
    console.log('[AppBackground] onReadyForDisplay fired for', theme.id, pendingUri);
    setActiveUri(pendingUri);
    setActiveThemeId(theme.id);
    activeOpacity.setValue(0);
    Animated.timing(activeOpacity, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
    dispatch(setBackgroundLoading(false));
  };

  // Guards against a stuck loading state if the cached copy is corrupt and
  // the remote fallback also fails (offline, blob storage down, etc).
  const handlePendingError = (error: string) => {
    console.log('[AppBackground] video onError for', theme.id, pendingUri, error);
    dispatch(setBackgroundLoading(false));
  };

  // Onboarding, sign-in, the paywall, and the post-onboarding wizard all keep
  // a fixed solid color behind them, regardless of whatever personalized
  // theme (including a video) the account last had set — that only takes
  // over once the person actually reaches the app (or is being shown as
  // WelcomeScreen's hero reveal, see above). Prefetching above still runs the
  // whole time, so the real theme is already decoded and ready the moment
  // showPersonalizedBackground flips true.
  if (!showPersonalizedBackground) {
    return <View style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.seaDeep }]} />;
  }

  if (theme.kind === 'color') {
    return (
      <View style={[StyleSheet.absoluteFillObject, { backgroundColor: theme.color }]} />
    );
  }

  if (theme.kind === 'image') {
    // A bare <Image> with resizeMode="cover" pinned via top/right/bottom/left
    // (StyleSheet.absoluteFillObject) doesn't reliably crop-to-fill for a
    // portrait screen against a landscape-ish source on iOS — it can size to
    // width and stop partway down, leaving the rest of the screen showing
    // whatever's behind it. ImageBackground sizes its image at 100%/100% of
    // an already-correctly-sized container instead, which fills reliably.
    return (
      <ImageBackground source={theme.image} resizeMode="cover" style={StyleSheet.absoluteFillObject} />
    );
  }

  const videoId = theme.id as VideoThemeId;

  return (
    <>
      <View
        style={[
          StyleSheet.absoluteFillObject,
          { backgroundColor: THEME_TINTS[videoId] },
        ]}
      />

      {/* Shows the selected scene instantly — switching themes (or first
          launch) paints this right away instead of waiting on the video to
          download/decode. Unmounted (rather than just covered) once the
          matching video is ready: a native video view is composited on its
          own layer on some platforms and can render *behind* a sibling Image
          regardless of their order in this tree, so the poster has to get
          out of the way itself instead of trusting the video to paint over it. */}
      {theme.poster && !(activeUri && activeThemeId === theme.id) && (
        <ImageBackground
          source={theme.poster}
          resizeMode="cover"
          style={StyleSheet.absoluteFillObject}
        />
      )}

      {/* Only render the "active" video if it's actually for the theme
          that's currently selected — otherwise a lingering video from the
          previous theme would keep showing instead of the new poster above. */}
      {activeUri && activeThemeId === theme.id && (
        <Animated.View style={[StyleSheet.absoluteFillObject, { opacity: activeOpacity }]}>
          <Video
            source={{ uri: activeUri }}
            style={StyleSheet.absoluteFillObject}
            resizeMode={ResizeMode.COVER}
            shouldPlay
            isLooping
            isMuted
          />
        </Animated.View>
      )}

      {/* Loads off-screen (opacity 0) so it's already decoding a frame by the
          time it's promoted to activeUri, instead of only starting once swapped in. */}
      {pendingUri && pendingUri !== activeUri && (
        <Video
          source={{ uri: pendingUri }}
          style={[StyleSheet.absoluteFillObject, { opacity: 0 }]}
          resizeMode={ResizeMode.COVER}
          shouldPlay
          isLooping
          isMuted
          onReadyForDisplay={handlePendingReady}
          onError={handlePendingError}
        />
      )}
    </>
  );
}

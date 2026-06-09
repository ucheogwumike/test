import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { File, Paths } from 'expo-file-system';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { hydrateBackgroundTheme } from '../src/store/slices/appSlice';

const VIDEO_URLS: Record<string, string> = {
  ocean: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/ocean.mp4',
  forest: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/forest.mp4',
  waterfall: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/waterfall.mp4',
  mountain: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/mountain.mp4',
  desert: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/desert.mp4',
};

async function getCachedVideoUri(theme: string): Promise<string> {
  const url = VIDEO_URLS[theme];
  try {
    const cachedFile = new File(Paths.cache, `bg_${theme}.mp4`);
    if (cachedFile.exists) return cachedFile.uri;
    const downloaded = await File.downloadFileAsync(url, cachedFile);
    return downloaded.uri;
  } catch {
    return url;
  }
}

export default function AppBackground() {
  const dispatch = useAppDispatch();
  const backgroundTheme = useAppSelector((s) => s.app.backgroundTheme);
  const [videoUri, setVideoUri] = useState<string | null>(null);

  useEffect(() => {
    dispatch(hydrateBackgroundTheme());
  }, []);

  useEffect(() => {
    let cancelled = false;
    getCachedVideoUri(backgroundTheme)
      .then((uri) => { if (!cancelled) setVideoUri(uri); })
      .catch(() => { if (!cancelled) setVideoUri(VIDEO_URLS[backgroundTheme]); });
    return () => { cancelled = true; };
  }, [backgroundTheme]);

  if (!videoUri) return null;

  return (
    <Video
      source={{ uri: videoUri }}
      style={StyleSheet.absoluteFillObject}
      resizeMode={ResizeMode.COVER}
      shouldPlay
      isLooping
      isMuted
    />
  );
}

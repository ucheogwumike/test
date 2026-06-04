import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { hydrateBackgroundTheme } from '../src/store/slices/appSlice';

const VIDEOS = {
  step3: require('../assets/bgvideo.mp4'),
  videoframe: require('../assets/video.mp4'),
} as const;

export default function AppBackground() {
  const dispatch = useAppDispatch();
  const backgroundTheme = useAppSelector((s) => s.app.backgroundTheme);

  useEffect(() => {
    dispatch(hydrateBackgroundTheme());
  }, []);

  return (
    <Video
      source={VIDEOS[backgroundTheme]}
      style={StyleSheet.absoluteFillObject}
      resizeMode={ResizeMode.COVER}
      shouldPlay
      isLooping
      isMuted
    />
  );
}

import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator,
} from 'react-native';
import { CaretLeft, CheckCircle, Play, Pause, Stop } from 'phosphor-react-native';
import { Audio } from 'expo-av';
import { File, Paths } from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { useResponsive } from '../../../hooks/useResponsive';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import { captureResourceActivityCompleted } from '../../../lib/analytics/posthog';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const GRID_PADDING = 16;
const GRID_GAP = 12;

const SOUNDS = [
  {
    id: 'waves',
    label: '',
    url: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/waves.mp3',
    image: require('../../../../assets/waves.jpeg'),
    filename: 'waves.mp3',
  },
  {
    id: 'campfire',
    label: '',
    url: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/campfire.mp3',
    image: require('../../../../assets/campfire.jpeg'),
    filename: 'campfire.mp3',
  },
  {
    id: 'cricket',
    label: '',
    url: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/cricket.mp3',
    image: require('../../../../assets/crickets.jpeg'),
    filename: 'cricket.mp3',
  },
  {
    id: 'rain',
    label: '',
    url: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/rain.mp3',
    image: require('../../../../assets/rainfall.jpeg'),
    filename: 'rain.mp3',
  },
  {
    id: 'waterfall',
    label: '',
    url: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/waterfall.mp3',
    image: require('../../../../assets/distantwaterfall.jpeg'),
    filename: 'waterfall.mp3',
  },
  {
    id: 'breeze',
    label: '',
    url: 'https://revielappsassets.blob.core.windows.net/backgroundvideos/breeze.mp3',
    image: require('../../../../assets/breeze.jpeg'),
    filename: 'breeze.mp3',
  },
] as const;

const DURATIONS = [
  { label: '15 min', seconds: 900 },
  { label: '30 min', seconds: 1800 },
  { label: '45 min', seconds: 2700 },
  { label: '1 hour', seconds: 3600 },
];

async function getCachedUri(url: string, filename: string): Promise<string> {
  try {
    const file = new File(Paths.cache, `sleep_sound_${filename}`);
    if (file.exists) return file.uri;
    const downloaded = await File.downloadFileAsync(url, file);
    return downloaded.uri;
  } catch {
    return url;
  }
}

type SoundItem = (typeof SOUNDS)[number];
type PlayState = 'idle' | 'loading' | 'playing' | 'paused';

interface Props {
  onBack: () => void;
}

export default function SleepSupport({ onBack }: Props) {
  const { width, isTablet, isLandscape } = useResponsive();
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const numColumns = isTablet ? (isLandscape ? 4 : 3) : 2;
  const tileSize = (width - GRID_PADDING * 2 - GRID_GAP * (numColumns - 1)) / numColumns;
  const [selected, setSelected] = useState<SoundItem | null>(null);
  const [duration, setDuration] = useState(DURATIONS[1]);
  const [playState, setPlayState] = useState<PlayState>('idle');
  const [timeLeft, setTimeLeft] = useState(0);

  const soundRef = useRef<Audio.Sound | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const playIdRef = useRef(0);

  // Countdown tick — only runs while playing
  useEffect(() => {
    if (playState !== 'playing') return;
    intervalRef.current = setInterval(() => {
      setTimeLeft(t => Math.max(0, t - 1));
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [playState]);

  // Auto-stop when countdown reaches zero — the only point that counts as
  // actually *finishing* this activity (unlike logFunctionUsage above, which
  // pings at playback start). A manual early Stop is not a completion, so
  // captureResourceActivityCompleted is deliberately not called from handleStop.
  useEffect(() => {
    if (timeLeft === 0 && playState === 'playing') {
      captureResourceActivityCompleted('sleep');
      handleStop();
    }
  }, [timeLeft]);

  // Cleanup on unmount
  useEffect(() => {
    return () => { void releaseSound(); };
  }, []);

  const releaseSound = async () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    const s = soundRef.current;
    soundRef.current = null;
    if (s) {
      try { await s.stopAsync(); } catch {}
      try { await s.unloadAsync(); } catch {}
    }
  };

  const handleSelectSound = (sound: SoundItem) => {
    playIdRef.current += 1;
    void releaseSound();
    setPlayState('idle');
    setTimeLeft(0);
    setSelected(sound);
  };

  const handlePlay = async () => {
    if (!selected) return;
    const id = ++playIdRef.current;
    setPlayState('loading');
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
      });
      const uri = await getCachedUri(selected.url, selected.filename);
      if (id !== playIdRef.current) return;
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true, isLooping: true, volume: 1.0 },
      );
      if (id !== playIdRef.current) {
        await sound.unloadAsync();
        return;
      }
      soundRef.current = sound;
      setTimeLeft(duration.seconds);
      setPlayState('playing');
      dispatch(logFunctionUsage({
        functions: 'sleepSupport',
        domain: 'sleep',
        payload: { sound: selected.id, duration_seconds: duration.seconds },
        user_id: user?.user_id ?? 'anonymous',
      }));
    } catch {
      if (id === playIdRef.current) setPlayState('idle');
    }
  };

  const handlePause = async () => {
    if (!soundRef.current) return;
    try { await soundRef.current.pauseAsync(); } catch {}
    setPlayState('paused');
  };

  const handleResume = async () => {
    if (!soundRef.current) return;
    try { await soundRef.current.playAsync(); } catch {}
    setPlayState('playing');
  };

  const handleStop = async () => {
    playIdRef.current += 1;
    await releaseSound();
    setPlayState('idle');
    setTimeLeft(0);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const isActive = playState === 'playing' || playState === 'paused';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sleep Support</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.subtitle}>Choose a background sound</Text>

        <View style={styles.grid}>
          {SOUNDS.map(sound => {
            const isSelected = selected?.id === sound.id;
            return (
              <TouchableOpacity
                key={sound.id}
                style={[styles.tile, { width: tileSize, height: tileSize * 0.75 }, isSelected && styles.tileSelected]}
                onPress={() => handleSelectSound(sound)}
                activeOpacity={0.82}
              >
                <Image source={sound.image} style={styles.tileImage} resizeMode="cover" />
                <View style={styles.tileTint} pointerEvents="none" />
                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.65)']}
                  style={styles.tileGrad}
                >
                  <Text style={styles.tileLabel}>{sound.label}</Text>
                </LinearGradient>
                {isSelected && (
                  <View style={styles.tileCheck}>
                    <CheckCircle size={22} color={colors.sand} weight="fill" />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Duration + play — shown when a sound is chosen and not yet playing */}
        {selected && !isActive && (
          <View style={styles.durationSection}>
            <Text style={styles.durationHeading}>Duration</Text>
            <View style={styles.durationRow}>
              {DURATIONS.map(d => {
                const active = duration.seconds === d.seconds;
                return (
                  <TouchableOpacity
                    key={d.label}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setDuration(d)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {d.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity style={styles.beginBtn} onPress={handlePlay} activeOpacity={0.85}>
              {playState === 'loading' ? (
                <ActivityIndicator color={colors.paper} size="small" />
              ) : (
                <>
                  <Play size={16} color={colors.paper} weight="fill" />
                  <Text style={styles.beginBtnText}>Begin</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Playback controls */}
        {isActive && (
          <View style={styles.playbackSection}>
            <Text style={styles.nowPlayingName}>{selected?.label}</Text>
            <Text style={styles.timeDisplay}>{formatTime(timeLeft)}</Text>
            <View style={styles.playbackBtns}>
              <TouchableOpacity
                style={styles.controlBtn}
                onPress={playState === 'playing' ? handlePause : handleResume}
                activeOpacity={0.8}
              >
                {playState === 'playing' ? (
                  <Pause size={26} color={colors.paper} weight="fill" />
                ) : (
                  <Play size={26} color={colors.paper} weight="fill" />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.controlBtn, styles.stopBtn]}
                onPress={handleStop}
                activeOpacity={0.8}
              >
                <Stop size={26} color={colors.cloud} weight="fill" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 17,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  headerSpacer: {
    width: 38,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 48,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
    textAlign: 'center',
    marginBottom: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  tile: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  tileSelected: {
    borderColor: colors.sand,
    borderWidth: 2,
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  tileTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8,20,30,0.43)',
  },
  tileGrad: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 18,
    paddingBottom: 10,
    paddingHorizontal: 10,
  },
  tileLabel: {
    color: colors.paper,
    fontFamily: CanelaText.Medium,
    fontSize: 14,
  },
  tileCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  // Duration
  durationSection: {
    marginTop: 28,
    gap: 14,
  },
  durationHeading: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    letterSpacing: 0.8,
    color: colors.paper,
  },
  durationRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    height: 32,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.frost,
    borderWidth: 1,
    borderColor: colors.frostBorder,
  },
  chipActive: {
    backgroundColor: colors.sea,
    borderColor: colors.sea,
  },
  chipText: {
    fontFamily: Archivo.Medium,
    fontSize: 12,
    color: colors.paper,
  },
  chipTextActive: {
    fontFamily: Archivo.SemiBold,
    color: colors.paper,
  },
  beginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 49,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
    marginTop: 4,
  },
  beginBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
  // Playback
  playbackSection: {
    marginTop: 32,
    alignItems: 'center',
    gap: 6,
  },
  nowPlayingName: {
    fontFamily: CanelaText.Medium,
    fontSize: 19,
    color: colors.paper,
  },
  timeDisplay: {
    fontFamily: CanelaText.Medium,
    fontSize: 44,
    color: colors.sand,
    letterSpacing: -0.5,
    marginTop: 4,
  },
  playbackBtns: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 18,
  },
  controlBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.glassSea,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtn: {
    backgroundColor: colors.glass,
    borderColor: colors.glassBorder,
  },
});

import React, { useEffect, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, Modal, Platform } from 'react-native';
import { X, Play, Pause } from 'phosphor-react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import AppBackground from '../../../../components/AppBackground';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const LINE_HEIGHT = 46;

/** A line of transcript to display. `start`/`end` are seconds into the
 * audio — when present (and consistent across all lines) the active line
 * is driven by real playback position; when absent it's estimated from
 * how far through the audio we are. */
export interface TranscriptLine {
  text: string;
  start?: number;
  end?: number;
}

interface Props {
  visible: boolean;
  title: string;
  audioUrl: string;
  lines: TranscriptLine[];
  onClose: () => void;
}

function formatTime(seconds: number) {
  if (!seconds || Number.isNaN(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function VoiceNotePlayer({ visible, title, audioUrl, lines, onClose }: Props) {
  // Pin the player's source to the last non-empty audioUrl so closing (which
  // clears audioUrl to '') never swaps the native player's source. Swapping
  // it releases the old native player synchronously, which would crash the
  // pause()/seekTo() cleanup below when it runs against the stale instance.
  const sourceRef = useRef<string | null>(null);
  if (audioUrl) sourceRef.current = audioUrl;

  const player = useAudioPlayer(sourceRef.current);
  const status = useAudioPlayerStatus(player);
  const listRef = useRef<FlatList<TranscriptLine>>(null);

  const hasTimestamps = lines.length > 0 && lines.every(line => typeof line.start === 'number');

  const activeIndex = useMemo(() => {
    if (lines.length === 0) return 0;

    if (hasTimestamps) {
      let index = 0;
      for (let i = 0; i < lines.length; i++) {
        if (status.currentTime >= (lines[i].start as number)) index = i;
        else break;
      }
      return index;
    }

    if (!status.duration) return 0;
    const ratio = status.currentTime / status.duration;
    return Math.min(lines.length - 1, Math.max(0, Math.floor(ratio * lines.length)));
  }, [status.currentTime, status.duration, lines, hasTimestamps]);

  useEffect(() => {
    listRef.current?.scrollToOffset({
      offset: Math.max(0, activeIndex * LINE_HEIGHT - LINE_HEIGHT * 2),
      animated: true,
    });
  }, [activeIndex]);

  useEffect(() => {
    if (!visible) return;
    player.play();
    return () => {
      player.pause();
      void player.seekTo(0);
    };
  }, [visible]);

  const togglePlay = () => {
    if (status.playing) player.pause();
    else player.play();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <AppBackground />
        <View style={styles.overlay} />
        <View style={styles.content}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
              <X size={20} color={colors.paper} weight="regular" />
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
            <View style={styles.headerSpacer} />
          </View>

          <View style={styles.lyricsWrap}>
            <FlatList
              ref={listRef}
              data={lines}
              keyExtractor={(_, i) => String(i)}
              contentContainerStyle={styles.lyricsContent}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
              renderItem={({ item, index }) => {
                const distance = Math.abs(index - activeIndex);
                return (
                  <Text
                    style={[
                      styles.line,
                      index === activeIndex && styles.lineActive,
                      distance > 2 && styles.lineFar,
                    ]}
                  >
                    {item.text}
                  </Text>
                );
              }}
            />
            <View style={styles.lyricsFadeTop} pointerEvents="none" />
            <View style={styles.lyricsFadeBottom} pointerEvents="none" />
          </View>

          <View style={styles.controls}>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${status.duration ? Math.min(100, (status.currentTime / status.duration) * 100) : 0}%` },
                ]}
              />
            </View>
            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatTime(status.currentTime)}</Text>
              <Text style={styles.timeText}>{formatTime(status.duration)}</Text>
            </View>

            <TouchableOpacity style={styles.playBtn} onPress={togglePlay} activeOpacity={0.85}>
              {status.playing ? (
                <Pause size={26} color={colors.seaDeep} weight="fill" />
              ) : (
                <Play size={26} color={colors.seaDeep} weight="fill" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#08162A',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.88)',
    zIndex: 1,
  },
  content: {
    flex: 1,
    zIndex: 2,
    paddingTop: Platform.OS === 'ios' ? 54 : 24,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  closeBtn: {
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
  headerSpacer: { width: 38 },

  lyricsWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  lyricsContent: {
    paddingHorizontal: 28,
    paddingVertical: 160,
  },
  lyricsFadeTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: 'transparent',
  },
  lyricsFadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: 'transparent',
  },
  line: {
    fontFamily: CanelaText.Medium,
    fontSize: 20,
    lineHeight: LINE_HEIGHT,
    color: 'rgba(250, 250, 250, 0.35)',
    marginBottom: 2,
  },
  lineActive: {
    color: colors.paper,
  },
  lineFar: {
    color: 'rgba(250, 250, 250, 0.16)',
  },

  controls: {
    paddingHorizontal: 24,
    paddingBottom: 36,
    alignItems: 'center',
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.paper,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
  },
  timeText: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

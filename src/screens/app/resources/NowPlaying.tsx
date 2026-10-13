import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { CaretDown, MusicNotes, Play, Pause, SkipBack, SkipForward } from 'phosphor-react-native';
import { musicPlaybackService } from '../../../lib/music';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

interface NowPlayingState {
  trackName: string;
  artistName: string;
  isPaused: boolean;
}

interface Props {
  onClose: () => void;
}

export default function NowPlaying({ onClose }: Props) {
  const [track, setTrack] = useState<NowPlayingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    musicPlaybackService.getCurrentTrack().then(t => { if (!cancelled) { setTrack(t); setLoading(false); } });

    const sub = musicPlaybackService.onPlayerStateChanged(state => setTrack(state));
    return () => { cancelled = true; sub.remove(); };
  }, []);

  const withBusy = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); } catch { /* transport errors aren't actionable here */ }
    finally { setBusy(false); }
  };

  const togglePlayPause = () => withBusy(async () => {
    if (track?.isPaused) await musicPlaybackService.resume();
    else await musicPlaybackService.pause();
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
          <CaretDown size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Now Playing</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.body}>
        <View style={styles.artwork}>
          <MusicNotes size={56} color={colors.paper} weight="fill" />
        </View>

        {loading ? (
          <ActivityIndicator color={colors.cloud} style={{ marginTop: 24 }} />
        ) : !track ? (
          <>
            <Text style={styles.trackName}>Nothing is playing</Text>
            <Text style={styles.artistName}>Start a track from your library to control it here.</Text>
          </>
        ) : (
          <>
            <Text style={styles.trackName} numberOfLines={2}>{track.trackName}</Text>
            <Text style={styles.artistName} numberOfLines={1}>{track.artistName}</Text>
          </>
        )}

        <View style={styles.controls}>
          <TouchableOpacity
            style={styles.controlBtn}
            onPress={() => withBusy(() => musicPlaybackService.skipPrevious())}
            activeOpacity={0.75}
            disabled={!track || busy}
          >
            <SkipBack size={24} color={colors.paper} weight="fill" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.playBtn}
            onPress={togglePlayPause}
            activeOpacity={0.85}
            disabled={!track || busy}
          >
            {busy ? (
              <ActivityIndicator color={colors.seaDeep} />
            ) : track?.isPaused ? (
              <Play size={26} color={colors.seaDeep} weight="fill" />
            ) : (
              <Pause size={26} color={colors.seaDeep} weight="fill" />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.controlBtn}
            onPress={() => withBusy(() => musicPlaybackService.skipNext())}
            activeOpacity={0.75}
            disabled={!track || busy}
          >
            <SkipForward size={24} color={colors.paper} weight="fill" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14,
  },
  closeBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: colors.glass,
    borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontFamily: CanelaText.Medium, fontSize: 17, color: colors.paper, letterSpacing: 0.2 },
  headerSpacer: { width: 38 },

  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  artwork: {
    width: 220, height: 220, borderRadius: 16, backgroundColor: colors.sea,
    alignItems: 'center', justifyContent: 'center', marginBottom: 32,
  },

  trackName: {
    fontFamily: CanelaText.Medium, fontSize: 22, color: colors.paper,
    textAlign: 'center', marginBottom: 6,
  },
  artistName: {
    fontFamily: Archivo.Regular, fontSize: 14, color: colors.cloud,
    textAlign: 'center', maxWidth: 280,
  },

  controls: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 28, marginTop: 40,
  },
  controlBtn: {
    width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
  },
  playBtn: {
    width: 68, height: 68, borderRadius: 34, backgroundColor: colors.paper,
    alignItems: 'center', justifyContent: 'center',
  },
});

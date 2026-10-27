import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ActivityIndicator, AppState, Platform } from 'react-native';
import { MusicNotes, Play, Pause } from 'phosphor-react-native';
import { musicPlaybackService } from '../../../lib/music';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

interface NowPlayingTrack {
  trackName: string;
  artistName: string;
  isPaused: boolean;
  artworkBase64?: string | null;
}

/**
 * Persistent entry point back into NowPlaying.tsx. Renders nothing when
 * nothing is playing and the OS-level permission is already granted (or the
 * platform/build doesn't support it) — polls once on mount, then stays live
 * via the native module's player-state events. Without this bar also acting
 * as the permission CTA, there would be no way to ever reach NowPlaying.tsx's
 * own CTA: both entry points into it (this bar, and the Music tile) are
 * otherwise hidden/gated until a track is already detected.
 */
export default function NowPlayingBar({ onPress }: { onPress: () => void }) {
  const [track, setTrack] = useState<NowPlayingTrack | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasOsPermission, setHasOsPermission] = useState(musicPlaybackService.hasNowPlayingPermission());
  const awaitingPerm = useRef(false);

  useEffect(() => {
    let cancelled = false;
    musicPlaybackService.getCurrentTrack().then(t => { if (!cancelled) setTrack(t); });
    const sub = musicPlaybackService.onPlayerStateChanged(state => setTrack(state));
    return () => { cancelled = true; sub.remove(); };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (awaitingPerm.current) {
        awaitingPerm.current = false;
        setHasOsPermission(musicPlaybackService.hasNowPlayingPermission());
      }
      musicPlaybackService.getCurrentTrack().then(setTrack);
    });
    return () => sub.remove();
  }, []);

  if (!track) {
    if (!musicPlaybackService.isNowPlayingSupported() || hasOsPermission) return null;
    return (
      <TouchableOpacity
        style={styles.bar}
        onPress={() => { awaitingPerm.current = true; musicPlaybackService.requestNowPlayingPermission(); }}
        activeOpacity={0.85}
      >
        <View style={styles.icon}>
          <MusicNotes size={16} color={colors.paper} weight="fill" />
        </View>
        <View style={styles.flex1}>
          <Text style={styles.title} numberOfLines={1}>See what's playing</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {Platform.OS === 'android' ? 'Tap to enable Now Playing access' : 'Tap to allow Apple Music access'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  const togglePlayPause = async () => {
    setBusy(true);
    try {
      if (track.isPaused) await musicPlaybackService.resume();
      else await musicPlaybackService.pause();
    } catch {
      // Bar reflects whatever the next onPlayerStateChanged event says.
    } finally {
      setBusy(false);
    }
  };

  return (
    <TouchableOpacity style={styles.bar} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.icon}>
        {track.artworkBase64 ? (
          <Image source={{ uri: track.artworkBase64 }} style={styles.artworkImage} resizeMode="cover" />
        ) : (
          <MusicNotes size={16} color={colors.paper} weight="fill" />
        )}
      </View>
      <View style={styles.flex1}>
        <Text style={styles.title} numberOfLines={1}>{track.trackName}</Text>
        <Text style={styles.subtitle} numberOfLines={1}>{track.artistName}</Text>
      </View>
      <TouchableOpacity
        style={styles.playBtn}
        onPress={(e) => { e.stopPropagation(); togglePlayPause(); }}
        activeOpacity={0.75}
        disabled={busy}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.seaDeep} />
        ) : track.isPaused ? (
          <Play size={15} color={colors.seaDeep} weight="fill" />
        ) : (
          <Pause size={15} color={colors.seaDeep} weight="fill" />
        )}
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption, paddingHorizontal: 12, marginBottom: 14,
  },
  icon: {
    width: 34, height: 34, borderRadius: 8, backgroundColor: colors.sea,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  artworkImage: { width: '100%', height: '100%' },
  flex1: { flex: 1 },
  title: { fontFamily: CanelaText.Medium, fontSize: 13, color: colors.paper },
  subtitle: { fontFamily: Archivo.Regular, fontSize: 11, color: colors.frostText, marginTop: 1 },
  playBtn: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.paper,
    alignItems: 'center', justifyContent: 'center',
  },
});

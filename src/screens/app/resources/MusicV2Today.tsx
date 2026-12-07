import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Audio } from 'expo-av';
import { CaretLeft, DotsThree, Play, Plus, X } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { clearMusicV2Plays, fetchMusicV2Today, reportMusicV2Plays, saveMusicV2Setup } from '../../../store/slices/musicV2Slice';
import { playMusicV2Target, playMusicV2Queue } from '../../../features/musicV2/play';
import MusicV2Picker from '../../../features/musicV2/MusicV2Picker';
import { musicPlaybackService } from '../../../lib/music';
import { resolveArtworkUrl } from '../../../features/musicV2/artwork';
import NowPlayingBar from './NowPlayingBar';
import colors from '../../../constants/colors';
import { Archivo, CanelaText } from '../../../constants/fonts';
import type { MusicMoment, MusicV2Row, MusicV2TodayData, MusicV2TodayItem } from '../../../types/musicV2';

const rowKey = (row: MusicV2Row) => `${row.kind}:${row.source.catalog}:${row.source.id}`;
const itemKey = (item: MusicV2TodayItem) => `${item.kind}:${item.title}:${item.artist ?? ''}`;

interface Props {
  onBack: () => void;
  complete: boolean;
  onEditSetup: () => void;
  onOpenNowPlaying: () => void;
}

function Art({ uri, size = 44 }: { uri?: string | null; size?: number }) {
  if (!uri) return <View style={[styles.artEmpty, { width: size, height: size }]} />;
  return <Image source={{ uri: resolveArtworkUrl(uri, size) }} style={{ width: size, height: size, borderRadius: 8 }} />;
}

// Summary card above the track list — lets the first song start straight
// from the "Reviel Mix" header instead of requiring a tap into the list.
function MixCard({ mix, previewsEnabled, playing, onPlay }: {
  mix: MusicV2TodayData['mix']; previewsEnabled: boolean; playing: boolean; onPlay: () => void;
}) {
  const count = mix.items.length;
  const subtitle = `${count} song${count === 1 ? '' : 's'}${previewsEnabled ? ' · Short previews' : ''}`;
  return (
    <View style={styles.mixCard}>
      <View style={styles.mixCollage}>
        {[0, 1, 2, 3].map((i) => {
          const uri = mix.items[i]?.artwork_url;
          return uri
            ? <Image key={i} source={{ uri: resolveArtworkUrl(uri, 32) }} style={styles.mixCollageTile} />
            : <View key={i} style={[styles.mixCollageTile, styles.artEmpty]} />;
        })}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.mixEyebrow}>Reviel Mix</Text>
        <Text numberOfLines={1} style={styles.mixTitle}>{mix.title}</Text>
        <Text style={styles.small}>{subtitle}</Text>
      </View>
      <TouchableOpacity style={styles.mixPlayBtn} activeOpacity={0.85} disabled={!count || playing} onPress={onPlay}>
        {playing ? <ActivityIndicator color={colors.seaDeep} /> : <Play size={20} color={colors.seaDeep} weight="fill" />}
      </TouchableOpacity>
    </View>
  );
}

export default function MusicV2Today({ onBack, complete, onEditSetup, onOpenNowPlaying }: Props) {
  const dispatch = useAppDispatch();
  const [moment, setMoment] = useState<MusicMoment | undefined>(undefined);
  const data = useAppSelector((s) => (moment ? s.musicV2.today[moment] : undefined));
  const status = useAppSelector((s) => s.musicV2.todayStatus);
  const error = useAppSelector((s) => s.musicV2.todayError);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const previewSound = useRef<Audio.Sound | null>(null);
  const [hasListeningPermission, setHasListeningPermission] = useState(musicPlaybackService.hasNowPlayingPermission());
  const awaitingPermission = useRef(false);

  useEffect(() => {
    dispatch(fetchMusicV2Today(moment)).then((action) => {
      const payload = action.payload as { moment: MusicMoment } | undefined;
      if (payload?.moment && !moment) setMoment(payload.moment);
    });
  }, [dispatch, moment]);

  useEffect(() => () => { void previewSound.current?.unloadAsync(); }, []);

  // Granting this is what lets the passive plays reporter (backgroundPlays.ts)
  // see anything at all — see its own doc comment.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && awaitingPermission.current) {
        awaitingPermission.current = false;
        setHasListeningPermission(musicPlaybackService.hasNowPlayingPermission());
      }
    });
    return () => sub.remove();
  }, []);

  const stopPreview = async () => {
    if (previewSound.current) { await previewSound.current.unloadAsync(); previewSound.current = null; }
    setPreviewKey(null);
  };

  const openPreviewMenu = (key: string, url: string, title: string) => {
    // Alert.alert's buttons only render as a real action sheet on
    // iOS/Android; on web it just shows the title, so skip straight to
    // toggling there instead of a broken-looking menu.
    if (Platform.OS === 'web') { void togglePreview(key, url); return; }
    Alert.alert(title, undefined, [
      { text: previewKey === key ? 'Stop preview' : 'Play preview', onPress: () => void togglePreview(key, url) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const togglePreview = async (key: string, url: string) => {
    if (previewKey === key) { await stopPreview(); return; }
    await stopPreview();
    try {
      // Without this, iOS mutes playback whenever the ringer switch is on —
      // see the same call in SleepSupport.tsx's handlePlay.
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true });
      previewSound.current = sound;
      setPreviewKey(key);
      sound.setOnPlaybackStatusUpdate((s) => { if (s.isLoaded && s.didJustFinish) void stopPreview(); });
    } catch {
      setNotice('This preview could not load. Try again.');
    }
  };

  const play = async (item: MusicV2TodayItem) => {
    const key = itemKey(item);
    setPlayingKey(key);
    setNotice(null);
    const ok = await playMusicV2Target(item.play, { title: item.title, artist: item.artist });
    setPlayingKey(null);
    if (!ok) { setNotice('This did not open. Try again.'); return; }
    if (item.play) {
      void dispatch(reportMusicV2Plays([{
        title: item.title, artist: item.artist ?? undefined,
        app: (item.play.provider as 'spotify' | 'apple_music' | 'youtube_music') ?? undefined,
        startedAt: new Date().toISOString(), viaReviel: true,
      }]));
    }
  };

  // Distinct from playingKey's per-track keys so queueing the mix doesn't
  // show every row as "playing" — only the mix card's own button.
  const mixQueueKey = (items: MusicV2TodayItem[]) => (items[0] ? `queue:${itemKey(items[0])}` : null);

  const playMix = async (items: MusicV2TodayItem[]) => {
    const key = mixQueueKey(items);
    if (!key) return;
    setPlayingKey(key);
    setNotice(null);
    const ok = await playMusicV2Queue(items);
    setPlayingKey(null);
    if (!ok) { setNotice('This did not open. Try again.'); return; }
    const first = items[0];
    if (first.play) {
      void dispatch(reportMusicV2Plays([{
        title: first.title, artist: first.artist ?? undefined,
        app: (first.play.provider as 'spotify' | 'apple_music' | 'youtube_music') ?? undefined,
        startedAt: new Date().toISOString(), viaReviel: true,
      }]));
    }
  };

  const togglePick = async (row: MusicV2Row) => {
    if (!data) return;
    const picks = data.picks.items;
    const k = rowKey(row);
    const has = picks.some((p) => rowKey(p) === k);
    if (!has && picks.length >= data.picks.max) return;
    const next = has ? picks.filter((p) => rowKey(p) !== k) : [...picks, row];
    try {
      await dispatch(saveMusicV2Setup({ picks: { [data.moment]: next } })).unwrap();
      await dispatch(fetchMusicV2Today(data.moment));
    } catch {
      setNotice('That did not save. Try again.');
    }
  };

  const clear = () => {
    const run = () => {
      void dispatch(clearMusicV2Plays('played')).then(() => { if (moment) dispatch(fetchMusicV2Today(moment)); });
    };
    if (Platform.OS === 'web') { run(); return; }
    Alert.alert('Clear listening history?', 'Your picks stay.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: run },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Music</Text>
        <View style={styles.headerSpacer} />
      </View>

      {status === 'loading' && !data ? (
        <View style={styles.center}><ActivityIndicator color={colors.paper} /></View>
      ) : status === 'error' && !data ? (
        <View style={styles.center}>
          <Text style={styles.optionLabel}>Your music page did not load</Text>
          <Text style={styles.small}>{error}</Text>
          <TouchableOpacity onPress={() => dispatch(fetchMusicV2Today(moment))}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        </View>
      ) : data ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <NowPlayingBar onPress={onOpenNowPlaying} />

          {!complete ? (
            <TouchableOpacity activeOpacity={0.85} onPress={onEditSetup} style={styles.panelRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.optionLabel}>Finish your music questions</Text>
                <Text style={styles.small}>You can pick up where you left off.</Text>
              </View>
              <Text style={styles.link}>Continue</Text>
            </TouchableOpacity>
          ) : null}

          {musicPlaybackService.isNowPlayingSupported() && !hasListeningPermission ? (
            <TouchableOpacity activeOpacity={0.85} style={styles.panelRow} onPress={() => {
              awaitingPermission.current = true;
              musicPlaybackService.requestNowPlayingPermission();
            }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.optionLabel}>Let Reviel notice what's playing</Text>
                <Text style={styles.small}>So "Recently heard" reflects whatever you actually listen to, not just what you play from here.</Text>
              </View>
              <Text style={styles.link}>{Platform.OS === 'android' ? 'Enable' : 'Allow'}</Text>
            </TouchableOpacity>
          ) : null}

          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
            {data.moments.map((m) => {
              const on = m.key === data.moment;
              return (
                <TouchableOpacity key={m.key} activeOpacity={0.8} onPress={() => setMoment(m.key)} style={[styles.tab, on && styles.tabOn]}>
                  <Text style={[styles.tabLabel, on && styles.tabLabelOn]}>{m.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={{ gap: 8 }}>
            <MixCard
              mix={data.mix}
              previewsEnabled={data.previews_enabled}
              playing={playingKey !== null && playingKey === mixQueueKey(data.mix.items)}
              onPlay={() => playMix(data.mix.items)}
            />
            {data.mix.items.map((item, i) => {
              const key = itemKey(item);
              const canPreview = data.previews_enabled && !!item.preview_url;
              return (
                <View key={`${key}:${i}`} style={styles.row}>
                  <Art uri={item.artwork_url} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.trackTitle}>{item.title}</Text>
                    <Text numberOfLines={1} style={styles.small}>{item.artist ?? item.origin}</Text>
                  </View>
                  {canPreview ? (
                    <TouchableOpacity style={styles.rowBtn} onPress={() => openPreviewMenu(key, item.preview_url!, item.title)}>
                      <DotsThree size={20} color={previewKey === key ? colors.sand : colors.cloud} weight="bold" />
                    </TouchableOpacity>
                  ) : null}
                  {item.play ? (
                    <TouchableOpacity style={styles.rowBtn} disabled={playingKey === key} onPress={() => play(item)}>
                      {playingKey === key ? <ActivityIndicator size="small" color={colors.paper} /> : <Play size={16} color={colors.paper} weight="fill" />}
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })}
            {!data.mix.items.length ? <Text style={styles.small}>Nothing to play here yet.</Text> : null}
          </View>

          <View style={{ gap: 8 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.section}>Your picks</Text>
              <Text style={styles.small}>{data.picks.items.length} of {data.picks.max}</Text>
            </View>
            <View style={styles.chipTray}>
              {data.picks.items.map((p) => (
                <View key={rowKey(p)} style={styles.chip}>
                  <Text numberOfLines={1} style={styles.chipLabel}>{p.name}</Text>
                  <TouchableOpacity onPress={() => togglePick(p)} hitSlop={8}><X size={12} color={colors.cloud} /></TouchableOpacity>
                </View>
              ))}
              {data.picks.items.length < data.picks.max ? (
                <TouchableOpacity style={styles.addChip} onPress={() => setEditing((v) => !v)}>
                  <Plus size={13} color={colors.paper} /><Text style={styles.chipLabel}>Add</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {editing ? (
              <MusicV2Picker moment={data.moment} kinds={['artist', 'playlist', 'song']} selected={data.picks.items} max={data.picks.max} onToggle={togglePick} testPrefix="music-v2-today-add" />
            ) : null}
          </View>

          <View style={{ gap: 4 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.section}>Recently heard</Text>
              {data.recent.length ? <TouchableOpacity onPress={clear}><Text style={styles.link}>Clear</Text></TouchableOpacity> : null}
            </View>
            {data.recent.length ? data.recent.map((h, i) => (
              <View key={`${h.title}:${h.heard_at}:${i}`} style={styles.row}>
                <Art uri={h.artwork_url} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={styles.trackTitle}>{h.title}</Text>
                  <Text numberOfLines={1} style={styles.small}>{h.artist}{h.moment_label ? `  ·  ${h.moment_label}` : ''}</Text>
                </View>
              </View>
            )) : <Text style={styles.small}>Nothing heard yet.</Text>}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14 },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: CanelaText.Medium, fontSize: 17, color: colors.paper, letterSpacing: 0.2 },
  headerSpacer: { width: 38 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 24 },
  content: { paddingHorizontal: 16, paddingBottom: 48, gap: 20 },
  section: { fontFamily: CanelaText.Medium, fontSize: 16, lineHeight: 22, color: colors.paper },
  optionLabel: { fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19, color: colors.paper },
  small: { fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.frostText },
  notice: { fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 18, color: colors.cloud },
  link: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.sand },
  panelRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.glassSea, borderWidth: 1, borderColor: colors.glassSeaBorder },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tab: { paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassSeaBorder },
  tabOn: { backgroundColor: colors.paper, borderColor: colors.paper },
  tabLabel: { fontFamily: Archivo.Medium, fontSize: 13, color: colors.cloud },
  tabLabelOn: { color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  rowBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  trackTitle: { fontFamily: Archivo.Medium, fontSize: 14, lineHeight: 19, color: colors.paper },
  artEmpty: { backgroundColor: colors.glassStrong, borderRadius: 8 },
  mixCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, backgroundColor: colors.frostOption, borderWidth: 1, borderColor: colors.glassSeaBorder },
  mixCollage: { width: 64, height: 64, borderRadius: 12, overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap' },
  mixCollageTile: { width: 32, height: 32 },
  mixEyebrow: { fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 1, color: colors.sand, textTransform: 'uppercase' },
  mixTitle: { fontFamily: CanelaText.Medium, fontSize: 20, color: colors.paper, marginTop: 2 },
  mixPlayBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  chipTray: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10, paddingRight: 8, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.frostOption, borderWidth: 1, borderColor: colors.sand, maxWidth: 160 },
  chipLabel: { fontFamily: Archivo.Medium, fontSize: 12, color: colors.paper, flexShrink: 1 },
  addChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.glassBorder },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Localization from 'expo-localization';
import { Check, MagnifyingGlass, Plus, X } from 'phosphor-react-native';
import { musicV2Api } from '../../api/musicV2';
import { resolveArtworkUrl } from './artwork';
import colors from '../../constants/colors';
import { Archivo } from '../../constants/fonts';
import type { MusicV2Row, MusicV2SearchGroup } from '../../types/musicV2';

const rowKey = (row: MusicV2Row) => `${row.kind}:${row.source.catalog}:${row.source.id}`;
const country = () => {
  try { return Localization.getLocales()[0]?.regionCode ?? 'US'; } catch { return 'US'; }
};

function kindLabel(row: MusicV2Row): string {
  if (row.kind === 'artist') return 'Artist';
  if (row.kind === 'playlist') return 'Playlist';
  if (row.kind === 'album') return 'Album';
  return row.artist ? `Song by ${row.artist}` : 'Song';
}

function Art({ row, size = 40 }: { row: MusicV2Row; size?: number }) {
  const radius = row.kind === 'artist' ? size / 2 : 8;
  if (!row.artwork_url) return <View style={[styles.artEmpty, { width: size, height: size, borderRadius: radius }]} />;
  return <Image source={{ uri: resolveArtworkUrl(row.artwork_url, size) }} style={{ width: size, height: size, borderRadius: radius }} />;
}

interface Props {
  moment: string | null;
  kinds: ('artist' | 'playlist' | 'song')[];
  selected: MusicV2Row[];
  max: number;
  onToggle: (row: MusicV2Row) => void;
  disabled?: boolean;
  testPrefix: string;
}

/** Search/pick UI for setup Q3, Q5, and the Today page's "Add music" sheet —
 * see Downloads/.../Music.docx Part 2c, GET /api/account/v2/music/search. */
export default function MusicV2Picker({ moment, kinds, selected, max, onToggle, disabled, testPrefix }: Props) {
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState<MusicV2SearchGroup[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const req = useRef(0);
  const keys = useMemo(() => new Set(selected.map(rowKey)), [selected]);
  const full = selected.length >= max;
  const types = kinds.includes('playlist') ? 'artists,playlists,songs' : 'artists,songs';

  useEffect(() => {
    const id = ++req.current;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const t = setTimeout(() => {
      musicV2Api.search({ q: query.trim(), country: country(), types }, controller.signal)
        .then(({ data }) => {
          if (req.current !== id) return;
          if (!data.data) { setFailed(true); setGroups(null); return; }
          setGroups(data.data.groups);
        })
        .catch((e: unknown) => {
          if (req.current !== id) return;
          const canceled = e instanceof Error && (e.name === 'AbortError' || e.name === 'CanceledError');
          if (canceled) return;
          setFailed(true);
        })
        .finally(() => { if (req.current === id) setLoading(false); });
    }, query ? 400 : 0);
    return () => { clearTimeout(t); controller.abort(); };
  }, [query, attempt, types]);

  const titles: Record<string, string> = { artists: 'Artists', playlists: 'Playlists', songs: 'Songs', albums: 'Albums' };
  const visible = (groups ?? []).filter((g) => kinds.includes(g.kind as 'artist' | 'playlist' | 'song'));
  const total = visible.reduce((n, g) => n + g.items.length, 0);

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.search}>
        <MagnifyingGlass size={16} color={colors.frostText} />
        <TextInput
          testID={`${testPrefix}-search`}
          value={query}
          onChangeText={setQuery}
          placeholder={kinds.includes('playlist') ? 'Search artists, playlists or songs' : 'Search songs or artists'}
          placeholderTextColor={colors.frostText}
          autoCorrect={false}
          returnKeyType="search"
          style={styles.input}
          editable={!disabled}
        />
        {loading ? <ActivityIndicator size="small" color={colors.cloud} /> : query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={8}>
            <X size={14} color={colors.cloud} />
          </Pressable>
        ) : null}
      </View>
      {full ? <Text style={styles.notice}>That's {max}. Remove one above to swap it.</Text> : null}
      {failed ? (
        <View style={styles.panelRow}>
          <Text style={[styles.small, { flex: 1 }]}>Search did not reach your music app.</Text>
          <Pressable onPress={() => setAttempt((a) => a + 1)} hitSlop={8}><Text style={styles.link}>Try again</Text></Pressable>
        </View>
      ) : null}
      {!loading && !failed && groups && total === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.optionLabel}>{query ? `Nothing called "${query.trim()}"` : 'Nothing here yet'}</Text>
          {query ? <Text style={styles.small}>Try an artist name or a shorter word.</Text> : null}
        </View>
      ) : null}
      {visible.map((group) => group.items.length ? (
        <View key={group.type} style={{ gap: 2 }}>
          <Text style={styles.eyebrow}>{(titles[group.type] ?? group.title).toUpperCase()}</Text>
          {group.items.slice(0, group.type === 'songs' ? 10 : 6).map((row) => {
            const k = rowKey(row);
            const on = keys.has(k);
            const blocked = !on && full;
            return (
              <Pressable
                key={k}
                testID={`${testPrefix}-item-${k}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: blocked || !!disabled }}
                disabled={blocked || disabled}
                onPress={() => onToggle(row)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }, blocked && { opacity: 0.45 }]}
              >
                <Art row={row} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={styles.trackTitle}>{row.name}</Text>
                  <Text numberOfLines={1} style={styles.small}>{row.kind === 'song' ? kindLabel(row) : (row.subtitle ?? kindLabel(row))}</Text>
                </View>
                <View style={[styles.addDot, on && styles.markOn]}>
                  {on ? <Check size={13} color={colors.ink} weight="bold" /> : <Plus size={13} color={colors.paper} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null)}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  input: { flex: 1, minHeight: 44, color: colors.paper, fontFamily: Archivo.Regular, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  trackTitle: { color: colors.paper, fontFamily: Archivo.Medium, fontSize: 14, lineHeight: 19 },
  small: { color: colors.frostText, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17 },
  eyebrow: { color: colors.sand, fontFamily: Archivo.SemiBold, fontSize: 10, letterSpacing: 1.2, marginBottom: 4 },
  notice: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 18 },
  link: { color: colors.sand, fontFamily: Archivo.SemiBold, fontSize: 13 },
  optionLabel: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19 },
  panelRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.glassSea, borderWidth: 1, borderColor: colors.glassSeaBorder },
  empty: { gap: 4, padding: 14, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.glassBorder },
  addDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  markOn: { backgroundColor: colors.sand, borderColor: colors.sand },
  artEmpty: { backgroundColor: colors.glassStrong },
});

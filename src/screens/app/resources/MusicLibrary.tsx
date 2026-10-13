import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, TextInput, Linking, ActivityIndicator,
} from 'react-native';
import { CaretLeft, MusicNotes, MagnifyingGlass } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchSpotifyListening, fetchSpotifyStatus,
  fetchItunesListening, fetchItunesStatus,
  fetchYoutubeMusicStatus,
} from '../../../store/slices/integrationsSlice';
import { spotifyApi, musicApi } from '../../../api/account';
import {
  musicPlaybackService, resolveActiveProvider,
  fromSpotifyListeningData, fromAppleMusicListeningData, emptyProviderData,
  type ProviderListeningData,
} from '../../../lib/music';
import type { SpotifyContentItem } from '../../../../modules/spotify-remote/src';
import type { SpotifyPlaylist } from '../../../types/api';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import {
  artistIdFromKey, getRecommendedArtists,
  type MusicLibraryTab,
} from './musicLibraryData';
import type { RecommendationCandidate } from '../../../lib/music';
import NowPlayingBar from './NowPlayingBar';

const PROVIDER_LABEL: Record<NonNullable<ReturnType<typeof resolveActiveProvider>>, string> = {
  spotify: 'Spotify',
  apple_music: 'Apple Music',
  youtube_music: 'YouTube Music',
};

const BUCKET_LABEL: Record<RecommendationCandidate['bucket'], string> = {
  familiar: 'Familiar',
  adjacent: 'Worth trying',
  discovery: 'Discovery',
};

interface Props {
  onBack: () => void;
  onNowPlaying: () => void;
}

export default function MusicLibrary({ onBack, onNowPlaying }: Props) {
  const dispatch = useAppDispatch();
  const spotify = useAppSelector(s => s.integrations.spotify);
  const itunes = useAppSelector(s => s.integrations.itunes);
  const youtubeMusic = useAppSelector(s => s.integrations.youtubeMusic);
  const activeProvider = resolveActiveProvider({ spotify, itunes, youtubeMusic });

  const [tab, setTab] = useState<MusicLibraryTab>('favorites');
  const [query, setQuery] = useState('');
  const [startingKey, setStartingKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // Recommended — the on-device engine (unchanged).
  const [recommended, setRecommended] = useState<RecommendationCandidate[] | null>(null);

  // Favorites — Spotify App Remote's ContentAPI ("a mix of the user's
  // recently played feed as well as personal recommendations" per Spotify's
  // own docs). Requires connecting App Remote first, which can switch to the
  // Spotify app on first use — so this is explicit-tap, not auto-triggered.
  const [favoriteItems, setFavoriteItems] = useState<SpotifyContentItem[] | null>(null);
  const [connectingFavorites, setConnectingFavorites] = useState(false);
  const [favoritesError, setFavoritesError] = useState(false);

  // Playlists — proposed backend endpoint (spotifyApi.getPlaylists), not yet
  // built. A failed fetch is treated as "not available yet", not an error.
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[] | null>(null);
  const [playlistsUnavailable, setPlaylistsUnavailable] = useState(false);

  // This screen can be reached without ever visiting Patterns or Connected
  // Services first, so it can't assume any provider's connected state is
  // already fresh — it has to check for itself, same as ConnectedServicesScreen does.
  useEffect(() => {
    dispatch(fetchSpotifyStatus());
    dispatch(fetchItunesStatus());
    dispatch(fetchYoutubeMusicStatus());
  }, [dispatch]);

  useEffect(() => {
    if (spotify.connected && !spotify.listening) dispatch(fetchSpotifyListening());
  }, [spotify.connected, spotify.listening, dispatch]);

  useEffect(() => {
    if (itunes.connected && !itunes.listening) dispatch(fetchItunesListening());
  }, [itunes.connected, itunes.listening, dispatch]);

  // Normalized to whichever provider is actually connected (see providers.ts)
  // — Spotify first, then Apple Music, then YouTube Music (which has no
  // listening data at all, so it's always an empty-but-connected shape).
  const providerListening = useMemo<ProviderListeningData | null>(() => {
    if (activeProvider === 'spotify') return spotify.listening ? fromSpotifyListeningData(spotify.listening) : null;
    if (activeProvider === 'apple_music') return itunes.listening ? fromAppleMusicListeningData(itunes.listening) : null;
    if (activeProvider === 'youtube_music') return emptyProviderData('youtube_music');
    return null;
  }, [activeProvider, spotify.listening, itunes.listening]);

  useEffect(() => {
    let cancelled = false;
    getRecommendedArtists(providerListening).then(result => { if (!cancelled) setRecommended(result); });
    return () => { cancelled = true; };
  }, [providerListening]);

  useEffect(() => {
    if (tab !== 'playlists' || playlists !== null || playlistsUnavailable) return;
    let cancelled = false;
    spotifyApi.getPlaylists()
      .then(({ data }) => { if (!cancelled) setPlaylists(data.data ?? []); })
      .catch(() => { if (!cancelled) setPlaylistsUnavailable(true); });
    return () => { cancelled = true; };
  }, [tab, playlists, playlistsUnavailable]);

  // TEMP DEBUG — remove after confirming live endpoint responses.
  useEffect(() => {
    musicApi.getStats()
      .then(({ data }) => console.log('[DEBUG-STATS]', JSON.stringify(data)))
      .catch((e: any) => console.log('[DEBUG-STATS] error', JSON.stringify(e?.response?.data ?? e?.message ?? e)));
  }, []);

  const loadFavorites = async () => {
    setConnectingFavorites(true);
    setFavoritesError(false);
    try {
      await musicPlaybackService.connect();
      const items = await musicPlaybackService.getRecommendedContent();
      setFavoriteItems(items);
    } catch {
      setFavoritesError(true);
    } finally {
      setConnectingFavorites(false);
    }
  };

  const q = query.trim().toLowerCase();
  const favoritesList = (favoriteItems ?? []).filter(i =>
    !q || i.title.toLowerCase().includes(q) || i.subtitle.toLowerCase().includes(q),
  );
  const recommendedList = (recommended ?? []).filter(a => !q || a.artistName.toLowerCase().includes(q));
  const playlistsList = (playlists ?? []).filter(p => !q || p.name.toLowerCase().includes(q));

  // In-app playback only — never falls back to opening Spotify externally.
  // A row with no resolvable uri (see canPlay below) is disabled rather than
  // routed anywhere, so tapping "Play" either plays the track here or shows
  // a brief inline error — it never leaves the app.
  const playTrack = async (key: string, uri: string) => {
    setStartingKey(key);
    setErrorKey(null);
    try {
      await musicPlaybackService.connect();
      await musicPlaybackService.play(uri);
      onNowPlaying();
    } catch {
      setErrorKey(key);
    } finally {
      setStartingKey(null);
    }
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

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <NowPlayingBar onPress={onNowPlaying} />

        <TouchableOpacity
          style={styles.whiteBtn}
          onPress={() => Linking.openURL('spotify:').catch(() => Linking.openURL('https://open.spotify.com'))}
          activeOpacity={0.85}
        >
          <Text style={styles.whiteBtnText}>Open Spotify</Text>
        </TouchableOpacity>

        <View style={styles.searchRow}>
          <MagnifyingGlass size={16} color={colors.cloud} weight="regular" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search songs, artists"
            placeholderTextColor={colors.cloud}
            style={styles.searchInput}
          />
        </View>

        <View style={styles.tabSwitcher}>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'favorites' && styles.tabBtnActive]}
            onPress={() => setTab('favorites')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabLabel, tab === 'favorites' && styles.tabLabelActive]}>Favorites</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'recommended' && styles.tabBtnActive]}
            onPress={() => setTab('recommended')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabLabel, tab === 'recommended' && styles.tabLabelActive]}>Recommended</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'playlists' && styles.tabBtnActive]}
            onPress={() => setTab('playlists')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabLabel, tab === 'playlists' && styles.tabLabelActive]}>Playlists</Text>
          </TouchableOpacity>
        </View>

        {activeProvider && tab !== 'favorites' && (
          <Text style={styles.providerLabel}>FROM {PROVIDER_LABEL[activeProvider].toUpperCase()}</Text>
        )}
        {activeProvider && activeProvider !== 'spotify' && tab === 'favorites' && (
          <Text style={styles.footnote}>
            Favorites is Spotify-only (it needs the Spotify app installed) — your connected music app is {PROVIDER_LABEL[activeProvider]}.
          </Text>
        )}

        {tab === 'favorites' && (
          !musicPlaybackService.isAvailable() ? (
            <Text style={styles.footnote}>Favorites needs the Spotify app installed on this device.</Text>
          ) : connectingFavorites ? (
            <ActivityIndicator color={colors.cloud} style={{ marginVertical: 12 }} />
          ) : favoritesError ? (
            <TouchableOpacity onPress={loadFavorites} activeOpacity={0.75}>
              <Text style={styles.footnote}>Couldn't load — tap to try again.</Text>
            </TouchableOpacity>
          ) : favoriteItems === null ? (
            <TouchableOpacity style={styles.outlineBtn} onPress={loadFavorites} activeOpacity={0.85}>
              <Text style={styles.outlineBtnText}>Connect to see your favorites</Text>
            </TouchableOpacity>
          ) : favoritesList.length === 0 ? (
            <Text style={styles.footnote}>Nothing here yet.</Text>
          ) : (
            <View style={styles.list}>
              {favoritesList.map((item, i) => {
                const canPlay = item.isPlayable && musicPlaybackService.isAvailable();
                return (
                  <TouchableOpacity
                    key={item.uri + i}
                    style={[styles.row, !canPlay && styles.rowDisabled]}
                    activeOpacity={0.75}
                    disabled={!canPlay || startingKey === item.uri}
                    onPress={() => canPlay && playTrack(item.uri, item.uri)}
                  >
                    <View style={styles.rowIcon}>
                      <MusicNotes size={16} color={colors.paper} weight="fill" />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {errorKey === item.uri ? "Couldn't play — try again" : item.subtitle}
                      </Text>
                    </View>
                    {startingKey === item.uri
                      ? <ActivityIndicator size="small" color={colors.sand} />
                      : canPlay ? <Text style={styles.actionLabel}>Play</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          )
        )}

        {tab === 'recommended' && (
          !activeProvider ? (
            <Text style={styles.footnote}>Connect a music app in Settings to see recommendations.</Text>
          ) : recommended === null ? (
            <ActivityIndicator color={colors.cloud} style={{ marginVertical: 12 }} />
          ) : recommendedList.length === 0 ? (
            <Text style={styles.footnote}>Keep listening — recommendations build from your own history.</Text>
          ) : (
            <View style={styles.list}>
              {recommendedList.map((artist, i) => {
                const artistId = artistIdFromKey(artist.artistKey);
                const uri = artistId ? `spotify:artist:${artistId}` : null;
                const canPlay = !!uri && musicPlaybackService.isAvailable();
                return (
                  <TouchableOpacity
                    key={artist.artistKey + i}
                    style={[styles.row, !canPlay && styles.rowDisabled]}
                    activeOpacity={0.75}
                    disabled={!canPlay || startingKey === artist.artistKey}
                    onPress={() => uri && playTrack(artist.artistKey, uri)}
                  >
                    <View style={styles.rowIcon}>
                      <MusicNotes size={16} color={colors.paper} weight="fill" />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{artist.artistName}</Text>
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {errorKey === artist.artistKey ? "Couldn't play — try again" : BUCKET_LABEL[artist.bucket]}
                      </Text>
                    </View>
                    {startingKey === artist.artistKey
                      ? <ActivityIndicator size="small" color={colors.sand} />
                      : <Text style={[styles.actionLabel, !canPlay && styles.actionLabelDisabled]}>Play</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          )
        )}

        {tab === 'playlists' && (
          playlistsUnavailable ? (
            <Text style={styles.footnote}>Playlists aren't available yet — check back soon.</Text>
          ) : playlists === null ? (
            <ActivityIndicator color={colors.cloud} style={{ marginVertical: 12 }} />
          ) : playlistsList.length === 0 ? (
            <Text style={styles.footnote}>No playlists found.</Text>
          ) : (
            <View style={styles.list}>
              {playlistsList.map((playlist, i) => {
                const canPlay = musicPlaybackService.isAvailable();
                return (
                  <TouchableOpacity
                    key={playlist.id + i}
                    style={[styles.row, !canPlay && styles.rowDisabled]}
                    activeOpacity={0.75}
                    disabled={!canPlay || startingKey === playlist.id}
                    onPress={() => canPlay && playTrack(playlist.id, playlist.uri)}
                  >
                    <View style={styles.rowIcon}>
                      <MusicNotes size={16} color={colors.paper} weight="fill" />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{playlist.name}</Text>
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {errorKey === playlist.id ? "Couldn't play — try again" : `${playlist.tracks_count} songs`}
                      </Text>
                    </View>
                    {startingKey === playlist.id
                      ? <ActivityIndicator size="small" color={colors.sand} />
                      : canPlay ? <Text style={styles.actionLabel}>Play</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          )
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: colors.glass,
    borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontFamily: CanelaText.Medium, fontSize: 17, color: colors.paper, letterSpacing: 0.2 },
  headerSpacer: { width: 38 },
  body: { paddingHorizontal: 16, paddingBottom: 40 },
  flex1: { flex: 1 },

  whiteBtn: {
    height: 48, borderRadius: 24, backgroundColor: colors.paper,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  whiteBtnText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.seaDeep },

  outlineBtn: {
    height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glass,
  },
  outlineBtnText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },

  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    height: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.frostBorder,
    backgroundColor: colors.frost, paddingHorizontal: 14, marginBottom: 16,
  },
  searchInput: { flex: 1, color: colors.paper, fontFamily: Archivo.Regular, fontSize: 13 },

  tabSwitcher: {
    flexDirection: 'row', backgroundColor: colors.glass, borderWidth: 1,
    borderColor: colors.glassBorder, borderRadius: 12, padding: 4, marginBottom: 18,
  },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  tabBtnActive: { backgroundColor: colors.frostOption },
  tabLabel: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.frostText },
  tabLabelActive: { color: colors.paper },

  list: { gap: 10 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    minHeight: 60, borderRadius: 12, borderWidth: 1, borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption, paddingHorizontal: 14,
  },
  rowDisabled: { opacity: 0.5 },
  rowIcon: {
    width: 38, height: 38, borderRadius: 9, backgroundColor: colors.sea,
    alignItems: 'center', justifyContent: 'center',
  },
  rowTitle: { fontFamily: CanelaText.Medium, fontSize: 14, color: colors.paper },
  rowSubtitle: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, marginTop: 2 },
  actionLabel: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.sand },
  actionLabelDisabled: { color: colors.frostText },

  footnote: {
    color: colors.frostText, fontFamily: Archivo.Regular, fontSize: 11,
    lineHeight: 16, marginTop: 4,
  },
  providerLabel: {
    color: colors.sand, fontFamily: Archivo.SemiBold, fontSize: 10,
    letterSpacing: 0.6, marginBottom: 10,
  },
});

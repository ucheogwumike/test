import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, AppState, Platform,
} from 'react-native';
import { SpotifyLogo, MusicNotes, YoutubeLogo, Headphones, type IconProps as PhosphorIconProps } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  connectSpotify,
  disconnectSpotify,
  fetchSpotifyStatus,
  connectAppleMusic,
  disconnectItunes,
  connectYoutubeMusic,
  disconnectYoutubeMusic,
  fetchYoutubeMusicStatus,
} from '../../../store/slices/integrationsSlice';
import GlassHeader from '../../../components/GlassHeader';
import AppModal from '../../../components/AppModal';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

type IconComp = React.FC<PhosphorIconProps>;
type MusicKey = 'spotify' | 'apple' | 'youtube' | 'audiomack';

interface MusicOption {
  key: MusicKey;
  Icon: IconComp;
  iconColor: string;
  bgColor: string;
  title: string;
  available: boolean;
}

const MUSIC_OPTIONS: MusicOption[] = [
  {
    key: 'spotify',
    Icon: SpotifyLogo,
    iconColor: '#1DB954',
    bgColor: 'rgba(29,185,84,0.2)',
    title: 'Spotify',
    available: true,
  },
  {
    key: 'apple',
    Icon: MusicNotes,
    iconColor: '#fc3c44',
    bgColor: 'rgba(252,60,68,0.2)',
    title: 'Apple Music',
    // MusicKit/SKCloudServiceController (modules/apple-music) has no Android
    // equivalent — Apple Music is iOS-only here, same as App Remote is
    // Spotify-only in spirit (each provider's native capability differs).
    available: Platform.OS === 'ios',
  },
  {
    key: 'youtube',
    Icon: YoutubeLogo,
    iconColor: '#FF0000',
    bgColor: 'rgba(255,0,0,0.2)',
    title: 'Youtube Music',
    available: true,
  },
  {
    key: 'audiomack',
    Icon: Headphones,
    iconColor: colors.sand,
    bgColor: 'rgba(214,179,99,0.2)',
    title: 'Audiomack',
    available: false,
  },
];

export default function ChooseMusicAppScreen({ navigate, goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const spotify      = useAppSelector(s => s.integrations.spotify);
  const itunes       = useAppSelector(s => s.integrations.itunes);
  const youtubeMusic = useAppSelector(s => s.integrations.youtubeMusic);

  const [connectingSpotify, setConnectingSpotify] = useState(false);
  const [connectingYoutube, setConnectingYoutube] = useState(false);
  const [connectingApple,   setConnectingApple]   = useState(false);
  const [pending, setPending] = useState<{ key: MusicKey; label: string } | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);

  // Spotify and YouTube Music both leave the app for OAuth (browser / Google
  // consent) and return via deep link — catch the AppState transition back to
  // re-check status. Apple Music's MusicKit authorization resolves in-process
  // (no app-switch), so it doesn't need this.
  const wasConnectingSpotify = useRef(false);
  const wasConnectingYoutube = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      if (wasConnectingSpotify.current) {
        wasConnectingSpotify.current = false;
        setConnectingSpotify(false);
        const result = await dispatch(fetchSpotifyStatus());
        if (result.payload === true) {
          navigate('integration-success', {
            title: 'Spotify Connected',
            desc: "Reviel will now track your listening patterns to understand your mood and energy levels.",
          });
        }
      }
      if (wasConnectingYoutube.current) {
        wasConnectingYoutube.current = false;
        setConnectingYoutube(false);
        const result = await dispatch(fetchYoutubeMusicStatus());
        if ((result.payload as any)?.connected) {
          navigate('integration-success', {
            title: 'YouTube Music Connected',
            desc: "Reviel will now track your listening patterns to understand your mood and energy levels.",
          });
        }
      }
    });
    return () => sub.remove();
  }, []);

  const confirmDisconnect = () => {
    if (pending?.key === 'spotify') dispatch(disconnectSpotify());
    else if (pending?.key === 'apple') dispatch(disconnectItunes());
    else if (pending?.key === 'youtube') dispatch(disconnectYoutubeMusic());
    setPending(null);
  };

  const handleSpotifyConnect = async () => {
    setConnectingSpotify(true);
    wasConnectingSpotify.current = true;
    const result = await dispatch(connectSpotify());
    if ((result as any).meta?.requestStatus === 'rejected') {
      setConnectingSpotify(false);
      wasConnectingSpotify.current = false;
      setConnectError((result.payload as string) || "Couldn't connect Spotify. Please try again.");
    }
  };

  const handleYoutubeConnect = async () => {
    setConnectingYoutube(true);
    wasConnectingYoutube.current = true;
    const result = await dispatch(connectYoutubeMusic());
    if ((result as any).meta?.requestStatus === 'rejected') {
      setConnectingYoutube(false);
      wasConnectingYoutube.current = false;
      setConnectError((result.payload as string) || "Couldn't connect YouTube Music. Please try again.");
    }
  };

  const handleAppleConnect = async () => {
    setConnectingApple(true);
    const result = await dispatch(connectAppleMusic());
    console.log('Apple Music connect result:', result);
    setConnectingApple(false);
    if ((result as any).meta?.requestStatus === 'fulfilled') {
      navigate('integration-success', {
        title: 'Apple Music Connected',
        desc: "Reviel will now track your listening patterns to understand your mood and energy levels.",
      });
    } else {
      console.log('Apple Music connect error:', result);
      setConnectError((result.payload as string) || "Couldn't connect Apple Music. Please try again.");
    }
  };

  const handleConnect = (key: MusicKey) => {
    if (key === 'spotify') return handleSpotifyConnect();
    if (key === 'youtube') return handleYoutubeConnect();
    if (key === 'apple')   return handleAppleConnect();
  };

  return (
    <View style={{ flex: 1 }}>
      <GlassHeader title="Choose Music App" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.subheading}>
          Connect your music app to let Reviel understand your listening patterns and mood signals.
        </Text>

        <View style={styles.list}>
          {MUSIC_OPTIONS.map((option, i) => {
            const isConnected =
              option.key === 'spotify' ? spotify.connected :
              option.key === 'apple'   ? itunes.connected :
              option.key === 'youtube' ? youtubeMusic.connected : false;
            const isLoading =
              option.key === 'spotify' ? (spotify.isLoading || connectingSpotify) :
              option.key === 'apple'   ? (itunes.isLoading || connectingApple) :
              option.key === 'youtube' ? (youtubeMusic.isLoading || connectingYoutube) : false;

            return (
              <View key={option.key} style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: option.bgColor }]}>
                  <option.Icon size={22} color={option.iconColor} weight="fill" />
                </View>
                <Text style={styles.rowTitle}>{option.title}</Text>
                <View style={styles.rowRight}>
                  {isLoading ? (
                    <ActivityIndicator size="small" color={colors.cloud} />
                  ) : isConnected ? (
                    <View style={styles.connectedGroup}>
                      <View style={styles.connectedBadge}>
                        <View style={styles.greenDot} />
                        <Text style={styles.connectedText}>Connected</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setPending({ key: option.key, label: option.title })}
                        activeOpacity={0.7}
                        style={styles.disconnectBtn}
                      >
                        <Text style={styles.disconnectText}>Disconnect</Text>
                      </TouchableOpacity>
                    </View>
                  ) : !option.available ? (
                    <View style={styles.comingSoon}>
                      <Text style={styles.comingSoonText}>Soon</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.connectBtn}
                      onPress={() => handleConnect(option.key)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.connectText}>Connect</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {i < MUSIC_OPTIONS.length - 1 && <View style={styles.divider} />}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <AppModal
        visible={!!pending}
        title={`Disconnect ${pending?.label ?? ''}?`}
        message="Reviel will stop reading data from this source. You can reconnect at any time."
        onDismiss={() => setPending(null)}
        buttons={[
          { label: 'Cancel', cancel: true },
          { label: 'Disconnect', destructive: true, onPress: confirmDisconnect },
        ]}
      />

      <AppModal
        visible={!!connectError}
        title="Couldn't Connect"
        message={connectError ?? ''}
        onDismiss={() => setConnectError(null)}
        buttons={[{ label: 'OK', cancel: true }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },

  subheading: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
    lineHeight: 21,
    marginBottom: 24,
  },

  list: {
    backgroundColor: colors.frostOption,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    overflow: 'hidden',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 14,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    flex: 1,
    fontFamily: CanelaText.Medium,
    fontSize: 15,
    color: colors.paper,
  },
  rowRight: {
    alignItems: 'flex-end',
    minWidth: 80,
  },

  connectBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: colors.glassStrong,
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  connectText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 13,
    color: colors.paper,
  },
  comingSoon: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: colors.frost,
    borderWidth: 1,
    borderColor: colors.frostBorder,
  },
  comingSoonText: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
  },
  connectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  connectedText: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.success,
  },
  connectedGroup: {
    alignItems: 'flex-end',
    gap: 6,
  },
  disconnectBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.sand,
    backgroundColor: 'rgba(214,179,99,0.12)',
  },
  disconnectText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    color: colors.sand,
  },

  divider: {
    position: 'absolute',
    bottom: 0,
    left: 74,
    right: 0,
    height: 1,
    backgroundColor: colors.frostBorder,
  },
});

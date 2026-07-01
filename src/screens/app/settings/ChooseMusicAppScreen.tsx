import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, AppState,
} from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  connectSpotify,
  disconnectSpotify,
  fetchSpotifyStatus,
} from '../../../store/slices/integrationsSlice';
import SettingsHeader from './SettingsHeader';
import AppModal from '../../../components/AppModal';
import type { SettingsNavProps } from './types';

interface MusicOption {
  key: string;
  icon: string;
  iconColor: string;
  bgColor: string;
  title: string;
  available: boolean;
  useFa5?: boolean;
}

const MUSIC_OPTIONS: MusicOption[] = [
  {
    key: 'spotify',
    icon: 'spotify',
    iconColor: '#1DB954',
    bgColor: 'rgba(29,185,84,0.2)',
    title: 'Spotify',
    available: true,
    useFa5: true,
  },
  {
    key: 'apple',
    icon: 'musical-notes',
    iconColor: '#fc3c44',
    bgColor: 'rgba(252,60,68,0.2)',
    title: 'Apple Music',
    available: false,
  },
  {
    key: 'youtube',
    icon: 'logo-youtube',
    iconColor: '#FF0000',
    bgColor: 'rgba(255,0,0,0.2)',
    title: 'Youtube Music',
    available: false,
  },
  {
    key: 'audiomack',
    icon: 'headset-outline',
    iconColor: '#FF7700',
    bgColor: 'rgba(255,119,0,0.2)',
    title: 'Audiomack',
    available: false,
  },
];

export default function ChooseMusicAppScreen({ navigate, goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const spotify  = useAppSelector(s => s.integrations.spotify);

  const [connecting, setConnecting] = useState(false);
  const [pending,    setPending]    = useState<{ key: string; label: string } | null>(null);

  const wasConnecting = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'active' && wasConnecting.current) {
        wasConnecting.current = false;
        setConnecting(false);
        const result = await dispatch(fetchSpotifyStatus());
        const nowConnected = result.payload === true;
        if (nowConnected) {
          navigate('integration-success', {
            title: 'Spotify Connected',
            desc: "Reviel will now track your listening patterns to understand your mood and energy levels.",
          });
        }
      }
    });
    return () => sub.remove();
  }, []);

  const confirmDisconnect = () => {
    if (pending?.key === 'spotify') dispatch(disconnectSpotify());
    setPending(null);
  };

  const handleSpotifyConnect = async () => {
    setConnecting(true);
    wasConnecting.current = true;
    const result = await dispatch(connectSpotify());
    if ((result as any).meta?.requestStatus === 'rejected') {
      setConnecting(false);
      wasConnecting.current = false;
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Choose Music App" onBack={goBack} />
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
            const isSpotify   = option.key === 'spotify';
            const isConnected = isSpotify && spotify.connected;
            const isLoading   = isSpotify && (spotify.isLoading || connecting);

            return (
              <View key={option.key} style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: option.bgColor }]}>
                  {option.useFa5
                    ? <FontAwesome5 name={option.icon} size={22} color={option.iconColor} />
                    : <Ionicons name={option.icon as any} size={22} color={option.iconColor} />}
                </View>
                <Text style={styles.rowTitle}>{option.title}</Text>
                <View style={styles.rowRight}>
                  {isLoading ? (
                    <ActivityIndicator size="small" color="rgba(255,255,255,0.6)" />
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
                      onPress={isSpotify ? handleSpotifyConnect : undefined}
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
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },

  subheading: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 21,
    marginBottom: 24,
  },

  list: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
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
    fontSize: 16,
    fontWeight: '500',
    color: '#ffffff',
  },
  rowRight: {
    alignItems: 'flex-end',
    minWidth: 80,
  },

  connectBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  connectText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  comingSoon: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  comingSoonText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.3)',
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
    backgroundColor: '#4ade80',
  },
  connectedText: {
    fontSize: 13,
    color: '#4ade80',
    fontWeight: '500',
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
    borderColor: 'rgba(255,90,90,0.3)',
    backgroundColor: 'rgba(255,90,90,0.08)',
  },
  disconnectText: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,90,90,0.9)',
  },

  divider: {
    position: 'absolute',
    bottom: 0,
    left: 74,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
});

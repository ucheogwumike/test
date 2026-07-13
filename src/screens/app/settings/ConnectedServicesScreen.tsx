import React, { useEffect, useCallback, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, AppState, Platform, StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchSpotifyStatus,
  fetchItunesStatus,
} from '../../../store/slices/integrationsSlice';
import { loadScreenTimePrefs } from '../../../lib/screenTimePrefs';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

interface ServiceCard {
  key: string;
  icon: string;
  color: string;
  title: string;
  subtitle: string;
  connected: boolean;
  loading: boolean;
  available: boolean;
  service?: string;
}

function ServiceRow({ card, onPress }: { card: ServiceCard; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={card.available ? onPress : undefined}
      activeOpacity={card.available ? 0.75 : 1}
    >
      <View style={[styles.iconWrap, { backgroundColor: card.color }]}>
        <Ionicons name={card.icon as any} size={22} color="#ffffff" />
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle}>{card.title}</Text>
        <Text style={styles.cardSubtitle}>{card.subtitle}</Text>
      </View>
      <View style={styles.cardRight}>
        {card.loading ? (
          <ActivityIndicator size="small" color="rgba(255,255,255,0.6)" />
        ) : !card.available ? (
          <View style={styles.comingSoon}>
            <Text style={styles.comingSoonText}>Soon</Text>
          </View>
        ) : card.connected ? (
          <View style={styles.connectedBadge}>
            <View style={styles.greenDot} />
            <Text style={styles.connectedText}>Connected</Text>
          </View>
        ) : (
          <View style={styles.connectBtn}>
            <Text style={styles.connectText}>Connect</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function ConnectedServicesScreen({ navigate, goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const { googleHealth, calendar, spotify, itunes } = useAppSelector(s => s.integrations);
  const [screenTimeOn, setScreenTimeOn] = useState(false);

  const isAndroid = Platform.OS === 'android';

  const refresh = useCallback(() => {
    dispatch(fetchGoogleHealthStatus());
    dispatch(fetchCalendarStatus());
    dispatch(fetchSpotifyStatus());
    dispatch(fetchItunesStatus());
    loadScreenTimePrefs().then(p => setScreenTimeOn(p.enabled));
  }, [dispatch]);

  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const cards: ServiceCard[] = [
    {
      key: 'health',
      icon: 'fitness-outline',
      color: 'rgba(80,180,120,0.5)',
      title: 'Google Health',
      subtitle: 'HRV, sleep, activity',
      connected: googleHealth.connected,
      loading: googleHealth.isLoading,
      available: true,
      service: 'health',
    },
    {
      key: 'healthkit',
      icon: 'heart-outline',
      color: 'rgba(255,80,80,0.4)',
      title: 'Apple HealthKit',
      subtitle: 'Biometric signals',
      connected: false,
      loading: false,
      available: false,
    },
    {
      key: 'calendar',
      icon: 'calendar-outline',
      color: 'rgba(80,130,255,0.5)',
      title: 'Calendar',
      subtitle: 'Meeting load tracking',
      connected: calendar.connected,
      loading: calendar.isLoading,
      available: true,
      service: 'calendar',
    },
    {
      key: 'screentime',
      icon: 'phone-portrait-outline',
      color: 'rgba(160,100,255,0.4)',
      title: 'Screen Time',
      subtitle: 'Late-night usage & doomscrolling',
      connected: screenTimeOn,
      loading: false,
      available: isAndroid,
      service: 'screentime',
    },
    {
      key: 'music',
      icon: 'musical-notes-outline',
      color: 'rgba(255,160,40,0.5)',
      title: 'Music App',
      subtitle: 'Let music support you',
      connected: spotify.connected || itunes.connected,
      loading: spotify.isLoading || itunes.isLoading,
      available: true,
      service: 'music',
    },
  ];

  const handlePress = (card: ServiceCard) => {
    if (card.service === 'music') {
      navigate('choose-music');
    } else if (card.service === 'screentime') {
      navigate('screen-time');
    } else if (card.service) {
      navigate('integration-detail', { service: card.service });
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Connected Services" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.heading}>Let's Connect your World</Text>
        <Text style={styles.subheading}>
          Reviel becomes more intelligent with each data source you connect. Every one is optional.
        </Text>
        <View style={styles.list}>
          {cards.map(card => (
            <ServiceRow key={card.key} card={card} onPress={() => handlePress(card)} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },

  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 10,
  },
  subheading: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.55)',
    lineHeight: 21,
    marginBottom: 28,
  },

  list: { gap: 10 },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 14,
    gap: 14,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  cardSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },
  cardRight: {
    alignItems: 'flex-end',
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
  connectBtn: {
    paddingHorizontal: 14,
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
});

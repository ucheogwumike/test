import React, { useEffect, useCallback, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, AppState, Platform, StyleSheet,
} from 'react-native';
import { Heart, CalendarBlank, DeviceMobile, MusicNotes, Check, type IconProps as PhosphorIconProps } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchCalendarAccounts,
  fetchSpotifyStatus,
  fetchItunesStatus,
} from '../../../store/slices/integrationsSlice';
import { syncIntegrationMeta } from '../../../store/slices/authSlice';
import { loadScreenTimePrefs } from '../../../lib/screenTimePrefs';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { styles as ui } from './SettingsUI';

type IconComp = React.FC<PhosphorIconProps>;

interface ServiceCard {
  key: string;
  Icon: IconComp;
  title: string;
  subtitle: string;
  connected: boolean;
  loading: boolean;
  available: boolean;
  service?: string;
  // Calendar shows "Manage" once connected (it opens the multi-account
  // manager, not a binary connect toggle) — every other card keeps "Connected".
  connectedLabel?: string;
}

function ServiceRow({ card, onPress }: { card: ServiceCard; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={ui.serviceCard}
      onPress={card.available ? onPress : undefined}
      activeOpacity={card.available ? 0.75 : 1}
    >
      <View style={ui.serviceIcon}>
        <card.Icon size={20} color={colors.paper} weight="regular" />
      </View>
      <View style={ui.serviceCopy}>
        <Text style={ui.serviceLabel}>{card.title}</Text>
        <Text style={ui.serviceDetail}>{card.subtitle}</Text>
      </View>
      {card.loading ? (
        <ActivityIndicator size="small" color={colors.cloud} />
      ) : !card.available ? (
        <View style={styles.comingSoon}>
          <Text style={styles.comingSoonText}>Soon</Text>
        </View>
      ) : (
        <View style={[ui.smallActionButton, card.connected && ui.smallActionButtonConnected]}>
          {card.connected ? <Check size={14} color={colors.paper} weight="bold" /> : null}
          <Text style={ui.smallActionText}>
            {card.connected ? (card.connectedLabel ?? 'Connected') : 'Connect'}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function ConnectedServicesScreen({ navigate, goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const { googleHealth, calendar, spotify, itunes, youtubeMusic } = useAppSelector(s => s.integrations);
  const [screenTimeOn, setScreenTimeOn] = useState(false);

  const isAndroid = Platform.OS === 'android';

  const refresh = useCallback(() => {
    dispatch(fetchGoogleHealthStatus());
    // Re-syncs meta_data.connected_integrations.calendar.sources with whatever
    // fetchCalendarStatus just confirmed live — heals server-side meta written
    // before multi-calendar support shipped (see presence.ts's fallback for
    // the gap until a device happens to open this screen).
    dispatch(fetchCalendarStatus()).then((result) => {
      const sources = (result as any).payload?.sources ?? [];
      dispatch(syncIntegrationMeta({ calendar: { connected: sources.length > 0, sources } }));
    });
    dispatch(fetchCalendarAccounts());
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

  const calendarAccountCount =
    calendar.accounts.api.length + calendar.accounts.outlook_calendar.length +
    (calendar.sources.includes('apple_calendar') ? 1 : 0);

  const cards: ServiceCard[] = [
    {
      key: 'health',
      Icon: Heart,
      // The detail screen's own source picker offers Apple Health (iOS) or
      // Health Connect (Android) alongside the Google account API, so this one
      // card covers all of them — no separate "Apple HealthKit" card needed.
      title: 'Health',
      subtitle: 'HRV, sleep, activity',
      connected: googleHealth.connected,
      loading: googleHealth.isLoading,
      available: true,
      service: 'health',
    },
    {
      key: 'calendar',
      Icon: CalendarBlank,
      title: 'Calendar',
      subtitle: calendarAccountCount > 0
        ? `${calendarAccountCount} account${calendarAccountCount > 1 ? 's' : ''}`
        : 'Meeting load tracking',
      connected: calendar.connected,
      loading: calendar.isLoading,
      available: true,
      service: 'calendar',
      connectedLabel: 'Manage',
    },
    {
      key: 'screentime',
      Icon: DeviceMobile,
      title: 'Screen Time',
      subtitle: 'Late-night usage & doomscrolling',
      connected: screenTimeOn,
      loading: false,
      available: isAndroid,
      service: 'screentime',
    },
    {
      key: 'music',
      Icon: MusicNotes,
      title: 'Music App',
      subtitle: 'Let music support you',
      connected: spotify.connected || itunes.connected || youtubeMusic.connected,
      loading: spotify.isLoading || itunes.isLoading || youtubeMusic.isLoading,
      // iOS-only "Soon" until the backend has Apple Music/MusicKit
      // credentials configured (GET /v2/connect/itunes/developer-token
      // currently 4xxs with "Apple Music credentials not configured") —
      // Android's Spotify/YouTube Music connect flows don't depend on that.
      available: Platform.OS !== 'ios',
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
      <GlassHeader title="Connected Services" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={ui.pageHeading}>Let's Connect your World</Text>
        <Text style={ui.pageDescription}>
          Reviel becomes more intelligent with each data source you connect. Every one is optional.
        </Text>
        <View style={ui.serviceList}>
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
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },

  comingSoon: {
    minWidth: 82,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frost,
  },
  comingSoonText: {
    fontSize: 11,
    color: colors.frostText,
  },
});

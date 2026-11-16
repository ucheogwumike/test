import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft, Heart, CalendarBlank, DeviceMobile, MusicNotes, Check,
  type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchCalendarAccounts,
  fetchSpotifyStatus,
  fetchItunesStatus,
  connectGoogleHealth,
  connectCalendar,
  connectSpotify,
} from '../../store/slices/integrationsSlice';
import { loadScreenTimePrefs, saveScreenTimePrefs, DEFAULT_TRACKED_APPS } from '../../lib/screenTimePrefs';
import { syncIntegrationMeta } from '../../store/slices/authSlice';
import { capture } from '../../lib/analytics/posthog';
import { trackCio } from '../../lib/customerio';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

// "Connect your world" prompt, embedded as PostOnboardingWizardScreen's
// connect_offer step (a full-screen takeover within the wizard, matching the
// new design — see PostOnboardingWizardScreen.tsx). Every card is optional
// and reuses the same connect thunks and status-sync pattern as Settings >
// Connected Services (ConnectedServicesScreen.tsx) — same card set (no
// separate Fitbit/Oura cards, matching that screen; Fitbit's API source is
// still reachable later from Settings), same AppState-driven refresh on
// return. Completing onboarding (confirmAuth/markSetupComplete/
// redeemReferralCode) now fires from the wizard's own final step, not here —
// connecting is just one step among several, same as the new design's
// ConnectionScreen is just one of its wizard's steps.
//
// The reach-out (crisis) contact picker used to live here too, but it duplicated
// the identical ask already made mid-onboarding (PostOnboardingChatScreen's
// `reachOutContact` step) — that step now owns the save, so this screen no
// longer asks.

interface ConnectSourcesPanelProps { onBack: () => void; onContinue: () => void; }

type IconComp = React.FC<PhosphorIconProps>;

interface SourceCard {
  key: string;
  Icon: IconComp;
  title: string;
  subtitle: string;
  connected: boolean;
  loading: boolean;
  available: boolean;
  onConnect: () => void;
}

function SourceRow({ card }: { card: SourceCard }) {
  return (
    <TouchableOpacity
      style={[styles.card, !card.available && styles.cardDisabled]}
      onPress={card.available && !card.connected ? card.onConnect : undefined}
      activeOpacity={card.available ? 0.75 : 1}
    >
      <View style={styles.cardIcon}>
        <card.Icon size={20} color={colors.paper} weight="regular" />
      </View>
      <View style={styles.cardCopy}>
        <Text style={styles.cardTitle}>{card.title}</Text>
        <Text style={styles.cardSubtitle}>{card.subtitle}</Text>
      </View>
      {card.loading ? (
        <ActivityIndicator size="small" color={colors.cloud} />
      ) : !card.available ? (
        <Text style={styles.comingSoon}>Coming soon</Text>
      ) : (
        <View style={[styles.actionPill, card.connected && styles.actionPillConnected]}>
          {card.connected && <Check size={13} color={colors.paper} weight="bold" />}
          <Text style={styles.actionPillText}>{card.connected ? 'Connected' : 'Connect'}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function ConnectSourcesScreen({ onBack, onContinue }: ConnectSourcesPanelProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { googleHealth, calendar, spotify, itunes } = useAppSelector(s => s.integrations);
  const [screenTimeOn, setScreenTimeOn] = useState(false);
  const [screenTimeBusy, setScreenTimeBusy] = useState(false);

  // Same refresh shape as Settings > Connected Services: re-synced on mount
  // and whenever the app comes back to the foreground, so connecting a source
  // in its own app/browser and returning here shows the right status without
  // needing a manual pull-to-refresh.
  const refresh = useCallback(() => {
    dispatch(fetchGoogleHealthStatus());
    dispatch(fetchCalendarStatus()).then((result) => {
      const sources = (result as any).payload?.sources ?? [];
      dispatch(syncIntegrationMeta({ calendar: { connected: sources.length > 0, sources } }));
    });
    dispatch(fetchCalendarAccounts());
    dispatch(fetchSpotifyStatus());
    dispatch(fetchItunesStatus());
    loadScreenTimePrefs().then(p => setScreenTimeOn(p.enabled));
  }, [dispatch]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => { capture('wearable_connect_offered'); }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const connectScreenTime = async () => {
    setScreenTimeBusy(true);
    try {
      await saveScreenTimePrefs({ enabled: true, trackedApps: DEFAULT_TRACKED_APPS });
      setScreenTimeOn(true);
    } finally {
      setScreenTimeBusy(false);
    }
  };

  const calendarAccountCount =
    calendar.accounts.api.length + calendar.accounts.outlook_calendar.length +
    (calendar.sources.includes('apple_calendar') ? 1 : 0);

  const cards: SourceCard[] = [
    {
      key: 'health',
      Icon: Heart,
      title: Platform.OS === 'ios' ? 'Apple HealthKit' : 'Health Connect',
      subtitle: 'HRV, sleep, biometric signals',
      connected: googleHealth.connected,
      loading: googleHealth.isLoading,
      available: true,
      onConnect: () => dispatch(connectGoogleHealth({ source: Platform.OS === 'ios' ? 'healthkit' : 'health_connect' })),
    },
    {
      key: 'calendar',
      Icon: CalendarBlank,
      title: 'Calendar',
      subtitle: calendarAccountCount > 0
        ? `${calendarAccountCount} account${calendarAccountCount > 1 ? 's' : ''} connected`
        : 'Meeting load tracking',
      connected: calendar.connected,
      loading: calendar.isLoading,
      available: true,
      onConnect: () => dispatch(connectCalendar({ source: 'api' })),
    },
    {
      key: 'screentime',
      Icon: DeviceMobile,
      title: 'Screen Time',
      subtitle: 'Late night usage',
      connected: screenTimeOn,
      loading: screenTimeBusy,
      available: Platform.OS === 'android',
      onConnect: connectScreenTime,
    },
    {
      key: 'music',
      Icon: MusicNotes,
      title: 'Music App',
      subtitle: 'Let music support you',
      connected: spotify.connected || itunes.connected,
      loading: spotify.isLoading || itunes.isLoading,
      available: true,
      onConnect: () => dispatch(connectSpotify()),
    },
  ];

  const allConnected = cards.filter(c => c.available).every(c => c.connected);

  const handleContinue = () => {
    if (!allConnected) {
      capture('wearable_connect_skipped');
      trackCio('wearable_connect_skipped');
    }
    onContinue();
  };

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />
      <View style={[styles.shell, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <TouchableOpacity testID="connect-sources-back" accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} activeOpacity={0.75} style={styles.backBtn}>
            <ArrowLeft size={19} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.heading}>Let's Connect your World</Text>
          <Text style={styles.description}>
            Reviel becomes more intelligent with each data source you connect. Every one is optional.
          </Text>
          <View style={styles.list}>
            {cards.map(card => <SourceRow key={card.key} card={card} />)}
          </View>
        </ScrollView>

        <Text style={styles.note}>You can come back to this whenever it feels useful.</Text>
        <TouchableOpacity onPress={handleContinue} activeOpacity={0.7} style={styles.skipBtn}>
          <Text style={styles.skipText}>{allConnected ? 'Continue' : 'Skip for now'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.72 },
  shell: { flex: 1, paddingHorizontal: 22 },
  scrollContent: { paddingBottom: 12 },

  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1, borderColor: colors.glassBorder,
    marginBottom: 17,
  },
  heading: {
    fontFamily: CanelaText.Bold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.paper,
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  description: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.cloud,
    marginBottom: 22,
  },

  list: { gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  cardDisabled: { opacity: 0.6 },
  cardIcon: {
    width: 38, height: 38, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
  cardCopy: { flex: 1, gap: 2 },
  cardTitle: { fontFamily: Archivo.SemiBold, fontSize: 15, color: colors.paper },
  cardSubtitle: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },
  comingSoon: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },

  actionPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 14, borderWidth: 1, borderColor: colors.glassBorder,
  },
  actionPillConnected: { backgroundColor: colors.success, borderColor: colors.success },
  actionPillText: { fontFamily: Archivo.SemiBold, fontSize: 12, color: colors.paper },

  note: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
    textAlign: 'center',
    marginTop: 14,
  },
  skipBtn: { alignItems: 'center', paddingVertical: 14 },
  skipText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
    textDecorationLine: 'underline',
  },
});

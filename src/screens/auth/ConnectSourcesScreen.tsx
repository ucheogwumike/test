import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Heart, CalendarBlank, DeviceMobile, MusicNotes, Check,
  UserCircle, UserPlus, CheckCircle as CheckCircleIcon, CaretRight,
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
import { accountApi } from '../../api/account';
import { confirmAuth, markSetupComplete, syncIntegrationMeta } from '../../store/slices/authSlice';
import { redeemReferralCode } from '../../store/slices/referralSlice';
import { takePendingDebugPlan } from '../../store/onboardingWizardData';
import { debugForceActiveSubscription } from '../../store/slices/billingSlice';
import { capture, captureOnboardingCompleted } from '../../lib/analytics/posthog';
import ContactPicker from '../../components/ContactPicker';
import type { ReachOutContact } from '../../types/api';
import type { ConnectSourcesScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

// First-run "connect your world" prompt, shown at the end of the post-onboarding
// wizard — the last screen before the person actually enters the app. Every
// card is optional and reuses the same connect thunks and status-sync pattern
// as Settings > Connected Services (ConnectedServicesScreen.tsx) — same card
// set (no separate Fitbit/Oura cards, matching that screen; Fitbit's API
// source is still reachable later from Settings), same AppState-driven
// refresh on return.
//
// The reach-out (crisis) contact picker below is onboarding-only — it
// intentionally has no equivalent card in Settings' Connected Services.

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

export default function ConnectSourcesScreen({}: ConnectSourcesScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { googleHealth, calendar, spotify, itunes } = useAppSelector(s => s.integrations);
  const [screenTimeOn, setScreenTimeOn] = useState(false);
  const [screenTimeBusy, setScreenTimeBusy] = useState(false);
  const [reachOutContact, setReachOutContact] = useState<ReachOutContact | null>(null);
  const [showContactPicker, setShowContactPicker] = useState(false);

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

  // This is the last screen of the signup funnel — connecting is optional and
  // never blocks it, so "Skip for now" is what actually drops the person into
  // the app, same as it would after connecting one or more sources.
  const finishOnboarding = (skippedWearables: boolean) => {
    if (skippedWearables) capture('wearable_connect_skipped');
    captureOnboardingCompleted();
    const debugPlan = __DEV__ ? takePendingDebugPlan() : null;
    if (debugPlan) dispatch(debugForceActiveSubscription(debugPlan));
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
    dispatch(redeemReferralCode());
  };

  // Called pre-confirmAuth (still mid-onboarding here), so this goes straight
  // to the API rather than through authSlice's saveReachOutContact thunk —
  // that thunk merges against state.auth.user, which is still null at this
  // point in the flow (see PostOnboardingChatScreen for the same pattern).
  const pickReachOutContact = (contact: ReachOutContact | null) => {
    setReachOutContact(contact);
    setShowContactPicker(false);
    accountApi.setup({ meta_data: { reach_out_contact: contact } }).catch(() => {});
  };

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
      available: false,
      onConnect: () => dispatch(connectSpotify()),
    },
  ];

  const allConnected = cards.filter(c => c.available).every(c => c.connected);

  if (showContactPicker) {
    return (
      <View style={styles.container}>
        <View style={styles.overlay} pointerEvents="none" />
        <View style={{ flex: 1, paddingTop: insets.top + 10 }}>
          <ContactPicker
            title="Your person"
            onCancel={() => setShowContactPicker(false)}
            onSelect={pickReachOutContact}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />
      <View style={[styles.shell, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <Text style={styles.heading}>Let's Connect your World</Text>
          <Text style={styles.description}>
            Reviel becomes more intelligent with each data source you connect. Every one is optional.
          </Text>
          <View style={styles.list}>
            {cards.map(card => <SourceRow key={card.key} card={card} />)}
          </View>

          <Text style={styles.sectionLabel}>WHO SHOULD I HELP YOU REACH?</Text>
          <Text style={styles.sectionHint}>
            Pick one person for the hard moments — no scrolling, no deciding, when it counts.
          </Text>
          <TouchableOpacity
            style={styles.contactBtn}
            onPress={() => setShowContactPicker(true)}
            activeOpacity={0.75}
          >
            {reachOutContact ? (
              <UserCircle size={20} color={colors.cloud} weight="regular" />
            ) : (
              <UserPlus size={20} color={colors.cloud} weight="regular" />
            )}
            <View style={styles.contactBtnBody}>
              <Text style={[styles.contactBtnText, reachOutContact && styles.contactBtnTextFilled]}>
                {reachOutContact ? reachOutContact.name : 'Pick from contacts'}
              </Text>
              {!!reachOutContact?.phone && (
                <Text style={styles.contactBtnPhone}>{reachOutContact.phone}</Text>
              )}
            </View>
            {reachOutContact
              ? <CheckCircleIcon size={20} color={colors.success} weight="fill" />
              : <CaretRight size={16} color={colors.frostText} weight="bold" />}
          </TouchableOpacity>
          {reachOutContact && (
            <TouchableOpacity onPress={() => pickReachOutContact(null)} activeOpacity={0.7}>
              <Text style={styles.contactClear}>Remove</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        <Text style={styles.note}>You can come back to this whenever it feels useful.</Text>
        <TouchableOpacity onPress={() => finishOnboarding(!allConnected)} activeOpacity={0.7} style={styles.skipBtn}>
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

  sectionLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.5,
    color: colors.frostText,
    marginTop: 26,
    marginBottom: 6,
  },
  sectionHint: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.cloud,
    marginBottom: 14,
  },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: CARD,
    borderWidth: 0.5,
    borderColor: CARD_B,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 12,
  },
  contactBtnBody: { flex: 1, gap: 2 },
  contactBtnText: { fontFamily: Archivo.Regular, fontSize: 15, color: colors.frostText },
  contactBtnTextFilled: { color: colors.paper, fontFamily: Archivo.SemiBold },
  contactBtnPhone: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText },
  contactClear: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    textDecorationLine: 'underline',
    marginBottom: 12,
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

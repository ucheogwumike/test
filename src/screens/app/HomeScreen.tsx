import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, Image, Modal,
  StyleSheet, Animated, Easing, KeyboardAvoidingView, Platform, BackHandler,
} from 'react-native';
import { RadioButton, Waves, Clock, Cube, Sun, BellSimple, Gear } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import PresenceTab  from './tabs/PresenceTab';
import PatternsTab  from './tabs/PatternsTab';
import HistoryTab   from './tabs/HistoryTab';
import ResourcesTab from './tabs/ResourcesTab';
import EnvironmentDrawer from '../../../components/EnvironmentDrawer';
import PlanYourDayModal from './plan/PlanYourDayModal';
import HelpScreen from '../auth/HelpScreen';
import SettingsNavigator from './settings/SettingsNavigator';
import type { SettingsScreenName } from './settings/types';
import { useAppSelector } from '../../hooks/useAppSelector';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useThemeGlassSurface } from '../../hooks/useThemeGlassSurface';
import { sendMessage, startChatSession } from '../../store/slices/intelligenceSlice';
import { completeTour } from '../../store/slices/authSlice';
import { clearPendingDeepLink, fetchNotificationReveal } from '../../store/slices/notificationsSlice';
import { hydrateCampaign } from '../../store/slices/campaignSlice';
import { go as goToCampaign } from '../../features/campaigns/campaignNav';
import { parseNotificationReveal } from '../../utils/notificationMessage';
import BroadcastingOrb from '../../components/BroadcastingOrb';
import { buildPerspectiveFollowupMessage, type PerspectiveAnswers } from '../../constants/regulation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import TourGuide from '../../../components/TourGuide';
import { useMusicV2PlaysReporter } from '../../features/musicV2/useMusicV2PlaysReporter';
import type { AppStackParamList } from '../../types/navigation';
import colors from '../../constants/colors';
import { Archivo } from '../../constants/fonts';
import { hexAlpha } from '../../constants/accentColors';

type Tab = 'Presence' | 'Patterns' | 'History' | 'Resources';

type ResourceDeepLink =
  | { resource: 'reachout'; source?: Tab }
  | { resource: 'breathing'; duration: number; source?: Tab }
  | { resource: 'grounding'; source?: Tab }
  | { resource: 'coping'; source?: Tab }
  | { resource: 'perspective'; source?: Tab }
  | { resource: 'voicenotes'; voiceNoteId?: string; source?: Tab }
  | null;

const TABS: { name: Tab; Icon: typeof RadioButton }[] = [
  { name: 'Presence',  Icon: RadioButton },
  { name: 'Patterns',  Icon: Waves },
  { name: 'History',   Icon: Clock },
  { name: 'Resources', Icon: Cube },
];

/** Pre-account tour flag. Only read now, to migrate existing users across (see
 * the migration effect in HomeScreen); nothing writes it any more. */
const LEGACY_TOUR_KEY = '@reviel:presence_tour_completed';

const RESOURCE_FOLLOWUP: Record<string, string> = {
  breathing:  'I just did the breathing exercise.',
  grounding:  'I just did the grounding exercise.',
  coping:     'I just did a coping exercise.',
  reachout:   'I just used the reach out feature.',
  voicenotes: 'I just listened to a voice note.',
};

export default function HomeScreen() {
  const insets      = useSafeAreaInsets();
  const dispatch    = useAppDispatch();
  const navigation  = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const messages    = useAppSelector((s) => s.intelligence.messages);
  const isLoading   = useAppSelector((s) => s.intelligence.isLoading);
  const chatError   = useAppSelector((s) => s.intelligence.error);
  const user        = useAppSelector((s) => s.auth.user);
  const pendingDeepLink = useAppSelector((s) => s.notifications.pendingDeepLink);
  const chatSessionId = useAppSelector((s) => s.intelligence.chatSessionId);
  const themeGlassSurface = useThemeGlassSurface();
  const hasMessages = messages.length > 0;
  const [activeTab, setActiveTab] = useState<Tab>('Presence');
  const [themeDrawerOpen,    setThemeDrawerOpen]    = useState(false);
  const [settingsOpen,       setSettingsOpen]       = useState(false);
  const [planModalOpen,      setPlanModalOpen]      = useState(false);
  const [helpModalOpen,      setHelpModalOpen]      = useState(false);
  const [reopenPlanDate,     setReopenPlanDate]     = useState<string | null>(null);
  const [settingsInitialScreen, setSettingsInitialScreen] = useState<SettingsScreenName | undefined>(undefined);
  const [resourceDeepLink, setResourceDeepLink] = useState<ResourceDeepLink>(null);

  // Passive background listening reporter for Music V2 (docx Part 2e) —
  // mounted here, not in ResourcesTab, so it keeps watching regardless of
  // which tab is active.
  useMusicV2PlaysReporter();

  // ── First-run tour ──────────────────────────────────────────────────────────
  // Whether the tour has been seen is a property of the *account*, read off
  // user.meta_data (see authSlice's completeTour). It used to be a device-local
  // AsyncStorage flag, which got it wrong in both directions: the user was
  // re-toured after switching phones, and a second account signing in on this
  // phone never saw it at all.
  const tourCompleted = user?.meta_data?.tour_completed === true;
  // Session-local, so dismissing hides it instantly and keeps it hidden even if
  // the server sync below is still in flight or fails.
  const [tourDismissed, setTourDismissed] = useState(false);
  // Gates the first render until the legacy-flag lookup resolves, so users
  // mid-migration don't get a flash of the tour before it's suppressed.
  const [legacyTourChecked, setLegacyTourChecked] = useState(false);

  const showTour = !!user && !tourCompleted && !tourDismissed && legacyTourChecked;

  // One-time migration off the device-local flag: anyone who finished the tour
  // before it moved onto the account would otherwise be shown it a second time.
  useEffect(() => {
    if (!user || tourCompleted) { setLegacyTourChecked(true); return; }
    let cancelled = false;
    AsyncStorage.getItem(LEGACY_TOUR_KEY)
      .then((seen) => {
        if (cancelled) return;
        if (seen) {
          setTourDismissed(true);
          dispatch(completeTour());
          AsyncStorage.removeItem(LEGACY_TOUR_KEY).catch(() => {});
        }
        setLegacyTourChecked(true);
      })
      .catch(() => { if (!cancelled) setLegacyTourChecked(true); });
    return () => { cancelled = true; };
  }, [user, tourCompleted]);

  const handleFinishTour = () => {
    // Hide immediately, persist in the background. A failed sync must not bounce
    // the tour back on top of the user mid-session — worst case it reappears on
    // the next launch, which is the right way for a first-run hint to fail.
    setTourDismissed(true);
    dispatch(completeTour());
  };

  // Reset deep link when leaving Resources so normal tab nav shows the list
  useEffect(() => {
    if (activeTab !== 'Resources') setResourceDeepLink(null);
  }, [activeTab]);

  // Android hardware back: from Patterns/History/Resources, go to Presence instead
  // of falling through to the stack (which would exit the app, since Home sits at
  // the root of AppNavigator).
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (activeTab !== 'Presence') {
          setActiveTab('Presence');
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [activeTab]),
  );

  const goToReachOut = useCallback(() => {
    setResourceDeepLink({ resource: 'reachout' });
    setActiveTab('Resources');
  }, []);

  const goToBreathing = useCallback((duration: number) => {
    setResourceDeepLink({ resource: 'breathing', duration, source: 'Presence' });
    setActiveTab('Resources');
  }, []);

  const goToGrounding = useCallback(() => {
    setResourceDeepLink({ resource: 'grounding', source: 'Presence' });
    setActiveTab('Resources');
  }, []);

  const goToCoping = useCallback(() => {
    setResourceDeepLink({ resource: 'coping', source: 'Presence' });
    setActiveTab('Resources');
  }, []);

  const goToPerspective = useCallback(() => {
    setResourceDeepLink({ resource: 'perspective', source: 'Presence' });
    setActiveTab('Resources');
  }, []);

  const goToVoiceNotes = useCallback((voiceNoteId?: string) => {
    setResourceDeepLink({ resource: 'voicenotes', voiceNoteId, source: 'Presence' });
    setActiveTab('Resources');
  }, []);

  // Consume a notification tap (or cold-start launch) routed here via redux by RootNavigator.
  // Crisis bypasses the app entirely and goes straight to the Connect/reach-out UI; a
  // weekly-reflection INAPP notification goes straight to the recap screen; everything else
  // switches to the Presence tab, fetches the reveal by ref_id, and forwards it to REVIEL as
  // a silent system turn — mirroring what handleResourceReturn already does below, and what
  // the backend's build_two_layer_output doc comment describes as the intended client flow
  // ("fetches the full envelope ... then renders display_title/message and forwards
  // reviel_payload to REVIEL"). primary_instruction (reviel_checkin notifications) already
  // reads as a ready-to-send instruction; other categories' reveal is plain copy_bank text.
  useEffect(() => {
    if (!pendingDeepLink) return;
    if (pendingDeepLink.kind === 'crisis') {
      goToReachOut();
    } else if (pendingDeepLink.kind === 'weekly_recap') {
      navigation.navigate('WeeklyRecap');
    } else if (pendingDeepLink.kind === 'tab') {
      setActiveTab(pendingDeepLink.tab);
    } else if (pendingDeepLink.kind === 'resource') {
      const { resource } = pendingDeepLink;
      if (resource === 'reachout') goToReachOut();
      else if (resource === 'breathing') goToBreathing(pendingDeepLink.duration ?? 60);
      else goToVoiceNotes(pendingDeepLink.voiceNoteId);
    } else if (pendingDeepLink.kind === 'settings') {
      setActiveTab('Presence');
      setSettingsInitialScreen(pendingDeepLink.screen);
      setSettingsOpen(true);
    } else if (pendingDeepLink.kind === 'campaign') {
      setActiveTab('Presence');
      dispatch(hydrateCampaign()).unwrap().then((state) => {
        const nt = state.notification_type;
        if (!nt || nt === 'none') return;
        if (nt === 'trial_day_13') goToCampaign('/campaign-billing');
        else if (nt.endsWith('_offer')) goToCampaign('/campaign-offer');
        else if (nt.endsWith('_week_ready') || nt === 'people_note_arrived') goToCampaign('/campaign-story');
      }).catch(() => {});
    } else if (pendingDeepLink.kind === 'shareInvite') {
      setActiveTab('Presence');
      goToCampaign(`/campaign-share-invite?t=${encodeURIComponent(pendingDeepLink.token)}`);
    } else {
      setActiveTab('Presence');
      const { ref_id, fallbackMessage } = pendingDeepLink;
      (async () => {
        let seedText = fallbackMessage.trim();
        try {
          const reveal = await dispatch(fetchNotificationReveal(ref_id)).unwrap();
          const parsed = parseNotificationReveal(reveal.reveal);
          // `||`, not `??` — an empty string from the reveal (seen on the v2 reveal
          // endpoint) must fall through to the fallback text too, not just null/undefined.
          const revealText = parsed.primaryInstruction || parsed.displayMessage || parsed.plainText;
          if (revealText) seedText = revealText.trim();
        } catch {
          // Reveal fetch failed — fall back to the plain lock_screen_line text from the tap.
        }
        if (!seedText) return;
        const sessionId = chatSessionId ?? await dispatch(startChatSession({ user_id: user?.user_id ?? 'anonymous' })).unwrap().catch(() => null);
        dispatch(sendMessage({
          message: `[System] ${seedText}`,
          user_id: user?.user_id ?? 'anonymous',
          silent: true,
          chat_session_id: sessionId,
        }));
      })();
    }
    dispatch(clearPendingDeepLink());
  }, [pendingDeepLink, goToReachOut, goToBreathing, goToVoiceNotes, navigation, dispatch, chatSessionId, user]);

  const handleResourceReturn = useCallback((resource: string) => {
    setActiveTab('Presence');
    const msg = RESOURCE_FOLLOWUP[resource] ?? 'I just completed a resource.';
    // "[System] " keeps this silent, auto-sent turn out of the user-facing chat
    // history — see HistoryTab's isSystemQuery()/SYSTEM_QUERY_PATTERN.
    dispatch(sendMessage({ message: `[System] ${msg}`, user_id: user?.user_id ?? 'anonymous', silent: true }));
  }, [dispatch, user]);

  // Perspective carries the person's own answers rather than a generic
  // "I just did X" line, so it bypasses RESOURCE_FOLLOWUP and builds its own
  // prompt — still sent silently (see buildPerspectiveFollowupMessage's
  // "[PERSPECTIVE_RESPONSES]" tag, matched by HistoryTab's isSystemQuery()).
  const handlePerspectiveComplete = useCallback((answers: PerspectiveAnswers) => {
    setActiveTab('Presence');
    dispatch(sendMessage({
      message: buildPerspectiveFollowupMessage(answers),
      user_id: user?.user_id ?? 'anonymous',
      silent: true,
    }));
  }, [dispatch, user]);

  const orbOpacity     = useRef(new Animated.Value(0)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  const presenceChatActive = activeTab === 'Presence' && (hasMessages || isLoading || !!chatError);

  useEffect(() => {
    Animated.timing(orbOpacity, {
      toValue: hasMessages ? 1 : 0,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [hasMessages]);

  useEffect(() => {
    Animated.timing(overlayOpacity, {
      toValue: presenceChatActive ? 1 : 0,
      duration: presenceChatActive ? 400 : 600,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [presenceChatActive]);

  const renderTab = () => {
    switch (activeTab) {
      case 'Presence':  return (
        <PresenceTab
          onGoToBreathing={goToBreathing}
          onGoToGrounding={goToGrounding}
          onGoToCoping={goToCoping}
          onGoToReachOut={goToReachOut}
          onGoToPerspective={goToPerspective}
          onGoToVoiceNotes={goToVoiceNotes}
          onGoToPlanYourDay={() => setPlanModalOpen(true)}
          onGoToHelp={() => setHelpModalOpen(true)}
          covered={settingsOpen || planModalOpen || helpModalOpen || themeDrawerOpen}
        />
      );
      case 'Patterns':  return (
        <PatternsTab
          onOpenSettings={(screen) => { setSettingsInitialScreen(screen); setSettingsOpen(true); }}
          onGoToReachOut={goToReachOut}
          onGoToPresence={() => setActiveTab('Presence')}
          onGoToPlanYourDay={() => setPlanModalOpen(true)}
        />
      );
      case 'History':   return (
        <HistoryTab
          onOpenTheme={() => setThemeDrawerOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onContinueChat={() => setActiveTab('Presence')}
          onReopenPlan={(date) => setReopenPlanDate(date)}
        />
      );
      case 'Resources': return (
        <ResourcesTab
          initialView={resourceDeepLink?.resource}
          initialBreathingDuration={
            resourceDeepLink?.resource === 'breathing' ? resourceDeepLink.duration : undefined
          }
          initialVoiceNoteId={
            resourceDeepLink?.resource === 'voicenotes' ? resourceDeepLink.voiceNoteId : undefined
          }
          onDeepLinkBack={
            resourceDeepLink?.source === 'Presence'
              ? () => handleResourceReturn(resourceDeepLink.resource)
              : resourceDeepLink?.source
                ? () => setActiveTab(resourceDeepLink.source!)
                : undefined
          }
          onPerspectiveComplete={handlePerspectiveComplete}
        />
      );
    }
  };

  const HEADER_ACTIONS = [
    { Icon: Sun,        label: 'Theme',        onPress: () => setThemeDrawerOpen(true) },
    { Icon: BellSimple, label: 'Notification', onPress: () => navigation.navigate('NotificationHistory') },
    { Icon: Gear,       label: 'Settings',     onPress: () => setSettingsOpen(true) },
  ];

  return (
    <View style={styles.container}>
      {/* ── Root-level Overlays (stretches to fill status bar and tab bar) ── */}
      <Animated.View style={[styles.presenceOverlay, { opacity: overlayOpacity }]} pointerEvents="none" />

      {activeTab === 'Resources' && (
        <View style={[styles.resourcesOverlay, StyleSheet.absoluteFillObject]} pointerEvents="none" />
      )}
      {activeTab === 'History' && (
        <View style={[styles.patternsOverlay, StyleSheet.absoluteFillObject]} pointerEvents="none" />
      )}
      {activeTab === 'Patterns' && (
        <View style={[styles.patternsScrim, StyleSheet.absoluteFillObject]} pointerEvents="none" />
      )}

      {/* ── Main Area (Header + content) with status bar padding ── */}
      <View style={[styles.mainArea, { paddingTop: insets.top }]}>
        {/* ── Header (hidden when on History tab to let HistoryTab render its custom headers) ── */}
        {activeTab !== 'History' && activeTab !== 'Patterns' && (
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Image
                source={require('../../../assets/Reviel.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <Animated.View style={{ opacity: orbOpacity }} pointerEvents="none">
                <BroadcastingOrb orbSize={9} maxScale={3.8} duration={2400} />
              </Animated.View>
            </View>
            <View style={styles.headerActions}>
              {HEADER_ACTIONS.map(({ Icon, label, onPress }) => (
                <TouchableOpacity key={label} style={styles.headerBtn} activeOpacity={0.7} onPress={onPress}>
                  <View style={styles.headerIconWrap}>
                    <Icon size={20} color={colors.paper} weight="regular" />
                  </View>
                  <Text style={styles.headerBtnLabel}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* ── Tab content ──────────────────────────────────────────────── */}
        {/* Only Presence has a real composer that needs keyboard avoidance —
            wrapping every tab in this made keyboard-frame events (even ones
            from an unrelated stale screen, e.g. Settings' Modal not unmounting
            its children) shift whichever tab happened to be on screen. */}
        {activeTab === 'Presence' ? (
          <KeyboardAvoidingView
            style={styles.content}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {renderTab()}
          </KeyboardAvoidingView>
        ) : (
          <View style={styles.content}>
            {renderTab()}
          </View>
        )}
      </View>

      {/* ── Tab bar ────────────────────────────────────────────────────── */}
      <View style={[styles.tabBar, { backgroundColor: themeGlassSurface }]}>
        {TABS.map(({ name, Icon }) => {
          const active = activeTab === name;
          return (
            <TouchableOpacity
              key={name}
              style={styles.tabItem}
              onPress={() => setActiveTab(name)}
              activeOpacity={0.7}
            >
              <Icon
                size={24}
                color={active ? colors.paper : colors.muted}
                weight={active ? 'fill' : 'regular'}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Safe area fill (home indicator zone) ──────────────────────── */}
      {insets.bottom > 0 && (
        <View style={[styles.safeAreaFill, { height: insets.bottom, backgroundColor: themeGlassSurface }]} />
      )}

      <EnvironmentDrawer
        visible={themeDrawerOpen}
        onClose={() => setThemeDrawerOpen(false)}
      />

      <PlanYourDayModal
        key="create"
        visible={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
      />

      <PlanYourDayModal
        key={reopenPlanDate ?? 'reopen'}
        visible={!!reopenPlanDate}
        reopenDate={reopenPlanDate ?? undefined}
        onClose={() => setReopenPlanDate(null)}
      />

      {/* Crisis "Get help now" — HelpScreen only has a route on the auth/
          onboarding stack (see navigation/index.tsx, AuthNavigator.tsx), so
          once signed in it's reached as a modal instead, same pattern as
          Plan Your Day / Settings above. */}
      <Modal visible={helpModalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setHelpModalOpen(false)}>
        <HelpScreen onBack={() => setHelpModalOpen(false)} />
      </Modal>

      <SettingsNavigator
        visible={settingsOpen}
        onClose={(opts) => {
          setSettingsOpen(false);
          setSettingsInitialScreen(undefined);
          // Set specifically from IntegrationSuccessScreen's Done/Continue —
          // settings may have been opened from another tab (e.g. Patterns'
          // "Connect" prompt), but a freshly-connected integration belongs
          // on Presence regardless of where the flow started.
          if (opts?.returnToPresence) setActiveTab('Presence');
        }}
        initialScreen={settingsInitialScreen}
      />

      {showTour && <TourGuide onFinish={handleFinishTour} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: hexAlpha(colors.seaDeep, 0.35),
  },
  presenceOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.notificationPanel,
    zIndex: 0,
  },

  // ── Header ──────────────────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  logo: {
    width: 90,
    height: 44,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  headerBtn: {
    alignItems: 'center',
    gap: 4,
  },
  headerIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 10,
    color: colors.frostText,
    letterSpacing: 0.2,
  },

  // ── Main area (header + content, overlay scoped here) ───────────────────────
  mainArea: {
    flex: 1,
  },
  resourcesOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.notificationPanel,
  },
  patternsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.frostHistory,
  },
  // Patterns sits under dense text and charts, so it gets a deeper scrim than History.
  patternsScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 10, 15, 0.62)',
  },

  // ── Content ─────────────────────────────────────────────────────────────────
  content: {
    flex: 1,
  },

  // ── Tab bar ─────────────────────────────────────────────────────────────────
  tabBar: {
    flexDirection: 'row',
    paddingTop: 10,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: colors.glassNavigationBorder,
  },
  safeAreaFill: {},
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  tabLabel: {
    fontFamily: Archivo.Regular,
    fontSize: 11,
    color: colors.muted,
    letterSpacing: 0.2,
  },
  tabLabelActive: {
    fontFamily: Archivo.SemiBold,
    color: colors.paper,
  },
});

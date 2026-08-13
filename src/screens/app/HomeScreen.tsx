import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, Image,
  StyleSheet, Animated, Easing, KeyboardAvoidingView, Platform, BackHandler,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import PresenceTab  from './tabs/PresenceTab';
import PatternsTab  from './tabs/PatternsTab';
import HistoryTab   from './tabs/HistoryTab';
import ResourcesTab from './tabs/ResourcesTab';
import EnvironmentDrawer from '../../../components/EnvironmentDrawer';
import SettingsNavigator from './settings/SettingsNavigator';
import type { SettingsScreenName } from './settings/types';
import { useAppSelector } from '../../hooks/useAppSelector';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { sendMessage } from '../../store/slices/intelligenceSlice';
import { clearPendingDeepLink } from '../../store/slices/notificationsSlice';
import BroadcastingOrb from '../../components/BroadcastingOrb';
import AsyncStorage from '@react-native-async-storage/async-storage';
import TourGuide from '../../../components/TourGuide';
import type { AppStackParamList } from '../../types/navigation';

type Tab = 'Presence' | 'Patterns' | 'History' | 'Resources';

type ResourceDeepLink =
  | { resource: 'reachout'; source?: Tab }
  | { resource: 'breathing'; duration: number; source?: Tab }
  | { resource: 'grounding'; source?: Tab }
  | { resource: 'coping'; source?: Tab }
  | null;

const TABS: { name: Tab; icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'Presence',  icon: 'radio-button-off-outline', iconActive: 'radio-button-on'   },
  { name: 'Patterns',  icon: 'pulse-outline',            iconActive: 'pulse'              },
  { name: 'History',   icon: 'time-outline',             iconActive: 'time'               },
  { name: 'Resources', icon: 'cube-outline',             iconActive: 'cube'               },
];

const RESOURCE_FOLLOWUP: Record<string, string> = {
  breathing:  'I just did the breathing exercise.',
  grounding:  'I just did the grounding exercise.',
  coping:     'I just did a coping exercise.',
  reachout:   'I just used the reach out feature.',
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
  const hasMessages = messages.length > 0;
  const [activeTab, setActiveTab] = useState<Tab>('Presence');
  const [themeDrawerOpen,    setThemeDrawerOpen]    = useState(false);
  const [settingsOpen,       setSettingsOpen]       = useState(false);
  const [settingsInitialScreen, setSettingsInitialScreen] = useState<SettingsScreenName | undefined>(undefined);
  const [resourceDeepLink, setResourceDeepLink] = useState<ResourceDeepLink>(null);

  const [showTour, setShowTour] = useState(false);

  useEffect(() => {
    const checkTourStatus = async () => {
      try {
        const completed = await AsyncStorage.getItem('@reviel:presence_tour_completed');
        if (!completed) {
          setShowTour(true);
        }
      } catch (e) {
        // Safe fallback
      }
    };
    checkTourStatus();
  }, []);

  const handleFinishTour = async () => {
    try {
      await AsyncStorage.setItem('@reviel:presence_tour_completed', 'true');
    } catch (e) {
      // Safe fallback
    }
    setShowTour(false);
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

  // Consume a notification tap (or cold-start launch) routed here via redux by RootNavigator.
  // Crisis bypasses the reveal screen entirely and goes straight to the Connect/reach-out UI.
  useEffect(() => {
    if (!pendingDeepLink) return;
    if (pendingDeepLink.type === 'crisis') {
      goToReachOut();
    } else {
      navigation.navigate('NotificationReveal', { ref_id: pendingDeepLink.ref_id, category: pendingDeepLink.type });
    }
    dispatch(clearPendingDeepLink());
  }, [pendingDeepLink, goToReachOut, navigation, dispatch]);

  const handleResourceReturn = useCallback((resource: string) => {
    setActiveTab('Presence');
    const msg = RESOURCE_FOLLOWUP[resource] ?? 'I just completed a resource.';
    // "[System] " keeps this silent, auto-sent turn out of the user-facing chat
    // history — see HistoryTab's isSystemQuery()/SYSTEM_QUERY_PATTERN.
    dispatch(sendMessage({ message: `[System] ${msg}`, user_id: user?.user_id ?? 'anonymous', silent: true }));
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
      case 'Presence':  return <PresenceTab onGoToBreathing={goToBreathing} onGoToGrounding={goToGrounding} onGoToCoping={goToCoping} onGoToReachOut={goToReachOut} />;
      case 'Patterns':  return (
        <PatternsTab
          onOpenSettings={(screen) => { setSettingsInitialScreen(screen); setSettingsOpen(true); }}
          onGoToReachOut={goToReachOut}
        />
      );
      case 'History':   return (
        <HistoryTab
          onOpenTheme={() => setThemeDrawerOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onContinueChat={() => setActiveTab('Presence')}
        />
      );
      case 'Resources': return (
        <ResourcesTab
          initialView={resourceDeepLink?.resource}
          initialBreathingDuration={
            resourceDeepLink?.resource === 'breathing' ? resourceDeepLink.duration : undefined
          }
          onDeepLinkBack={
            resourceDeepLink?.source === 'Presence'
              ? () => handleResourceReturn(resourceDeepLink.resource)
              : resourceDeepLink?.source
                ? () => setActiveTab(resourceDeepLink.source!)
                : undefined
          }
        />
      );
    }
  };

  const HEADER_ACTIONS = [
    { icon: 'sunny-outline'         as keyof typeof Ionicons.glyphMap, label: 'Theme',         onPress: () => setThemeDrawerOpen(true) },
    { icon: 'notifications-outline' as keyof typeof Ionicons.glyphMap, label: 'Notification',  onPress: () => navigation.navigate('NotificationHistory') },
    { icon: 'settings-outline'      as keyof typeof Ionicons.glyphMap, label: 'Settings',      onPress: () => setSettingsOpen(true) },
  ];

  return (
    <View style={styles.container}>
      {/* ── Root-level Overlays (stretches to fill status bar and tab bar) ── */}
      <Animated.View style={[styles.presenceOverlay, { opacity: overlayOpacity }]} pointerEvents="none" />

      {activeTab === 'Resources' && (
        <View style={[styles.resourcesOverlay, StyleSheet.absoluteFillObject]} pointerEvents="none" />
      )}
      {(activeTab === 'Patterns' || activeTab === 'History') && (
        <View style={[styles.patternsOverlay, StyleSheet.absoluteFillObject]} pointerEvents="none" />
      )}

      {/* ── Main Area (Header + content) with status bar padding ── */}
      <View style={[styles.mainArea, { paddingTop: insets.top }]}>
        {/* ── Header (hidden when on History tab to let HistoryTab render its custom headers) ── */}
        {activeTab !== 'History' && (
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
              {HEADER_ACTIONS.map(({ icon, label, onPress }) => (
                <TouchableOpacity key={label} style={styles.headerBtn} activeOpacity={0.7} onPress={onPress}>
                  <View style={styles.headerIconWrap}>
                    <Ionicons name={icon} size={20} color="rgba(255,255,255,0.9)" />
                  </View>
                  <Text style={styles.headerBtnLabel}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* ── Tab content ──────────────────────────────────────────────── */}
        <KeyboardAvoidingView
          style={styles.content}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 88}
        >
          {renderTab()}
        </KeyboardAvoidingView>
      </View>

      {/* ── Tab bar ────────────────────────────────────────────────────── */}
      <View style={styles.tabBar}>
        {TABS.map(({ name, icon, iconActive }) => {
          const active = activeTab === name;
          return (
            <TouchableOpacity
              key={name}
              style={styles.tabItem}
              onPress={() => setActiveTab(name)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={active ? iconActive : icon}
                size={24}
                color={active ? '#ffffff' : 'rgba(255,255,255,0.45)'}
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
        <View style={[styles.safeAreaFill, { height: insets.bottom }]} />
      )}

      <EnvironmentDrawer
        visible={themeDrawerOpen}
        onClose={() => setThemeDrawerOpen(false)}
      />

      <SettingsNavigator
        visible={settingsOpen}
        onClose={() => { setSettingsOpen(false); setSettingsInitialScreen(undefined); }}
        initialScreen={settingsInitialScreen}
      />

      {showTour && <TourGuide onFinish={handleFinishTour} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  presenceOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.88)',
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
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.2,
  },

  // ── Main area (header + content, overlay scoped here) ───────────────────────
  mainArea: {
    flex: 1,
  },
  resourcesOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.88)',
  },
  patternsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.72)',
  },

  // ── Content ─────────────────────────────────────────────────────────────────
  content: {
    flex: 1,
  },

  // ── Tab bar ─────────────────────────────────────────────────────────────────
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(8, 22, 42, 0.88)',
    paddingTop: 10,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  safeAreaFill: {
    backgroundColor: 'rgba(8, 22, 42, 0.88)',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  tabLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.2,
  },
  tabLabelActive: {
    color: '#ffffff',
    fontWeight: '500',
  },
});

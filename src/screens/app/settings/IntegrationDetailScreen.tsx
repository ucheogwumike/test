import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, AppState, Modal, Pressable, RefreshControl, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  connectGoogleHealth,
  connectCalendar,
  disconnectGoogleHealth,
  disconnectCalendar,
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchHealthDataOrigins,
  setHealthPrimaryOrigin,
} from '../../../store/slices/integrationsSlice';
import type { HealthSource, CalendarSource } from '../../../store/slices/integrationsSlice';
import SettingsHeader from './SettingsHeader';
import AppModal from '../../../components/AppModal';
import type { SettingsNavProps } from './types';

type ServiceKey = 'health' | 'calendar';

interface ServiceConfig {
  subtitle: string;
  title: string;
  description: string;
  icon: string;
  iconColor: string;
  whatWeRead: { icon: string; title: string; desc: string }[];
  privacyNote: string;
  connectLabel: string;
  successTitle: string;
  successDesc: string;
}

const SERVICE_CONFIG: Record<ServiceKey, ServiceConfig> = {
  health: {
    subtitle: 'HEALTH',
    title: 'Track your physical resilience',
    description: 'Reviel uses anonymised biometric data to understand your energy and recovery cycles — never to judge, only to support.',
    icon: 'fitness-outline',
    iconColor: 'rgba(80,180,120,0.6)',
    whatWeRead: [
      { icon: 'pulse-outline', title: 'Heart Rate Variability', desc: 'HRV reflects your nervous system recovery' },
      { icon: 'heart-outline', title: 'Recent Heart Rate',      desc: 'Elevated resting HR can signal stress' },
    ],
    privacyNote: 'Raw health values are never stored. Only derived signals (e.g. "recovery low today") are used.',
    connectLabel: 'Connect Health',
    successTitle: 'Health Connected',
    successDesc: 'Reviel will now read your health metrics to build a clearer picture of your resilience.',
  },
  calendar: {
    subtitle: 'CALENDAR',
    title: 'Understand your schedule pressure',
    description: 'We detect meeting overload and after-hours work pressure — not the content of your meetings.',
    icon: 'calendar-outline',
    iconColor: 'rgba(80,130,255,0.6)',
    whatWeRead: [
      { icon: 'layers-outline', title: 'Meeting Density',    desc: 'Number of events per day to detect cognitive overload' },
      { icon: 'time-outline',   title: 'After-hours events', desc: 'Late meetings signal burnout risk' },
    ],
    privacyNote: 'Event titles, attendees, and meeting content are never read or stored. We only see timestamp and event count.',
    connectLabel: 'Connect Calendar',
    successTitle: 'Calendar Connected',
    successDesc: "Amazing! We'll now track meeting load and after-hours pressure.",
  },
};

// ── Source picker option ───────────────────────────────────────────────────────

type SourceValue = HealthSource | CalendarSource;

interface SourceOption {
  source: SourceValue;
  icon: string;
  title: string;
  desc: string;
}

// Health Connect is an Android-only on-device API — it doesn't exist on iOS.
// iOS instead reads on-device via Apple HealthKit, or via the Google account
// REST API for wearables (Fitbit, Garmin, etc.) that sync to Google Fit's cloud
// rather than writing into Apple Health.
const HEALTH_SOURCE_OPTIONS: SourceOption[] = Platform.OS === 'ios'
  ? [
      {
        source: 'healthkit',
        icon: 'heart-outline',
        title: 'Apple Health',
        desc: 'Read directly from this device. Works offline — no Google account needed after setup.',
      },
      {
        source: 'api',
        icon: 'cloud-outline',
        title: 'Google Health API',
        desc: 'Connect via your Google account. Reads data synced to Google Fit from wearables and apps.',
      },
    ]
  : [
      {
        source: 'health_connect',
        icon: 'phone-portrait-outline',
        title: 'Android Health Connect',
        desc: 'Read directly from this device. Works offline — no Google account needed after setup.',
      },
    ];

// Apple Calendar (EventKit) is iOS-only — it reads events directly off the
// device and pushes them to the backend, no Google account involved.
const CALENDAR_SOURCE_OPTIONS: SourceOption[] = Platform.OS === 'ios'
  ? [
      {
        source: 'apple_calendar',
        icon: 'calendar-outline',
        title: 'Apple Calendar',
        desc: 'Read directly from this device via EventKit. No Google account needed.',
      },
      {
        source: 'api',
        icon: 'cloud-outline',
        title: 'Google Calendar',
        desc: 'Connect via your Google account.',
      },
    ]
  : [
      {
        source: 'api',
        icon: 'cloud-outline',
        title: 'Google Calendar',
        desc: 'Connect via your Google account.',
      },
    ];

// ── Data-origin (source of truth) picker ───────────────────────────────────────

// Friendly labels for known Health Connect writers; unknown packages fall back
// to the raw package name.
const ORIGIN_META: Record<string, { label: string; icon: string }> = {
  'com.fitbit.FitbitMobile':               { label: 'Fitbit',              icon: 'watch-outline' },
  'com.google.android.apps.fitness':       { label: 'Google Fit',          icon: 'fitness-outline' },
  'com.google.android.apps.healthdata':    { label: 'Health Connect',      icon: 'phone-portrait-outline' },
  'com.sec.android.app.shealth':           { label: 'Samsung Health',      icon: 'heart-outline' },
  'com.garmin.android.apps.connectmobile': { label: 'Garmin Connect',      icon: 'watch-outline' },
  'com.google.android.gms':                { label: 'Google Play services', icon: 'phone-portrait-outline' },
};

function originMeta(pkg: string): { label: string; icon: string } {
  if (ORIGIN_META[pkg]) return ORIGIN_META[pkg];
  // Health Connect tags data it attributes directly to the phone (no
  // originating app) with a synthetic com.android.healthconnect.phone.<hash>
  // id rather than a real package name — show it as "This phone" instead of
  // the raw hash.
  if (pkg.startsWith('com.android.healthconnect.phone')) {
    return { label: 'This phone', icon: 'phone-portrait-outline' };
  }
  return { label: pkg, icon: 'ellipse-outline' };
}

function SourceRadio({ selected, icon, title, desc, badge, onPress }: {
  selected: boolean; icon: string; title: string; desc: string; badge?: string; onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.radioRow} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.readIcon}>
        <Ionicons name={icon as any} size={18} color="rgba(255,255,255,0.8)" />
      </View>
      <View style={styles.radioBody}>
        <View style={styles.radioTitleRow}>
          <Text style={styles.readTitle} numberOfLines={1} ellipsizeMode="middle">{title}</Text>
          {badge && (
            <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View>
          )}
        </View>
        <Text style={styles.readDesc} numberOfLines={1}>{desc}</Text>
      </View>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={20}
        color={selected ? '#4ade80' : 'rgba(255,255,255,0.3)'}
      />
    </TouchableOpacity>
  );
}

export default function IntegrationDetailScreen({ navigate, goBack, params }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const service  = (params?.service ?? 'calendar') as ServiceKey;
  const config   = SERVICE_CONFIG[service] ?? SERVICE_CONFIG.calendar;

  const googleHealth = useAppSelector(s => s.integrations.googleHealth);
  const calendar     = useAppSelector(s => s.integrations.calendar);

  const isConnected = service === 'health' ? googleHealth.connected : calendar.connected;
  const isLoading   = service === 'health' ? googleHealth.isLoading : calendar.isLoading;

  const [connecting,         setConnecting]         = useState(false);
  const [disconnecting,      setDisconnecting]      = useState(false);
  const [confirmVisible,     setConfirmVisible]     = useState(false);
  const [sourcePickerVisible, setSourcePickerVisible] = useState(false);
  const [sourceExplainerVisible, setSourceExplainerVisible] = useState(false);
  const [originsLoading,     setOriginsLoading]     = useState(false);
  const [suggestedOrigin,    setSuggestedOrigin]    = useState<string | null>(null);

  // Health Connect "source of truth" is only relevant once connected on-device.
  const showSourceOfTruth =
    service === 'health' && isConnected && googleHealth.source === 'health_connect';

  const loadOrigins = useCallback(async () => {
    setOriginsLoading(true);
    const res = await dispatch(fetchHealthDataOrigins());
    if ((res as any).meta?.requestStatus === 'fulfilled') {
      setSuggestedOrigin((res.payload as any)?.suggested ?? null);
    }
    setOriginsLoading(false);
  }, [dispatch]);

  useEffect(() => {
    if (showSourceOfTruth) loadOrigins();
  }, [showSourceOfTruth, loadOrigins]);

  const selectPrimary = (pkg: string | null) => {
    dispatch(setHealthPrimaryOrigin(pkg));
  };

  const wasConnecting      = useRef(false);
  const connectingSourceRef = useRef<SourceValue | null>(null);

  const sourceOptions = service === 'health' ? HEALTH_SOURCE_OPTIONS : CALENDAR_SOURCE_OPTIONS;

  const confirmDisconnect = async () => {
    setConfirmVisible(false);
    setDisconnecting(true);
    await dispatch(service === 'health' ? disconnectGoogleHealth() : disconnectCalendar());
    setDisconnecting(false);
  };

  const fetchStatus = () => service === 'health'
    ? dispatch(fetchGoogleHealthStatus())
    : dispatch(fetchCalendarStatus());

  const [refreshing, setRefreshing] = useState(false);
  const handlePullToRefresh = async () => {
    setRefreshing(true);
    await fetchStatus();
    setRefreshing(false);
  };

  // AppState listener — handles OAuth ('api') returns. On-device sources
  // (Health Connect, HealthKit) and calendar finish elsewhere/inline.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'active' && wasConnecting.current) {
        // Health Connect, HealthKit, and Apple Calendar complete inline in their
        // connect handlers (their permission request may resolve without an app
        // background→foreground round-trip, e.g. when re-connecting after a
        // revoke). Only OAuth-style flows (Google Calendar, Google Health 'api')
        // finish via this AppState return.
        if (
          (service === 'health'
            && (connectingSourceRef.current === 'health_connect' || connectingSourceRef.current === 'healthkit'))
          || (service === 'calendar' && connectingSourceRef.current === 'apple_calendar')
        ) return;
        wasConnecting.current = false;
        setConnecting(false);
        const result = await fetchStatus();
        const nowConnected = (result.payload as any)?.connected === true;
        if (nowConnected) {
          navigate('integration-success', {
            title: config.successTitle,
            desc:  config.successDesc,
          });
        }
      }
    });
    return () => sub.remove();
  }, [service]);

  const pendingSourceRef = useRef<SourceValue | null>(null);

  const connectWithSource = (source: SourceValue) => {
    if (service === 'health') handleHealthConnect(source as HealthSource);
    else handleCalendarConnect(source as CalendarSource);
  };

  const handleSourceOptionPress = (source: SourceValue) => {
    if (Platform.OS === 'ios' && (source === 'healthkit' || source === 'apple_calendar')) {
      // iOS won't present the HealthKit/EventKit permission sheet while this
      // picker Modal is still mid-dismiss-animation — it silently queues it,
      // which reads as a long delay. Defer the actual connect call until the
      // Modal's onDismiss fires (iOS-only callback for "fully closed").
      pendingSourceRef.current = source;
      setSourcePickerVisible(false);
      return;
    }
    setSourcePickerVisible(false);
    connectWithSource(source);
  };

  const handleSourcePickerDismissed = () => {
    const source = pendingSourceRef.current;
    pendingSourceRef.current = null;
    if (source) connectWithSource(source);
  };

  const handleHealthConnect = async (source: HealthSource) => {
    connectingSourceRef.current = source;
    setConnecting(true);

    wasConnecting.current = true;
    const result = await dispatch(connectGoogleHealth({ source }));
    if ((result as any).meta?.requestStatus === 'rejected') {
      setConnecting(false);
      wasConnecting.current = false;
      return;
    }

    if (source === 'health_connect' || source === 'healthkit') {
      // Both Health Connect's and HealthKit's permission request have already
      // resolved here, so completion is deterministic — don't wait on an
      // AppState round-trip that may never come (that's what left the spinner
      // rolling when re-connecting after a disconnect).
      wasConnecting.current = false;
      connectingSourceRef.current = null;
      setConnecting(false);
      const statusResult = await fetchStatus();
      if ((statusResult.payload as any)?.connected === true && source === 'health_connect') {
        // Health Connect can have multiple writers (Fitbit, Samsung Health, etc.) —
        // explain the source-of-truth picker below before sending the user onward.
        setSourceExplainerVisible(true);
      } else if ((statusResult.payload as any)?.connected === true) {
        navigate('integration-success', {
          title: config.successTitle,
          desc:  config.successDesc,
        });
      }
      return;
    }

    // source === 'api': connectGoogleHealth opened an OAuth URL; the AppState
    // listener above detects when the user returns from the browser and checks status.
  };

  const handleCalendarConnect = async (source: CalendarSource) => {
    connectingSourceRef.current = source;
    setConnecting(true);
    wasConnecting.current = true;
    const result = await dispatch(connectCalendar({ source }));
    if ((result as any).meta?.requestStatus === 'rejected') {
      setConnecting(false);
      wasConnecting.current = false;
      connectingSourceRef.current = null;
      return;
    }

    if (source === 'apple_calendar') {
      // EventKit's permission request + on-device sync have already resolved
      // here, so completion is deterministic — don't wait on an AppState
      // round-trip that may never come.
      wasConnecting.current = false;
      connectingSourceRef.current = null;
      setConnecting(false);
      const statusResult = await fetchStatus();
      if ((statusResult.payload as any)?.connected === true) {
        navigate('integration-success', {
          title: config.successTitle,
          desc:  config.successDesc,
        });
      }
      return;
    }

    // source === 'api': connectCalendar opened an OAuth URL; the AppState
    // listener above detects when the user returns from the browser and checks status.
  };

  const handleConnectPress = () => {
    setSourcePickerVisible(true);
  };

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title={config.subtitle} onBack={goBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullToRefresh}
            tintColor="rgba(255,255,255,0.6)"
          />
        }
      >
        <View style={[styles.heroIcon, { backgroundColor: config.iconColor }]}>
          <Ionicons name={config.icon as any} size={36} color="#ffffff" />
        </View>

        <Text style={styles.title}>{config.title}</Text>
        <Text style={styles.description}>{config.description}</Text>

        <Text style={styles.sectionLabel}>WHAT WE'LL READ</Text>
        <View style={styles.card}>
          {config.whatWeRead.map((item, i) => (
            <React.Fragment key={i}>
              {i > 0 && <View style={styles.divider} />}
              <View style={styles.readRow}>
                <View style={styles.readIcon}>
                  <Ionicons name={item.icon as any} size={18} color="rgba(255,255,255,0.8)" />
                </View>
                <View style={styles.readBody}>
                  <Text style={styles.readTitle}>{item.title}</Text>
                  <Text style={styles.readDesc}>{item.desc}</Text>
                </View>
              </View>
            </React.Fragment>
          ))}
        </View>

        <View style={styles.privacyNote}>
          <Ionicons name="lock-closed-outline" size={14} color="rgba(255,255,255,0.45)" />
          <Text style={styles.privacyText}>{config.privacyNote}</Text>
        </View>

        {isConnected ? (
          <>
            <View style={styles.connectedBanner}>
              <Ionicons name="checkmark-circle" size={20} color="#4ade80" />
              <Text style={styles.connectedText}>Connected</Text>
            </View>

            {showSourceOfTruth && (
              <>
                <Text style={styles.sectionLabel}>SOURCE OF TRUTH</Text>
                <Text style={styles.sourceHint}>
                  Pick which device Reviel should trust. Choose one to match its app exactly,
                  or let Health Connect combine every source.
                </Text>
                <View style={styles.card}>
                  <SourceRadio
                    selected={!googleHealth.primaryOrigin}
                    icon="git-merge-outline"
                    title="All sources"
                    desc="Health Connect reconciles every connected app."
                    onPress={() => selectPrimary(null)}
                  />
                  {googleHealth.dataOrigins.map(pkg => {
                    const meta = originMeta(pkg);
                    return (
                      <React.Fragment key={pkg}>
                        <View style={styles.divider} />
                        <SourceRadio
                          selected={googleHealth.primaryOrigin === pkg}
                          icon={meta.icon}
                          title={meta.label}
                          desc={pkg === suggestedOrigin ? 'Most active on this device' : pkg}
                          badge={pkg === suggestedOrigin ? 'Suggested' : undefined}
                          onPress={() => selectPrimary(pkg)}
                        />
                      </React.Fragment>
                    );
                  })}
                  {originsLoading && (
                    <View style={styles.originsStatus}>
                      <ActivityIndicator size="small" color="rgba(255,255,255,0.5)" />
                    </View>
                  )}
                  {!originsLoading && googleHealth.dataOrigins.length === 0 && (
                    <>
                      <View style={styles.divider} />
                      <Text style={styles.originsEmpty}>
                        No wearable data found on this device yet.
                      </Text>
                    </>
                  )}
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.disconnectBtn, disconnecting && { opacity: 0.5 }]}
              onPress={() => setConfirmVisible(true)}
              disabled={disconnecting}
              activeOpacity={0.7}
            >
              {disconnecting
                ? <ActivityIndicator size="small" color="rgba(255,90,90,0.8)" />
                : <Text style={styles.disconnectText}>Disconnect</Text>
              }
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={[styles.connectBtn, (connecting || isLoading) && styles.connectBtnDisabled]}
            onPress={handleConnectPress}
            activeOpacity={0.8}
            disabled={connecting || isLoading}
          >
            {connecting || isLoading
              ? <ActivityIndicator size="small" color="rgba(0,0,0,0.6)" />
              : <Text style={styles.connectBtnText}>{config.connectLabel}</Text>
            }
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.skipBtn} onPress={goBack} activeOpacity={0.6}>
          <Text style={styles.skipText}>Maybe Later</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* ── Disconnect confirmation ───────────────────────────────────────── */}
      <AppModal
        visible={confirmVisible}
        title={`Disconnect ${config.subtitle}?`}
        message="Reviel will stop reading data from this source. You can reconnect at any time."
        onDismiss={() => setConfirmVisible(false)}
        buttons={[
          { label: 'Cancel', cancel: true },
          { label: 'Disconnect', destructive: true, onPress: confirmDisconnect },
        ]}
      />

      {/* ── Health Connect source-of-truth explainer ────────────────────────── */}
      <AppModal
        visible={sourceExplainerVisible}
        title="Choose your data source"
        message="Health Connect can receive data from more than one app on this device, like Fitbit or Samsung Health. Pick which one you want Reviel to read from below."
        onDismiss={() => setSourceExplainerVisible(false)}
        buttons={[{ label: 'Got it' }]}
      />

      {/* ── Source picker ─────────────────────────────────────────────────── */}
      <Modal
        transparent
        animationType="fade"
        visible={sourcePickerVisible}
        onRequestClose={() => setSourcePickerVisible(false)}
        onDismiss={handleSourcePickerDismissed}
      >
        <Pressable style={styles.pickerBackdrop} onPress={() => setSourcePickerVisible(false)}>
          <Pressable style={styles.pickerCard}>
            <Text style={styles.pickerTitle}>
              {service === 'health' ? 'How should we read your health data?' : 'How should we read your calendar?'}
            </Text>
            <Text style={styles.pickerSubtitle}>Choose your preferred data source</Text>

            <View style={styles.pickerOptions}>
              {sourceOptions.map(opt => (
                <TouchableOpacity
                  key={opt.source}
                  style={styles.sourceOption}
                  onPress={() => handleSourceOptionPress(opt.source)}
                  activeOpacity={0.75}
                >
                  <View style={styles.sourceIconWrap}>
                    <Ionicons name={opt.icon as any} size={22} color="rgba(255,255,255,0.85)" />
                  </View>
                  <View style={styles.sourceBody}>
                    <Text style={styles.sourceTitle}>{opt.title}</Text>
                    <Text style={styles.sourceDesc}>{opt.desc}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.3)" />
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.pickerCancel}
              onPress={() => setSourcePickerVisible(false)}
              activeOpacity={0.6}
            >
              <Text style={styles.pickerCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 48,
    alignItems: 'center',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },

  heroIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    marginTop: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 32,
  },
  description: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 1.2,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  card: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 16,
    overflow: 'hidden',
  },
  readRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    gap: 12,
  },
  readIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  readBody: { flex: 1, gap: 3 },
  readTitle: { fontSize: 14, fontWeight: '600', color: '#ffffff', flexShrink: 1 },
  readDesc:  { fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 18 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.07)', marginHorizontal: 14 },

  // ── Source of truth (data-origin picker) ──
  sourceHint: {
    width: '100%',
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 18,
    marginBottom: 10,
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  radioBody: { flex: 1, gap: 3 },
  radioTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: {
    flexShrink: 0,
    backgroundColor: 'rgba(74,222,128,0.15)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: '#4ade80', letterSpacing: 0.4 },
  originsStatus: { padding: 16, alignItems: 'center' },
  originsEmpty: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
    padding: 14,
    lineHeight: 18,
  },

  privacyNote: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 32,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
    lineHeight: 18,
  },

  connectBtn: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 50,
    paddingVertical: 17,
    alignItems: 'center',
    marginBottom: 14,
  },
  connectBtnDisabled: { opacity: 0.5 },
  connectBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#08162A',
  },
  skipBtn: { paddingVertical: 8 },
  skipText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.45)',
  },

  connectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(74,222,128,0.12)',
    borderRadius: 50,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(74,222,128,0.3)',
  },
  connectedText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4ade80',
  },

  disconnectBtn: {
    width: '100%',
    borderRadius: 50,
    paddingVertical: 17,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,90,90,0.3)',
    backgroundColor: 'rgba(255,90,90,0.08)',
  },
  disconnectText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255,90,90,0.9)',
  },

  // ── Source picker modal ──
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'flex-end',
    padding: 16,
    paddingBottom: 32,
  },
  pickerCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#111d35',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 24,
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
    marginBottom: 6,
  },
  pickerSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
    marginBottom: 24,
  },
  pickerOptions: {
    gap: 10,
    marginBottom: 20,
  },
  sourceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 16,
  },
  sourceIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sourceBody: { flex: 1, gap: 4 },
  sourceTitle: { fontSize: 15, fontWeight: '600', color: '#ffffff' },
  sourceDesc:  { fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 17 },
  pickerCancel: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  pickerCancelText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.4)',
  },
});

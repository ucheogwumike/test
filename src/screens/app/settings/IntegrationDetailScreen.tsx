import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, AppState, Modal, Pressable, RefreshControl, Platform,
} from 'react-native';
import {
  Heartbeat, CalendarBlank, Heart, Stack, Clock, Cloud, DeviceMobile, Watch, CircleIcon,
  LockKey, CheckCircle, CaretRight, RadioButton, ArrowsMerge,
  type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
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
import GlassHeader from '../../../components/GlassHeader';
import AppModal from '../../../components/AppModal';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

type IconComp = React.FC<PhosphorIconProps>;
type ServiceKey = 'health' | 'calendar';

interface ServiceConfig {
  subtitle: string;
  title: string;
  description: string;
  Icon: IconComp;
  whatWeRead: { Icon: IconComp; title: string; desc: string }[];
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
    Icon: Heartbeat,
    whatWeRead: [
      { Icon: Heartbeat, title: 'Heart Rate Variability', desc: 'HRV reflects your nervous system recovery' },
      { Icon: Heart,      title: 'Recent Heart Rate',      desc: 'Elevated resting HR can signal stress' },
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
    Icon: CalendarBlank,
    whatWeRead: [
      { Icon: Stack, title: 'Meeting Density',    desc: 'Number of events per day to detect cognitive overload' },
      { Icon: Clock, title: 'After-hours events', desc: 'Late meetings signal burnout risk' },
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
  Icon: IconComp;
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
        Icon: Heart,
        title: 'Apple Health',
        desc: 'Read directly from this device. Works offline — no Google account needed after setup.',
      },
      {
        source: 'api',
        Icon: Cloud,
        title: 'Google Health API',
        desc: 'Connect via your Google account. Reads data synced to Google Fit from wearables and apps.',
      },
    ]
  : [
      {
        source: 'health_connect',
        Icon: DeviceMobile,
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
        Icon: CalendarBlank,
        title: 'Apple Calendar',
        desc: 'Read directly from this device via EventKit. No Google account needed.',
      },
      {
        source: 'api',
        Icon: Cloud,
        title: 'Google Calendar',
        desc: 'Connect via your Google account.',
      },
      {
        source: 'outlook_calendar',
        Icon: Cloud,
        title: 'Outlook / Microsoft 365',
        desc: 'Connect via your Microsoft account (Outlook, Office 365, Teams).',
      },
    ]
  : [
      {
        source: 'api',
        Icon: Cloud,
        title: 'Google Calendar',
        desc: 'Connect via your Google account.',
      },
      {
        source: 'outlook_calendar',
        Icon: Cloud,
        title: 'Outlook / Microsoft 365',
        desc: 'Connect via your Microsoft account (Outlook, Office 365, Teams).',
      },
    ];

// ── Data-origin (source of truth) picker ───────────────────────────────────────

// Friendly labels for known Health Connect writers; unknown packages fall back
// to the raw package name.
const ORIGIN_META: Record<string, { label: string; Icon: IconComp }> = {
  'com.fitbit.FitbitMobile':               { label: 'Fitbit',              Icon: Watch },
  'com.google.android.apps.fitness':       { label: 'Google Fit',          Icon: Heartbeat },
  'com.google.android.apps.healthdata':    { label: 'Health Connect',      Icon: DeviceMobile },
  'com.sec.android.app.shealth':           { label: 'Samsung Health',      Icon: Heart },
  'com.garmin.android.apps.connectmobile': { label: 'Garmin Connect',      Icon: Watch },
  'com.google.android.gms':                { label: 'Google Play services', Icon: DeviceMobile },
};

function originMeta(pkg: string): { label: string; Icon: IconComp } {
  if (ORIGIN_META[pkg]) return ORIGIN_META[pkg];
  // Health Connect tags data it attributes directly to the phone (no
  // originating app) with a synthetic com.android.healthconnect.phone.<hash>
  // id rather than a real package name — show it as "This phone" instead of
  // the raw hash.
  if (pkg.startsWith('com.android.healthconnect.phone')) {
    return { label: 'This phone', Icon: DeviceMobile };
  }
  return { label: pkg, Icon: CircleIcon };
}

function SourceRadio({ selected, Icon, title, desc, badge, onPress }: {
  selected: boolean; Icon: IconComp; title: string; desc: string; badge?: string; onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.radioRow} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.readIcon}>
        <Icon size={18} color={colors.cloud} weight="regular" />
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
      <RadioButton
        size={20}
        color={selected ? colors.sand : colors.frostText}
        weight={selected ? 'fill' : 'regular'}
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
  const [pendingDisconnectSource, setPendingDisconnectSource] = useState<CalendarSource | null>(null);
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
    if (service === 'health') {
      await dispatch(disconnectGoogleHealth());
    } else if (pendingDisconnectSource) {
      await dispatch(disconnectCalendar({ source: pendingDisconnectSource }));
    }
    setPendingDisconnectSource(null);
    setDisconnecting(false);
  };

  const handleCalendarRowDisconnect = (source: CalendarSource) => {
    setPendingDisconnectSource(source);
    setConfirmVisible(true);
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
        // For calendar, confirm this specific source landed in `sources` —
        // `connected` alone stays true whenever any other calendar is already
        // connected, even if this OAuth attempt was cancelled.
        const nowConnected = service === 'calendar'
          ? !!(result.payload as any)?.sources?.includes(connectingSourceRef.current)
          : (result.payload as any)?.connected === true;
        connectingSourceRef.current = null;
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
      console.error('[Calendar] connect rejected:', (result as any).payload ?? (result as any).error?.message);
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
      // Check this specific source landed in `sources`, not just the overall
      // `connected` flag — with multiple calendars that flag stays true even
      // if this particular connect attempt silently failed to register.
      if ((statusResult.payload as any)?.sources?.includes(source)) {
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
      <GlassHeader title={config.subtitle} onBack={goBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullToRefresh}
            tintColor={colors.cloud}
          />
        }
      >
        <View style={styles.heroIcon}>
          <config.Icon size={36} color={colors.paper} weight="regular" />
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
                  <item.Icon size={18} color={colors.cloud} weight="regular" />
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
          <LockKey size={14} color={colors.frostText} weight="regular" />
          <Text style={styles.privacyText}>{config.privacyNote}</Text>
        </View>

        {service === 'health' ? (
          isConnected ? (
            <>
              <View style={styles.connectedBanner}>
                <CheckCircle size={20} color={colors.success} weight="fill" />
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
                      Icon={ArrowsMerge}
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
                            Icon={meta.Icon}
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
                        <ActivityIndicator size="small" color={colors.cloud} />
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
                  ? <ActivityIndicator size="small" color={colors.sand} />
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
                ? <ActivityIndicator size="small" color={colors.seaDeep} />
                : <Text style={styles.connectBtnText}>{config.connectLabel}</Text>
              }
            </TouchableOpacity>
          )
        ) : (
          <>
            {calendar.connected && (
              <View style={styles.connectedBanner}>
                <CheckCircle size={20} color={colors.success} weight="fill" />
                <Text style={styles.connectedText}>
                  {calendar.sources.length} calendar{calendar.sources.length > 1 ? 's' : ''} connected
                </Text>
              </View>
            )}

            <Text style={styles.sectionLabel}>CALENDARS</Text>
            <View style={styles.card}>
              {CALENDAR_SOURCE_OPTIONS.map((opt, i) => {
                const source = opt.source as CalendarSource;
                const rowConnected = calendar.sources.includes(source);
                const rowBusy = connecting || disconnecting || calendar.isLoading;
                const rowActive = connectingSourceRef.current === source || pendingDisconnectSource === source;
                return (
                  <React.Fragment key={source}>
                    {i > 0 && <View style={styles.divider} />}
                    <View style={styles.readRow}>
                      <View style={styles.readIcon}>
                        <opt.Icon size={18} color={colors.cloud} weight="regular" />
                      </View>
                      <View style={styles.readBody}>
                        <Text style={styles.readTitle}>{opt.title}</Text>
                        <Text style={styles.readDesc}>{opt.desc}</Text>
                      </View>
                      {rowActive && rowBusy ? (
                        <ActivityIndicator size="small" color={colors.cloud} />
                      ) : rowConnected ? (
                        <TouchableOpacity
                          onPress={() => handleCalendarRowDisconnect(source)}
                          disabled={rowBusy}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.providerDisconnectText, rowBusy && { opacity: 0.5 }]}>
                            Disconnect
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={[styles.providerConnectBtn, rowBusy && { opacity: 0.5 }]}
                          onPress={() => connectWithSource(source)}
                          disabled={rowBusy}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.providerConnectText}>Connect</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          </>
        )}

        <TouchableOpacity style={styles.skipBtn} onPress={goBack} activeOpacity={0.6}>
          <Text style={styles.skipText}>Maybe Later</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* ── Disconnect confirmation ───────────────────────────────────────── */}
      <AppModal
        visible={confirmVisible}
        title={
          service === 'calendar' && pendingDisconnectSource
            ? `Disconnect ${CALENDAR_SOURCE_OPTIONS.find(o => o.source === pendingDisconnectSource)?.title ?? 'calendar'}?`
            : `Disconnect ${config.subtitle}?`
        }
        message="Reviel will stop reading data from this source. You can reconnect at any time."
        onDismiss={() => { setConfirmVisible(false); setPendingDisconnectSource(null); }}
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
                    <opt.Icon size={22} color={colors.paper} weight="regular" />
                  </View>
                  <View style={styles.sourceBody}>
                    <Text style={styles.sourceTitle}>{opt.title}</Text>
                    <Text style={styles.sourceDesc}>{opt.desc}</Text>
                  </View>
                  <CaretRight size={16} color={colors.frostText} weight="bold" />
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
    paddingHorizontal: 16,
    paddingTop: 24,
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
    backgroundColor: colors.sea,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 28,
  },
  description: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.cloud,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },

  sectionLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    color: colors.frostText,
    letterSpacing: 1.2,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  card: {
    width: '100%',
    backgroundColor: colors.frostOption,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.frostBorder,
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
    backgroundColor: colors.frost,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  readBody: { flex: 1, gap: 3 },
  readTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper, flexShrink: 1 },
  readDesc:  { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud, lineHeight: 18 },
  divider: { height: 1, backgroundColor: colors.frostBorder, marginHorizontal: 14 },

  // ── Source of truth (data-origin picker) ──
  sourceHint: {
    width: '100%',
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.cloud,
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
    backgroundColor: 'rgba(214,179,99,0.16)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { fontFamily: Archivo.Bold, fontSize: 10, color: colors.sand, letterSpacing: 0.4 },
  originsStatus: { padding: 16, alignItems: 'center' },
  originsEmpty: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
    padding: 14,
    lineHeight: 18,
  },

  privacyNote: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.frost,
    borderRadius: 12,
    padding: 12,
    marginBottom: 32,
  },
  privacyText: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
    lineHeight: 18,
  },

  connectBtn: {
    width: '100%',
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  connectBtnDisabled: { opacity: 0.55 },
  connectBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.seaDeep,
  },
  skipBtn: { paddingVertical: 8 },
  skipText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.frostText,
  },

  connectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.notificationInfoSurface,
    borderRadius: 50,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.success,
  },
  connectedText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 16,
    color: colors.success,
  },

  disconnectBtn: {
    width: '100%',
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.sand,
    backgroundColor: 'rgba(214,179,99,0.08)',
  },

  // ── Per-provider connect/disconnect (calendar multi-select) ──
  providerConnectBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.frost,
    flexShrink: 0,
  },
  providerConnectText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 13,
    color: colors.paper,
  },
  providerDisconnectText: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.sand,
    flexShrink: 0,
  },
  disconnectText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.sand,
  },

  // ── Source picker modal ──
  pickerBackdrop: {
    flex: 1,
    backgroundColor: colors.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'flex-end',
    padding: 16,
    paddingBottom: 32,
  },
  pickerCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.seaDeep,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    padding: 24,
  },
  pickerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 18,
    color: colors.paper,
    textAlign: 'center',
    marginBottom: 6,
  },
  pickerSubtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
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
    backgroundColor: colors.glass,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    padding: 16,
  },
  sourceIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.glassStrong,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sourceBody: { flex: 1, gap: 4 },
  sourceTitle: { fontFamily: CanelaText.Medium, fontSize: 15, color: colors.paper },
  sourceDesc:  { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud, lineHeight: 17 },
  pickerCancel: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  pickerCancelText: {
    fontFamily: Archivo.Medium,
    fontSize: 15,
    color: colors.frostText,
  },
});

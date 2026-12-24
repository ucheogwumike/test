import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Image,
  Switch, ActivityIndicator, AppState, Platform, StyleSheet,
} from 'react-native';
import { DeviceMobile, LockKey, SquaresFour, Check } from 'phosphor-react-native';
import AppModal, { ModalButton } from '../../../components/AppModal';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import {
  ScreenTimePrefs,
  loadScreenTimePrefs,
  saveScreenTimePrefs,
  DEFAULT_TRACKED_APPS,
} from '../../../lib/screenTimePrefs';
import {
  DeviceActivitySelectionSheetView,
  DeviceActivitySelectionEvent,
  describeIOSSelection,
  isIOSActivityAvailable,
  isIOSAuthorized,
  pollAuthorizationStatus,
  requestIOSAuthorization,
  startIOSMonitoring,
  stopIOSMonitoring,
} from '../../../lib/deviceActivity';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { syncIntegrationMeta } from '../../../store/slices/authSlice';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

interface AppInfo {
  packageName: string;
  appName: string;
  icon?: string;
}

export default function ScreenTimeSettingsScreen({ goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const [prefs, setPrefs]           = useState<ScreenTimePrefs | null>(null);
  const [hasPermission, setHasPerm] = useState(false);
  const [apps, setApps]             = useState<AppInfo[]>([]);
  const [loadingApps, setLoading]   = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [iosSelectionMeta, setIosSelectionMeta] = useState({ applicationCount: 0, categoryCount: 0 });
  const awaitingPerm                = useRef(false);
  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const isAndroid = Platform.OS === 'android';
  const isIOS = Platform.OS === 'ios';
  // Samsung's Settings app ignores the package: deep-link data we pass and
  // always opens the full Usage access app list instead of jumping straight
  // to Reviel's toggle — warn the user so they know to look for it.
  const isSamsung = Platform.OS === 'android' && Platform.constants.Manufacturer?.toLowerCase() === 'samsung';

  // ── Load persisted prefs once ──────────────────────────────────────────────
  useEffect(() => {
    loadScreenTimePrefs().then(p => {
      setPrefs(p);
      if (isIOS) setIosSelectionMeta(describeIOSSelection(p.iosFeedSelection));
    });
  }, [isIOS]);

  // ── Permission + installed-app list (Android) / authorization (iOS) ────────
  const syncPermissionAndApps = useCallback(async () => {
    if (isIOS) {
      setHasPerm(isIOSAuthorized());
      return;
    }
    if (!isAndroid) return;
    try {
      const ScreenTime = (await import('expo-screen-time')).default;
      const granted = ScreenTime.hasPermission();
      setHasPerm(granted);
      if (granted && apps.length === 0) {
        setLoading(true);
        const installed = await ScreenTime.getInstalledApps({ includeIcons: true });
        installed.sort((a, b) => a.appName.localeCompare(b.appName));
        setApps(installed);
      }
    } catch {
      setHasPerm(false);
    } finally {
      setLoading(false);
    }
  }, [isAndroid, isIOS, apps.length]);

  useEffect(() => { syncPermissionAndApps(); }, [syncPermissionAndApps]);

  // Re-check permission when returning from the system settings screen.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && awaitingPerm.current) {
        awaitingPerm.current = false;
        syncPermissionAndApps();
      }
    });
    return () => sub.remove();
  }, [syncPermissionAndApps]);

  // ── Mutations (persist immediately) ────────────────────────────────────────
  const update = useCallback((next: ScreenTimePrefs) => {
    setPrefs(next);
    saveScreenTimePrefs(next);
  }, []);

  const toggleEnabled = (value: boolean) => {
    if (!prefs) return;
    update({ ...prefs, enabled: value });
    dispatch(syncIntegrationMeta({ screen_time: { connected: value } }));
    if (value && !hasPermission) requestPermission();
    if (!value && isIOS) stopIOSMonitoring();
  };

  const openUsageAccessSettings = async () => {
    try {
      const ScreenTime = (await import('expo-screen-time')).default;
      awaitingPerm.current = true;
      ScreenTime.requestPermission();
    } catch {
      awaitingPerm.current = false;
    }
  };

  const requestIOSPermission = async () => {
    if (!isIOSActivityAvailable()) return;
    try {
      await requestIOSAuthorization();
      await pollAuthorizationStatus();
      setHasPerm(isIOSAuthorized());
    } catch {}
  };

  const requestPermission = () => {
    if (isIOS) {
      requestIOSPermission();
      return;
    }
    if (!isSamsung) {
      openUsageAccessSettings();
      return;
    }
    // Give Samsung users a heads-up before dropping them into the full app
    // list instead of Reviel's toggle directly.
    setModal({
      visible: true,
      title: 'One more step on Samsung',
      message: 'Samsung opens the full app list here instead of jumping straight to Reviel — find "Reviel" in the list and turn on Usage access.',
      buttons: [
        { label: 'Cancel', cancel: true },
        { label: 'Open Settings', onPress: openUsageAccessSettings },
      ],
    });
  };

  // ── iOS app picker ──────────────────────────────────────────────────────────
  // Apple's native sheet fires onSelectionChange live, once per tap (not just
  // once at the end) — only onDismissRequest means the user is actually done,
  // so closing the picker has to happen there, not here.
  const onIOSSelectionChange = (e: { nativeEvent: DeviceActivitySelectionEvent }) => {
    const selection = e.nativeEvent.familyActivitySelection;
    if (!prefs || !selection) return;
    startIOSMonitoring(selection);
    update({ ...prefs, iosFeedSelection: selection });
    setIosSelectionMeta({
      applicationCount: e.nativeEvent.applicationCount,
      categoryCount: e.nativeEvent.categoryCount,
    });
  };

  const toggleApp = (pkg: string) => {
    if (!prefs) return;
    const tracked = new Set(prefs.trackedApps);
    tracked.has(pkg) ? tracked.delete(pkg) : tracked.add(pkg);
    update({ ...prefs, trackedApps: [...tracked] });
  };

  const resetDefaults = () => {
    if (!prefs) return;
    update({ ...prefs, trackedApps: [...DEFAULT_TRACKED_APPS] });
  };

  // Pre-selected (tracked) apps float to the top so the user's doomscrolling
  // list is visible without scrolling past every other installed app.
  const trackedApps = prefs?.trackedApps;
  const sortedApps = useMemo(() => {
    const tracked = new Set(trackedApps ?? []);
    return [...apps].sort((a, b) => {
      const aOn = tracked.has(a.packageName);
      const bOn = tracked.has(b.packageName);
      if (aOn !== bOn) return aOn ? -1 : 1;
      return a.appName.localeCompare(b.appName);
    });
  }, [apps, trackedApps]);

  // ── Render ─────────────────────────────────────────────────────────────────
  if (!prefs) {
    return (
      <View style={{ flex: 1 }}>
        <GlassHeader title="Screen Time" onBack={goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.cloud} />
      </View>
    );
  }

  const trackedCount = prefs.trackedApps.length;

  return (
    <View style={{ flex: 1 }}>
      <GlassHeader title="Screen Time" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.subheading}>
          Reviel can watch for late-night use and doomscrolling to help you notice
          patterns. This stays on your device unless you choose to share it.
        </Text>

        {!isAndroid && !isIOS ? (
          <View style={styles.notice}>
            <DeviceMobile size={18} color={colors.frostText} weight="regular" />
            <Text style={styles.noticeText}>
              Screen time tracking isn't available on this device.
            </Text>
          </View>
        ) : (
          <>
            {/* Master opt-in */}
            <View style={styles.masterRow}>
              <View style={styles.masterBody}>
                <Text style={styles.masterTitle}>Track screen time</Text>
                <Text style={styles.masterSub}>Screen-on time, late-night use & doomscrolling</Text>
              </View>
              <Switch
                value={prefs.enabled}
                onValueChange={toggleEnabled}
                trackColor={{ false: 'rgba(255,255,255,0.15)', true: colors.sand }}
                thumbColor={colors.paper}
              />
            </View>

            {isIOS && prefs.enabled && (
              <View style={styles.notice}>
                <DeviceMobile size={18} color={colors.frostText} weight="regular" />
                <Text style={styles.noticeText}>
                  On iPhone, Apple only tells Reviel when your time in these apps crosses a
                  handful of fixed points (5, 10, 15 minutes, and so on) — never the exact
                  minute, and never which app. Numbers below are close estimates, not totals,
                  and your "usual" builds up over the next few days as you use your phone.
                </Text>
              </View>
            )}

            {prefs.enabled && !hasPermission && (
              <TouchableOpacity style={styles.permCard} onPress={requestPermission} activeOpacity={0.85}>
                <LockKey size={18} color={colors.paper} weight="regular" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.permTitle}>Permission needed</Text>
                  <Text style={styles.permSub}>
                    {isIOS
                      ? 'Allow Screen Time access so Reviel can watch for late-night use and doomscrolling.'
                      : 'Grant usage access so Reviel can read app activity.'}
                  </Text>
                </View>
                <Text style={styles.permAction}>{isIOS ? 'Allow' : 'Grant'}</Text>
              </TouchableOpacity>
            )}

            {isIOS && prefs.enabled && hasPermission && (
              <>
                <View style={styles.sectionHead}>
                  <View>
                    <Text style={styles.sectionTitle}>Doomscrolling apps</Text>
                    <Text style={styles.sectionSub}>
                      {prefs.iosFeedSelection
                        ? `${iosSelectionMeta.applicationCount + iosSelectionMeta.categoryCount} selected · time in these feeds counts toward doomscrolling`
                        : 'Choose the apps that count toward doomscrolling'}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity style={styles.permCard} onPress={() => setShowPicker(true)} activeOpacity={0.85}>
                  <SquaresFour size={18} color={colors.paper} weight="regular" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.permTitle}>{prefs.iosFeedSelection ? 'Change apps' : 'Choose apps'}</Text>
                    <Text style={styles.permSub}>Opens Apple's own app &amp; category picker</Text>
                  </View>
                  <Text style={styles.permAction}>{prefs.iosFeedSelection ? 'Edit' : 'Choose'}</Text>
                </TouchableOpacity>

                {showPicker && (
                  <DeviceActivitySelectionSheetView
                    style={{ position: 'absolute', width: 0, height: 0 }}
                    familyActivitySelection={prefs.iosFeedSelection}
                    headerText="Doomscrolling apps"
                    footerText="Time in these apps and categories counts toward late-night use and doomscrolling."
                    onSelectionChange={onIOSSelectionChange}
                    onDismissRequest={() => setShowPicker(false)}
                  />
                )}
              </>
            )}

            {isAndroid && prefs.enabled && hasPermission && (
              <>
                <View style={styles.sectionHead}>
                  <View>
                    <Text style={styles.sectionTitle}>Doomscrolling apps</Text>
                    <Text style={styles.sectionSub}>
                      {trackedCount} selected · time in these feeds counts toward doomscrolling
                    </Text>
                  </View>
                  <TouchableOpacity onPress={resetDefaults} activeOpacity={0.7}>
                    <Text style={styles.resetText}>Reset</Text>
                  </TouchableOpacity>
                </View>

                {loadingApps ? (
                  <ActivityIndicator style={{ marginTop: 24 }} color={colors.cloud} />
                ) : (
                  <View style={styles.appList}>
                    {sortedApps.map((app, i) => {
                      const on = prefs.trackedApps.includes(app.packageName);
                      return (
                        <TouchableOpacity
                          key={app.packageName}
                          style={styles.appRow}
                          onPress={() => toggleApp(app.packageName)}
                          activeOpacity={0.7}
                        >
                          {app.icon
                            ? <Image source={{ uri: app.icon }} style={styles.appIcon} />
                            : <View style={[styles.appIcon, styles.appIconFallback]}>
                                <SquaresFour size={18} color={colors.frostText} weight="regular" />
                              </View>}
                          <Text style={styles.appName} numberOfLines={1}>{app.appName}</Text>
                          <View style={[styles.check, on && styles.checkOn]}>
                            {on && <Check size={15} color={colors.paper} weight="bold" />}
                          </View>
                          {i < sortedApps.length - 1 && <View style={styles.divider} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 40 },

  subheading: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
    lineHeight: 21,
    marginBottom: 22,
  },

  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.frost,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    padding: 16,
  },
  noticeText: { flex: 1, fontFamily: Archivo.Regular, fontSize: 13, color: colors.cloud, lineHeight: 19 },

  masterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.frostOption,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    padding: 16,
    gap: 12,
  },
  masterBody: { flex: 1, gap: 3 },
  masterTitle: { fontFamily: CanelaText.Medium, fontSize: 16, color: colors.paper },
  masterSub: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud },

  permCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.frostOption,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.sand,
    padding: 14,
    marginTop: 12,
  },
  permTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },
  permSub: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud, marginTop: 2 },
  permAction: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sand },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 12,
  },
  sectionTitle: { fontFamily: CanelaText.Medium, fontSize: 15, color: colors.paper },
  sectionSub: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, marginTop: 3, maxWidth: 240 },
  resetText: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.sand },

  appList: {
    backgroundColor: colors.frostOption,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    overflow: 'hidden',
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 14,
  },
  appIcon: { width: 36, height: 36, borderRadius: 9 },
  appIconFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frost,
  },
  appName: { flex: 1, fontFamily: Archivo.Medium, fontSize: 15, color: colors.paper },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: colors.sand,
    borderColor: colors.sand,
  },
  divider: {
    position: 'absolute',
    bottom: 0,
    left: 64,
    right: 0,
    height: 1,
    backgroundColor: colors.frostBorder,
  },
});

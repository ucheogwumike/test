import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Image,
  Switch, ActivityIndicator, AppState, Platform, StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';
import {
  ScreenTimePrefs,
  loadScreenTimePrefs,
  saveScreenTimePrefs,
  DEFAULT_TRACKED_APPS,
} from '../../../lib/screenTimePrefs';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { syncIntegrationMeta } from '../../../store/slices/authSlice';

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
  const awaitingPerm                = useRef(false);
  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const isAndroid = Platform.OS === 'android';
  // Samsung's Settings app ignores the package: deep-link data we pass and
  // always opens the full Usage access app list instead of jumping straight
  // to Reviel's toggle — warn the user so they know to look for it.
  const isSamsung = Platform.OS === 'android' && Platform.constants.Manufacturer?.toLowerCase() === 'samsung';

  // ── Load persisted prefs once ──────────────────────────────────────────────
  useEffect(() => { loadScreenTimePrefs().then(setPrefs); }, []);

  // ── Permission + installed-app list ────────────────────────────────────────
  const syncPermissionAndApps = useCallback(async () => {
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
  }, [isAndroid, apps.length]);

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

  const requestPermission = () => {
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
        <SettingsHeader title="Screen Time" onBack={goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color="rgba(255,255,255,0.6)" />
      </View>
    );
  }

  const trackedCount = prefs.trackedApps.length;

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Screen Time" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.subheading}>
          Reviel can watch for late-night use and doomscrolling to help you notice
          patterns. This stays on your device unless you choose to share it.
        </Text>

        {!isAndroid ? (
          <View style={styles.notice}>
            <Ionicons name="phone-portrait-outline" size={18} color="rgba(255,255,255,0.5)" />
            <Text style={styles.noticeText}>
              Screen time tracking is only available on Android right now.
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
                trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(160,100,255,0.7)' }}
                thumbColor="#ffffff"
              />
            </View>

            {prefs.enabled && !hasPermission && (
              <TouchableOpacity style={styles.permCard} onPress={requestPermission} activeOpacity={0.85}>
                <Ionicons name="lock-closed-outline" size={18} color="#fff" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.permTitle}>Permission needed</Text>
                  <Text style={styles.permSub}>
                    Grant usage access so Reviel can read app activity.
                  </Text>
                </View>
                <Text style={styles.permAction}>Grant</Text>
              </TouchableOpacity>
            )}

            {prefs.enabled && hasPermission && (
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
                  <ActivityIndicator style={{ marginTop: 24 }} color="rgba(255,255,255,0.6)" />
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
                                <Ionicons name="apps-outline" size={18} color="rgba(255,255,255,0.5)" />
                              </View>}
                          <Text style={styles.appName} numberOfLines={1}>{app.appName}</Text>
                          <View style={[styles.check, on && styles.checkOn]}>
                            {on && <Ionicons name="checkmark" size={15} color="#fff" />}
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
  content: { paddingHorizontal: 20, paddingBottom: 40 },

  subheading: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 21,
    marginBottom: 22,
  },

  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 16,
  },
  noticeText: { flex: 1, fontSize: 13, color: 'rgba(255,255,255,0.6)', lineHeight: 19 },

  masterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 16,
    gap: 12,
  },
  masterBody: { flex: 1, gap: 3 },
  masterTitle: { fontSize: 16, fontWeight: '600', color: '#fff' },
  masterSub: { fontSize: 12, color: 'rgba(255,255,255,0.5)' },

  permCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(160,100,255,0.15)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(160,100,255,0.35)',
    padding: 14,
    marginTop: 12,
  },
  permTitle: { fontSize: 14, fontWeight: '600', color: '#fff' },
  permSub: { fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 2 },
  permAction: { fontSize: 14, fontWeight: '700', color: '#fff' },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: '#fff' },
  sectionSub: { fontSize: 12, color: 'rgba(255,255,255,0.45)', marginTop: 3, maxWidth: 240 },
  resetText: { fontSize: 13, fontWeight: '600', color: 'rgba(160,100,255,0.9)' },

  appList: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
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
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  appName: { flex: 1, fontSize: 15, color: '#fff', fontWeight: '500' },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: 'rgba(160,100,255,0.8)',
    borderColor: 'rgba(160,100,255,0.8)',
  },
  divider: {
    position: 'absolute',
    bottom: 0,
    left: 64,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
});

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Switch, StyleSheet, Image, AppState, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logout, deleteAccount, finalizeAccountDeletion, syncNotificationPrefsMeta } from '../../../store/slices/authSlice';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchSpotifyStatus,
} from '../../../store/slices/integrationsSlice';
import { getPushPermissionStatus, registerForPushNotifications } from '../../../services/notifications';
import { notificationsApi } from '../../../api/account';
import AppModal, { ModalButton } from '../../../components/AppModal';
import type { SettingsNavProps } from './types';

interface Props extends SettingsNavProps {
  onClose: () => void;
}

function SectionLabel({ label }: { label: string }) {
  return <Text style={styles.sectionLabel}>{label}</Text>;
}

function NavRow({
  icon, title, subtitle, onPress,
}: { icon: string; title: string; subtitle?: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon as any} size={19} color="rgba(255,255,255,0.88)" />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={17} color="rgba(255,255,255,0.28)" />
    </TouchableOpacity>
  );
}

function ToggleRow({
  title, subtitle, value, onChange,
}: { title: string; subtitle: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(120,180,255,0.7)' }}
        thumbColor="#ffffff"
      />
    </View>
  );
}

export default function SettingsScreen({ navigate, goBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const authProvider = useAppSelector(s => s.auth.authProvider);
  const { googleHealth, calendar, spotify } = useAppSelector(s => s.integrations);

  // Refresh integration statuses on mount so the "Connected Services" subtitle is
  // accurate right after login (otherwise these flags stay at their initial false).
  useEffect(() => {
    dispatch(fetchGoogleHealthStatus());
    dispatch(fetchCalendarStatus());
    dispatch(fetchSpotifyStatus());
  }, [dispatch]);

  // Reflects the phone's actual OS notification permission — not a fake local
  // flag. Apps can only ever request/read this, never revoke it in-app, so
  // both directions of the toggle route through the system Settings screen
  // when the OS itself needs to change (see handlePushToggle below).
  const [pushEnabled, setPushEnabled] = useState(false);
  const awaitingSettings = useRef(false);

  const syncPushStatus = useCallback(async () => {
    const status = await getPushPermissionStatus();
    const granted = status === 'granted';
    setPushEnabled(granted);
    return granted;
  }, []);

  useEffect(() => { syncPushStatus(); }, [syncPushStatus]);

  // Push is the gate for every other category — when the OS grants or revokes
  // it, mirror that across the rest rather than leaving them in a state the
  // user never actually chose (all-on the first time permission is granted,
  // all-off once it's revoked in OS Settings).
  const applyPermissionToPrefs = (granted: boolean) => {
    dispatch(syncNotificationPrefsMeta({
      weekly_report: granted,
      breathing_reminders: granted,
      screen_time_alerts: granted,
    }));
  };

  // Re-check after the user returns from the system Settings screen — this is
  // the only place an OFF transition can be observed, since apps can't revoke
  // OS notification permission programmatically (see handlePushToggle below).
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'active' && awaitingSettings.current) {
        awaitingSettings.current = false;
        const granted = await syncPushStatus();
        applyPermissionToPrefs(granted);
      }
    });
    return () => sub.remove();
  }, [syncPushStatus]);

  const openOSSettings = () => {
    awaitingSettings.current = true;
    Linking.openSettings();
  };

  const handlePushToggle = async (value: boolean) => {
    if (value) {
      const token = await registerForPushNotifications(); // prompts if not yet decided
      if (token) {
        setPushEnabled(true);
        applyPermissionToPrefs(true);
        notificationsApi.registerPushToken(token).catch(() => {});
        return;
      }
      // Denied (or previously denied, so the OS won't prompt again) — only
      // the system Settings screen can grant it now.
      setModal({
        visible: true,
        title: 'Notifications Off',
        message: "Reviel needs permission from your phone to send notifications. You can turn it on in Settings.",
        buttons: [
          { label: 'Not Now', cancel: true },
          { label: 'Open Settings', onPress: openOSSettings },
        ],
      });
      return;
    }
    // Turning off: apps can't revoke OS notification permission programmatically.
    setModal({
      visible: true,
      title: 'Turn Off Notifications',
      message: "This has to be turned off from your phone's Settings app, not here.",
      buttons: [
        { label: 'Cancel', cancel: true },
        { label: 'Open Settings', onPress: openOSSettings },
      ],
    });
  };

  const notificationPrefs = user?.meta_data?.notification_prefs;
  const weeklyReport = notificationPrefs?.weekly_report ?? false;
  const breathingReminders = notificationPrefs?.breathing_reminders ?? false;
  const screenTimeAlerts = notificationPrefs?.screen_time_alerts ?? false;
  const setWeeklyReport = (value: boolean) => dispatch(syncNotificationPrefsMeta({ weekly_report: value }));
  const setBreathingReminders = (value: boolean) => dispatch(syncNotificationPrefsMeta({ breathing_reminders: value }));
  const setScreenTimeAlerts = (value: boolean) => dispatch(syncNotificationPrefsMeta({ screen_time_alerts: value }));

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const initials = [user?.first_name?.[0], user?.last_name?.[0]]
    .filter(Boolean).join('').toUpperCase() || '?';
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'User';

  const connectedLabels: string[] = [];
  if (googleHealth.connected) connectedLabels.push('Google Health');
  if (calendar.connected)     connectedLabels.push('Calendar');
  if (spotify.connected)      connectedLabels.push('Spotify');

  const handleSignOut = () => {
    setModal({
      visible: true,
      title: 'Sign Out',
      message: 'Are you sure you want to sign out?',
      buttons: [
        { label: 'Cancel', cancel: true },
        { label: 'Sign Out', destructive: true, onPress: () => dispatch(logout()) },
      ],
    });
  };

  const handleDeleteAccount = () => {
    // Password-backed accounts must re-confirm with their password — collect
    // it on a dedicated screen rather than in this alert. Google-only accounts
    // have no password to re-enter, so a plain confirm dialog is enough.
    if (authProvider !== 'google') {
      navigate('delete-account-confirm');
      return;
    }
    setModal({
      visible: true,
      title: 'Delete Account',
      message: 'Are you sure you want to delete your account? This will permanently erase all your data and cannot be reversed.',
      buttons: [
        { label: 'Cancel', cancel: true },
        {
          label: 'Delete',
          destructive: true,
          onPress: async () => {
            try {
              const message = await dispatch(deleteAccount({ confirm: true })).unwrap();
              // Auth state stays intact until the user dismisses this — clearing
              // it immediately would flip RootNavigator back to Welcome and
              // unmount this screen before the confirmation could be shown.
              // Dismissing scrubs the device and then clears the session.
              setModal({
                visible: true,
                title: 'Account Deleted',
                message,
                buttons: [{ label: 'OK', onPress: () => dispatch(finalizeAccountDeletion()) }],
              });
            } catch (message) {
              setModal({
                visible: true,
                title: "Couldn't Delete Account",
                message: typeof message === 'string' ? message : 'Something went wrong. Please try again.',
                buttons: [{ label: 'OK' }],
              });
            }
          },
        },
      ],
    });
  };

  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Back + logo area */}
        <View style={styles.handleRow}>
          <TouchableOpacity style={styles.backBtn} onPress={goBack} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </TouchableOpacity>
          <Image
            source={require('../../../../assets/Reviel.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <View style={styles.backBtnSpacer} />
        </View>

        {/* Profile */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{fullName}</Text>
            <Text style={styles.profileEmail}>{user?.email}</Text>
          </View>
          <TouchableOpacity style={styles.editBtn} onPress={() => navigate('edit-profile')} activeOpacity={0.7}>
            <Ionicons name="pencil-outline" size={18} color="rgba(255,255,255,0.7)" />
          </TouchableOpacity>
        </View>

        {/* Integrations */}
        <SectionLabel label="INTEGRATIONS" />
        <View style={styles.card}>
          <NavRow
            icon="link-outline"
            title="Connected Services"
            subtitle={connectedLabels.length > 0 ? connectedLabels.join(' • ') : 'No services connected'}
            onPress={() => navigate('connected-services')}
          />
        </View>

        {/* Subscription */}
        <SectionLabel label="SUBSCRIPTION MANAGEMENT" />
        <View style={styles.card}>
          <NavRow
            icon="card-outline"
            title="Subscription Details"
            subtitle="Manage your subscription"
            onPress={() => navigate('subscription')}
          />
        </View>

        {/* Notifications */}
        <SectionLabel label="NOTIFICATIONS" />
        <View style={styles.card}>
          <ToggleRow title="Push notifications"   subtitle="Enable all notifications"   value={pushEnabled}        onChange={handlePushToggle} />
          <View style={styles.divider} />
          <ToggleRow title="Weekly Report"         subtitle="Delivered every Monday"     value={weeklyReport}       onChange={setWeeklyReport} />
          <View style={styles.divider} />
          <ToggleRow title="Breathing Reminders"   subtitle="Gentle daily nudges"        value={breathingReminders} onChange={setBreathingReminders} />
          <View style={styles.divider} />
          <ToggleRow title="Screen time alerts"    subtitle="Late-night usage nudges"    value={screenTimeAlerts}   onChange={setScreenTimeAlerts} />
          <View style={styles.divider} />
          <NavRow
            icon="alarm-outline"
            title="Check-In"
            subtitle="Times Reviel checks in with you"
            onPress={() => navigate('check-in')}
          />
          <View style={styles.divider} />
          <NavRow
            icon="moon-outline"
            title="Focus"
            subtitle="Silence other apps while you're here"
            onPress={() => navigate('focus-mode')}
          />
        </View>

        {/* Account */}
        <SectionLabel label="ACCOUNT" />
        <View style={styles.card}>
          <NavRow icon="lock-closed-outline"    title="Change Password" onPress={() => navigate('change-password')} />
          <View style={styles.divider} />
          <NavRow icon="document-text-outline"  title="Data & Privacy"  onPress={() => navigate('data-privacy')} />
          <View style={styles.divider} />
          <NavRow icon="help-circle-outline"    title="Help & Support"  onPress={() => navigate('help-support')} />
        </View>

        {/* Sign Out */}
        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={18} color="#ff6464" />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

        {/* Delete Account */}
        <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteAccount} activeOpacity={0.6}>
          <Text style={styles.deleteText}>Delete Account</Text>
        </TouchableOpacity>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 48,
  },

  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnSpacer: {
    width: 38,
  },
  logo: {
    width: 80,
    height: 36,
  },

  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 16,
    marginBottom: 24,
    gap: 14,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
  profileInfo: {
    flex: 1,
    gap: 3,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  profileEmail: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
  },
  editBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 1.2,
    marginBottom: 8,
    marginLeft: 4,
    marginTop: 4,
  },

  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 20,
    overflow: 'hidden',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#ffffff',
  },
  rowSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
  },

  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    marginLeft: 64,
  },

  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,80,80,0.25)',
    paddingVertical: 16,
    marginTop: 8,
    marginBottom: 16,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ff6464',
  },

  deleteBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  deleteText: {
    fontSize: 13,
    color: 'rgba(255,100,100,0.45)',
  },
});

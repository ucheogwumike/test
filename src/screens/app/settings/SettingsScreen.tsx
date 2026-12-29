import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Image, AppState, Linking,
} from 'react-native';
import { ArrowLeft, PencilSimple, Heartbeat, CreditCard, Clock, Moon, LockKey, ShieldCheck, EnvelopeSimple, SignOut, Trash, Waveform } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logout, deleteAccount, finalizeAccountDeletion, syncNotificationPrefsMeta } from '../../../store/slices/authSlice';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchSpotifyStatus,
} from '../../../store/slices/integrationsSlice';
import { fetchVoiceSettings } from '../../../store/slices/voiceSlice';
import { getPushPermissionStatus, registerForPushNotifications } from '../../../services/notifications';
import { notificationsApi } from '../../../api/account';
import AppModal, { ModalButton } from '../../../components/AppModal';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { SectionLabel, GlassCard, SettingsRow, ToggleRow, RowDivider, styles as ui } from './SettingsUI';

interface Props extends SettingsNavProps {
  onClose: () => void;
}

export default function SettingsScreen({ navigate, goBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const authProvider = useAppSelector(s => s.auth.authProvider);
  const { googleHealth, calendar, spotify } = useAppSelector(s => s.integrations);
  const voice = useAppSelector(s => s.voice);
  const voiceName = voice.voices.find(v => v.id === voice.choice.voice_id)?.name;

  // Refresh integration statuses on mount so the "Connected Services" subtitle is
  // accurate right after login (otherwise these flags stay at their initial false).
  useEffect(() => {
    dispatch(fetchGoogleHealthStatus());
    dispatch(fetchCalendarStatus());
    dispatch(fetchSpotifyStatus());
    dispatch(fetchVoiceSettings());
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
      const token = await registerForPushNotifications('settings'); // prompts if not yet decided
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
    visible: boolean; title: string; message: string; buttons: ModalButton[]; onDismiss?: () => void;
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
              // The account is already gone server-side at this point, so any
              // way of dismissing (OK, backdrop tap, Android back) must finalize —
              // not just an OK press, or the session is left stranded.
              setModal({
                visible: true,
                title: 'Account Deleted',
                message,
                buttons: [{ label: 'OK' }],
                onDismiss: () => dispatch(finalizeAccountDeletion()),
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
            <ArrowLeft size={18} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Image
            source={require('../../../../assets/Reviel.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <View style={styles.backBtnSpacer} />
        </View>

        {/* Profile */}
        <TouchableOpacity style={ui.profileCard} onPress={() => navigate('edit-profile')} activeOpacity={0.85}>
          <View style={ui.avatar}>
            <Text style={ui.avatarText}>{initials}</Text>
          </View>
          <View style={ui.profileCopy}>
            <Text style={ui.profileName}>{fullName}</Text>
            <Text style={ui.profileEmail}>{user?.email}</Text>
          </View>
          <PencilSimple size={17} color={colors.cloud} weight="regular" />
        </TouchableOpacity>

        {/* Integrations */}
        <SectionLabel>INTEGRATIONS</SectionLabel>
        <GlassCard>
          <SettingsRow
            label="Connected Services"
            detail={connectedLabels.length > 0 ? connectedLabels.join(' • ') : 'No services connected'}
            Icon={Heartbeat}
            onPress={() => navigate('connected-services')}
          />
        </GlassCard>

        {/* Voice: only once the server has spoken replies on */}
        {voice.enabled && (
          <>
            <SectionLabel>CONVERSATION</SectionLabel>
            <GlassCard>
              <SettingsRow
                label="Reviel's Voice"
                detail={voice.choice.spoken_replies ? voiceName : 'Spoken replies are off'}
                Icon={Waveform}
                onPress={() => navigate('choose-voice')}
              />
            </GlassCard>
          </>
        )}

        {/* Subscription */}
        <SectionLabel>SUBSCRIPTION MANAGEMENT</SectionLabel>
        <GlassCard>
          <SettingsRow
            label="Subscription Details"
            detail="Manage your subscription"
            Icon={CreditCard}
            onPress={() => navigate('subscription')}
          />
        </GlassCard>

        {/* Notifications */}
        <SectionLabel>NOTIFICATIONS</SectionLabel>
        <GlassCard>
          <ToggleRow label="Push notifications"   detail="Enable all notifications"   value={pushEnabled}        onValueChange={handlePushToggle} />
          <RowDivider />
          <ToggleRow label="Weekly Report"         detail="Delivered every Monday"     value={weeklyReport}       onValueChange={setWeeklyReport} />
          <RowDivider />
          <ToggleRow label="Breathing Reminders"   detail="Gentle daily nudges"        value={breathingReminders} onValueChange={setBreathingReminders} />
          <RowDivider />
          <ToggleRow label="Screen time alerts"    detail="Late-night usage nudges"    value={screenTimeAlerts}   onValueChange={setScreenTimeAlerts} />
          <RowDivider />
          <SettingsRow
            label="Check-In"
            detail="Times Reviel checks in with you"
            Icon={Clock}
            onPress={() => navigate('check-in')}
          />
          <RowDivider />
          <SettingsRow
            label="Focus"
            detail="Silence other apps while you're here"
            Icon={Moon}
            onPress={() => navigate('focus-mode')}
          />
        </GlassCard>

        {/* Account */}
        <SectionLabel>ACCOUNT</SectionLabel>
        <GlassCard>
          <SettingsRow label="Change Password" Icon={LockKey}        onPress={() => navigate('change-password')} />
          <RowDivider />
          <SettingsRow label="Data & Privacy"  Icon={ShieldCheck}    onPress={() => navigate('data-privacy')} />
          <RowDivider />
          <SettingsRow label="Help & Support"  Icon={EnvelopeSimple} onPress={() => navigate('help-support')} />
          <RowDivider />
          <SettingsRow label="Sign Out" Icon={SignOut} destructive onPress={handleSignOut} />
          <RowDivider />
          <SettingsRow label="Delete Account" Icon={Trash} destructive onPress={handleDeleteAccount} />
        </GlassCard>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={() => { closeModal(); modal.onDismiss?.(); }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 16,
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
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.glassSea,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnSpacer: {
    width: 32,
  },
  logo: {
    width: 80,
    height: 36,
  },
});

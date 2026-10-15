import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Modal, Pressable,
  ScrollView, ActivityIndicator, AppState, Platform,
} from 'react-native';
import { CalendarBlank, Check, Plus, X } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  connectCalendar,
  disconnectCalendar,
  disconnectCalendarAccount,
  fetchCalendarAccounts,
  fetchCalendarStatus,
} from '../../../store/slices/integrationsSlice';
import type { MultiAccountCalendarSource } from '../../../lib/calendarSources';
import AppModal from '../../../components/AppModal';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import type { SettingsScreenName } from './types';

const PROVIDER_LABEL: Record<MultiAccountCalendarSource, string> = {
  api: 'Google Calendar',
  outlook_calendar: 'Outlook',
};

interface Props {
  visible: boolean;
  onClose: () => void;
  navigate: (screen: SettingsScreenName, params?: Record<string, any>) => void;
}

/**
 * The full accounts manager — lets a user connect several Google and/or
 * Outlook accounts at once (Apple Calendar stays single, on-device EventKit
 * has no account concept). Owns its own OAuth-return detection so it can be
 * opened straight from IntegrationDetailScreen's "Manage or add accounts"
 * button without threading connect state back up to the parent screen.
 */
export default function CalendarAccountsModal({ visible, onClose, navigate }: Props) {
  const dispatch = useAppDispatch();
  const calendar = useAppSelector(s => s.integrations.calendar);
  const showApple = Platform.OS === 'ios';

  const [connectingSource, setConnectingSource] = useState<MultiAccountCalendarSource | null>(null);
  const [appleBusy, setAppleBusy] = useState(false);
  const [pendingDisconnect, setPendingDisconnect] = useState<
    { kind: 'apple' } | { source: MultiAccountCalendarSource; accountId: string; label: string } | null
  >(null);

  const wasConnecting = useRef(false);
  const baselineCount = useRef(0);

  useEffect(() => {
    if (visible) {
      dispatch(fetchCalendarAccounts());
      dispatch(fetchCalendarStatus());
    }
  }, [visible, dispatch]);

  // OAuth returns to the app via AppState, same pattern as
  // IntegrationDetailScreen's own listener — scoped here to whichever source
  // this modal just sent to the browser.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || !wasConnecting.current || !connectingSource) return;
      wasConnecting.current = false;
      const source = connectingSource;
      setConnectingSource(null);
      const result = await dispatch(fetchCalendarAccounts());
      const accounts = (result.payload as any)?.[source] ?? [];
      if (accounts.length > baselineCount.current) {
        navigate('integration-success', {
          title: 'Calendar Connected',
          desc: "Amazing! We'll now track meeting load and after-hours pressure.",
          source,
          showConnectAnother: true,
        });
      }
    });
    return () => sub.remove();
  }, [connectingSource, dispatch, navigate]);

  const handleConnect = (source: MultiAccountCalendarSource) => {
    baselineCount.current = calendar.accounts[source].length;
    setConnectingSource(source);
    wasConnecting.current = true;
    dispatch(connectCalendar({ source })).then((result) => {
      if ((result as any).meta?.requestStatus === 'rejected') {
        wasConnecting.current = false;
        setConnectingSource(null);
      }
    });
  };

  const handleAppleToggle = async () => {
    setAppleBusy(true);
    if (calendar.sources.includes('apple_calendar')) {
      await dispatch(disconnectCalendar({ source: 'apple_calendar' }));
    } else {
      await dispatch(connectCalendar({ source: 'apple_calendar' }));
    }
    setAppleBusy(false);
  };

  const confirmDisconnect = async () => {
    if (!pendingDisconnect) return;
    if ('kind' in pendingDisconnect) {
      await dispatch(disconnectCalendar({ source: 'apple_calendar' }));
    } else {
      await dispatch(disconnectCalendarAccount({
        source: pendingDisconnect.source,
        accountId: pendingDisconnect.accountId,
      }));
    }
    setPendingDisconnect(null);
  };

  const renderProviderSection = (source: MultiAccountCalendarSource) => {
    const accounts = calendar.accounts[source];
    const busy = connectingSource === source;
    return (
      <View style={styles.section} key={source}>
        <Text style={styles.sectionTitle}>{PROVIDER_LABEL[source]}</Text>
        {accounts.length === 0 ? (
          <Text style={styles.emptyHint}>No accounts added yet.</Text>
        ) : (
          accounts.map(acc => (
            <View style={styles.accountRow} key={acc.account_id}>
              <View style={styles.accountIcon}>
                <Check size={14} color={colors.success} weight="bold" />
              </View>
              <Text style={styles.accountEmail} numberOfLines={1}>{acc.label ?? acc.email ?? 'Unknown account'}</Text>
              <TouchableOpacity
                onPress={() => setPendingDisconnect({
                  source, accountId: acc.account_id, label: acc.label ?? acc.email ?? 'this account',
                })}
                activeOpacity={0.7}
              >
                <Text style={styles.disconnectText}>Disconnect</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
        <TouchableOpacity
          style={[styles.addBtn, busy && { opacity: 0.6 }]}
          onPress={() => handleConnect(source)}
          disabled={busy}
          activeOpacity={0.75}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.cloud} />
          ) : (
            <>
              <Plus size={14} color={colors.cloud} weight="bold" />
              <Text style={styles.addBtnText}>
                {accounts.length === 0 ? 'Connect account' : 'Add another account'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  const appleConnected = calendar.sources.includes('apple_calendar');

  return (
    <>
      <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.card}>
            <View style={styles.header}>
              <View>
                <Text style={styles.eyebrow}>CALENDAR</Text>
                <Text style={styles.title}>Calendar accounts</Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
                <X size={16} color={colors.cloud} weight="bold" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
              {showApple && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Apple Calendar</Text>
                  <View style={styles.accountRow}>
                    <View style={styles.accountIcon}>
                      <CalendarBlank size={14} color={colors.cloud} weight="regular" />
                    </View>
                    <Text style={styles.accountEmail} numberOfLines={1}>
                      {appleConnected ? 'This device' : 'Not connected'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => appleConnected ? setPendingDisconnect({ kind: 'apple' }) : handleAppleToggle()}
                      disabled={appleBusy}
                      activeOpacity={0.7}
                    >
                      {appleBusy ? (
                        <ActivityIndicator size="small" color={colors.cloud} />
                      ) : (
                        <Text style={appleConnected ? styles.disconnectText : styles.connectText}>
                          {appleConnected ? 'Disconnect' : 'Connect'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {renderProviderSection('api')}
              {renderProviderSection('outlook_calendar')}
            </ScrollView>

            <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.8}>
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <AppModal
        visible={!!pendingDisconnect}
        title={
          !pendingDisconnect ? '' :
          'kind' in pendingDisconnect ? 'Disconnect Apple Calendar?' : `Disconnect ${pendingDisconnect.label}?`
        }
        message="Reviel will stop reading data from this calendar. You can reconnect at any time."
        onDismiss={() => setPendingDisconnect(null)}
        buttons={[
          { label: 'Cancel', cancel: true },
          { label: 'Disconnect', destructive: true, onPress: confirmDisconnect },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '82%',
    backgroundColor: colors.seaDeep,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  eyebrow: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    color: colors.frostText,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 20,
    color: colors.paper,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.glassStrong,
  },

  scroll: { marginBottom: 16 },
  section: { marginBottom: 20 },
  sectionTitle: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
    marginBottom: 10,
  },
  emptyHint: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
    marginBottom: 10,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.glassBorder,
  },
  accountIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.glassStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountEmail: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.cloud,
  },
  disconnectText: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.sand,
  },
  connectText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 13,
    color: colors.paper,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderStyle: 'dashed',
  },
  addBtnText: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.cloud,
  },

  doneBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.seaDeep,
  },
});

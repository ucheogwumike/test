import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Switch, ActivityIndicator, AppState, Linking, StyleSheet,
} from 'react-native';
import { LockKey, Info, DeviceMobile } from 'phosphor-react-native';
import FocusMode from 'expo-focus-mode';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import { FocusPrefs, loadFocusPrefs, saveFocusPrefs } from '../../../lib/focusPrefs';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const IOS_STEPS = [
  'Open the Shortcuts app and go to the Automation tab.',
  'Tap + to create a new automation, choose App, then pick Reviel.',
  'Select "Is Opened" and set it to Run Immediately.',
  'Add the "Set Focus" action and set Do Not Disturb to Turn On.',
  'Repeat with the "Is Closed" trigger, setting Do Not Disturb to Turn Off.',
];

export default function FocusModeScreen({ goBack }: SettingsNavProps) {
  const [prefs, setPrefs]     = useState<FocusPrefs | null>(null);
  const [hasAccess, setAccess] = useState(false);
  const awaitingAccess         = useRef(false);

  const supported = FocusMode.isSupported();   // false on iOS

  useEffect(() => { loadFocusPrefs().then(setPrefs); }, []);

  const syncAccess = useCallback(() => {
    if (!supported) return;
    setAccess(FocusMode.hasDndAccess());
  }, [supported]);

  useEffect(() => { syncAccess(); }, [syncAccess]);

  // Re-check after returning from the system DND-access screen.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && awaitingAccess.current) {
        awaitingAccess.current = false;
        syncAccess();
      }
    });
    return () => sub.remove();
  }, [syncAccess]);

  const requestAccess = () => {
    awaitingAccess.current = true;
    FocusMode.requestDndAccess();
  };

  const toggle = (value: boolean) => {
    if (!prefs) return;
    const next = { ...prefs, enabled: value };
    setPrefs(next);
    saveFocusPrefs(next);           // useFocusMode reacts via the subscription
    if (value && !hasAccess) requestAccess();
  };

  if (!prefs) {
    return (
      <View style={{ flex: 1 }}>
        <GlassHeader title="Focus" onBack={goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.cloud} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <GlassHeader title="Focus" onBack={goBack} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.subheading}>
          Keep other apps quiet while you're here, so the time you spend with Reviel
          stays yours. Your phone returns to normal the moment you leave.
        </Text>

        {supported ? (
          <>
            <View style={styles.masterRow}>
              <View style={styles.masterBody}>
                <Text style={styles.masterTitle}>Silence other apps</Text>
                <Text style={styles.masterSub}>Turns on Do Not Disturb while Reviel is open</Text>
              </View>
              <Switch
                value={prefs.enabled}
                onValueChange={toggle}
                trackColor={{ false: 'rgba(255,255,255,0.15)', true: colors.sand }}
                thumbColor={colors.paper}
              />
            </View>

            {prefs.enabled && !hasAccess && (
              <TouchableOpacity style={styles.permCard} onPress={requestAccess} activeOpacity={0.85}>
                <LockKey size={18} color={colors.paper} weight="regular" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.permTitle}>Permission needed</Text>
                  <Text style={styles.permSub}>Give Reviel Do Not Disturb access to silence other apps.</Text>
                </View>
                <Text style={styles.permAction}>Grant</Text>
              </TouchableOpacity>
            )}

            <View style={styles.note}>
              <Info size={16} color={colors.frostText} weight="regular" />
              <Text style={styles.noteText}>
                Alarms and calls still come through. Notifications aren't deleted — they'll
                be waiting in your shade afterwards.
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.note}>
              <DeviceMobile size={16} color={colors.frostText} weight="regular" />
              <Text style={styles.noteText}>
                iOS doesn't let apps turn on Focus for you. You can set it up once with a
                Shortcuts automation and it'll happen automatically from then on.
              </Text>
            </View>

            <Text style={styles.sectionTitle}>Set it up</Text>
            <View style={styles.stepList}>
              {IOS_STEPS.map((step, i) => (
                <View key={i} style={styles.stepRow}>
                  <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              onPress={() => Linking.openURL('shortcuts://').catch(() => {})}
            >
              <Text style={styles.primaryBtnText}>Open Shortcuts</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 40 },

  subheading: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.cloud, lineHeight: 21, marginBottom: 22 },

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

  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.frost,
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  noteText: { flex: 1, fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud, lineHeight: 18 },

  sectionTitle: { fontFamily: CanelaText.Medium, fontSize: 16, color: colors.paper, marginTop: 28, marginBottom: 12 },
  stepList: {
    backgroundColor: colors.frostOption,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    padding: 16,
    gap: 14,
  },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stepNum: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.sand,
    alignItems: 'center', justifyContent: 'center',
    marginTop: 1,
  },
  stepNumText: { fontFamily: Archivo.Bold, fontSize: 12, color: colors.ink },
  stepText: { flex: 1, fontFamily: Archivo.Regular, fontSize: 14, color: colors.cloud, lineHeight: 20 },

  primaryBtn: {
    height: 49,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  primaryBtnText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },
});

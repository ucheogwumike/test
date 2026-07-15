import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Switch, ActivityIndicator, AppState, Linking, StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import FocusMode from 'expo-focus-mode';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';
import { FocusPrefs, loadFocusPrefs, saveFocusPrefs } from '../../../lib/focusPrefs';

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
        <SettingsHeader title="Focus" onBack={goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color="rgba(255,255,255,0.6)" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Focus" onBack={goBack} />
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
                trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(160,100,255,0.7)' }}
                thumbColor="#ffffff"
              />
            </View>

            {prefs.enabled && !hasAccess && (
              <TouchableOpacity style={styles.permCard} onPress={requestAccess} activeOpacity={0.85}>
                <Ionicons name="lock-closed-outline" size={18} color="#fff" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.permTitle}>Permission needed</Text>
                  <Text style={styles.permSub}>Give Reviel Do Not Disturb access to silence other apps.</Text>
                </View>
                <Text style={styles.permAction}>Grant</Text>
              </TouchableOpacity>
            )}

            <View style={styles.note}>
              <Ionicons name="information-circle-outline" size={16} color="rgba(255,255,255,0.5)" />
              <Text style={styles.noteText}>
                Alarms and calls still come through. Notifications aren't deleted — they'll
                be waiting in your shade afterwards.
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.note}>
              <Ionicons name="phone-portrait-outline" size={16} color="rgba(255,255,255,0.5)" />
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
  content: { paddingHorizontal: 20, paddingBottom: 40 },

  subheading: { fontSize: 14, color: 'rgba(255,255,255,0.5)', lineHeight: 21, marginBottom: 22 },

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

  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  noteText: { flex: 1, fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 18 },

  sectionTitle: { fontSize: 15, fontWeight: '600', color: '#fff', marginTop: 28, marginBottom: 12 },
  stepList: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 16,
    gap: 14,
  },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stepNum: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: 'rgba(160,100,255,0.8)',
    alignItems: 'center', justifyContent: 'center',
    marginTop: 1,
  },
  stepNumText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  stepText: { flex: 1, fontSize: 14, color: 'rgba(255,255,255,0.8)', lineHeight: 20 },

  primaryBtn: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700', color: '#08162A' },
});

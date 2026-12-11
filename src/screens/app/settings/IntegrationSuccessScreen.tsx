import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
} from 'react-native';
import { CheckCircle } from 'phosphor-react-native';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

export default function IntegrationSuccessScreen({ navigate, close, params }: SettingsNavProps) {
  const title = (params?.title as string) ?? 'Connected';
  const desc  = (params?.desc  as string) ?? 'Your account has been connected.';
  // Calendar OAuth connects (Google/Outlook, multi-account) offer a loop back
  // into another connect round-trip instead of the single Done button.
  const showConnectAnother = params?.showConnectAnother === true;
  const source = params?.source as string | undefined;

  const connectAnother = () => {
    navigate('integration-detail', { service: 'calendar', autoConnectSource: source });
  };

  // Both exits here are the deliberate end of the connect flow (not "go back
  // one screen") — close all the way out to Presence rather than leaving the
  // settings stack to unwind one tap at a time through Integration Detail ->
  // Connected Services -> Settings.
  const finish = () => close({ returnToPresence: true });

  return (
    <View style={styles.container}>
      <View style={styles.body}>
        <View style={styles.successIcon}>
          <CheckCircle size={42} color={colors.paper} weight="fill" />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.desc}>{desc}</Text>
      </View>

      {showConnectAnother ? (
        <View style={styles.buttonGroup}>
          <TouchableOpacity style={styles.doneBtn} onPress={connectAnother} activeOpacity={0.8}>
            <Text style={styles.doneBtnText}>Connect Another Account</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={finish} activeOpacity={0.7}>
            <Text style={styles.secondaryBtnText}>Continue</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.doneBtn} onPress={finish} activeOpacity={0.8}>
          <Text style={styles.doneBtnText}>Done</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingTop: 40,
    paddingBottom: 60,
  },

  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successIcon: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.success,
    marginBottom: 19,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 28,
    color: colors.paper,
    textAlign: 'center',
    lineHeight: 35,
  },
  desc: {
    maxWidth: 310,
    marginTop: 9,
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.cloud,
    textAlign: 'center',
    lineHeight: 22,
  },

  buttonGroup: { width: '100%', gap: 10 },
  doneBtn: {
    width: '100%',
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.seaDeep,
  },
  secondaryBtn: {
    width: '100%',
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
});

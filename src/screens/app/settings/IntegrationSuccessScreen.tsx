import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
} from 'react-native';
import { CheckCircle } from 'phosphor-react-native';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

export default function IntegrationSuccessScreen({ goBack, params }: SettingsNavProps) {
  const title = (params?.title as string) ?? 'Connected';
  const desc  = (params?.desc  as string) ?? 'Your account has been connected.';

  return (
    <View style={styles.container}>
      <View style={styles.body}>
        <View style={styles.successIcon}>
          <CheckCircle size={42} color={colors.paper} weight="fill" />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.desc}>{desc}</Text>
      </View>

      {/* Done */}
      <TouchableOpacity style={styles.doneBtn} onPress={goBack} activeOpacity={0.8}>
        <Text style={styles.doneBtnText}>Done</Text>
      </TouchableOpacity>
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
});

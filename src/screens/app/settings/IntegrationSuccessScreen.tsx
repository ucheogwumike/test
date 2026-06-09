import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Image,
} from 'react-native';
import type { SettingsNavProps } from './types';

export default function IntegrationSuccessScreen({ goBack, params }: SettingsNavProps) {
  const title = (params?.title as string) ?? 'Connected';
  const desc  = (params?.desc  as string) ?? 'Your account has been connected.';

  return (
    <View style={styles.container}>
      {/* Logo */}
      <Image
        source={require('../../../../assets/Reviel.png')}
        style={styles.logo}
        resizeMode="contain"
      />

      {/* Success */}
      <View style={styles.body}>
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

  logo: {
    width: 120,
    height: 52,
  },

  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  title: {
    fontSize: 36,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
    lineHeight: 44,
  },
  desc: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    lineHeight: 22,
  },

  doneBtn: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 50,
    paddingVertical: 17,
    alignItems: 'center',
  },
  doneBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#08162A',
  },
});

import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

const PRIVACY_URL = 'https://www.reviel.app/privacy';
const TERMS_URL   = 'https://www.reviel.app/terms';

function DocRow({ icon, title, url }: { icon: string; title: string; url: string }) {
  const handlePress = async () => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', 'Unable to open this link');
      }
    } catch {
      Alert.alert('Error', 'Unable to open this link');
    }
  };

  return (
    <TouchableOpacity style={styles.row} onPress={handlePress} activeOpacity={0.7}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon as any} size={19} color="rgba(255,255,255,0.88)" />
      </View>
      <Text style={styles.rowTitle}>{title}</Text>
      <Ionicons name="chevron-forward" size={17} color="rgba(255,255,255,0.28)" />
    </TouchableOpacity>
  );
}

export default function DataPrivacyScreen({ goBack }: SettingsNavProps) {
  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Data & Privacy" onBack={goBack} />
      <View style={styles.content}>
        <View style={styles.card}>
          <DocRow icon="document-text-outline" title="Privacy Policy" url={PRIVACY_URL} />
          <View style={styles.divider} />
          <DocRow icon="document-outline" title="Terms of Use" url={TERMS_URL} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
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
  rowTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: '#ffffff',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    marginLeft: 64,
  },
});

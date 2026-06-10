import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

const PRIVACY_URL = 'https://www.reviel.app/privacy';
const TERMS_URL   = 'https://www.reviel.app/terms';

function DocRow({
  icon, title, url, onError,
}: { icon: string; title: string; url: string; onError: () => void }) {
  const handlePress = async () => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        onError();
      }
    } catch {
      onError();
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
  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const showLinkError = () =>
    setModal({ visible: true, title: 'Error', message: 'Unable to open this link', buttons: [{ label: 'OK' }] });

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Data & Privacy" onBack={goBack} />
      <View style={styles.content}>
        <View style={styles.card}>
          <DocRow icon="document-text-outline" title="Privacy Policy" url={PRIVACY_URL} onError={showLinkError} />
          <View style={styles.divider} />
          <DocRow icon="document-outline" title="Terms of Use" url={TERMS_URL} onError={showLinkError} />
        </View>
      </View>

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

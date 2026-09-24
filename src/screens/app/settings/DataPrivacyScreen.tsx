import React, { useState } from 'react';
import { View, StyleSheet, Linking } from 'react-native';
import { FileText, File } from 'phosphor-react-native';
import AppModal, { ModalButton } from '../../../components/AppModal';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import { GlassCard, SettingsRow, RowDivider } from './SettingsUI';

const PRIVACY_URL = 'https://www.reviel.app/privacy';
const TERMS_URL   = 'https://www.reviel.app/terms';

export default function DataPrivacyScreen({ goBack }: SettingsNavProps) {
  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const showLinkError = () =>
    setModal({ visible: true, title: 'Error', message: 'Unable to open this link', buttons: [{ label: 'OK' }] });

  const openLink = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        showLinkError();
      }
    } catch {
      showLinkError();
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <GlassHeader title="Data & Privacy" onBack={goBack} />
      <View style={styles.content}>
        <GlassCard>
          <SettingsRow label="Privacy Policy" Icon={FileText} onPress={() => openLink(PRIVACY_URL)} />
          <RowDivider />
          <SettingsRow label="Terms of Use" Icon={File} onPress={() => openLink(TERMS_URL)} />
        </GlassCard>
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
    paddingHorizontal: 16,
    paddingTop: 24,
  },
});

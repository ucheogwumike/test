import React, { useState, useEffect, useRef } from 'react';
import { Modal, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppBackground from '../../../../components/AppBackground';
import type { SettingsScreenName, SettingsNavProps } from './types';
import SettingsScreen from './SettingsScreen';
import EditProfileScreen from './EditProfileScreen';
import ConnectedServicesScreen from './ConnectedServicesScreen';
import ScreenTimeSettingsScreen from './ScreenTimeSettingsScreen';
import FocusModeScreen from './FocusModeScreen';
import CheckInSettingsScreen from './CheckInSettingsScreen';
import IntegrationDetailScreen from './IntegrationDetailScreen';
import IntegrationSuccessScreen from './IntegrationSuccessScreen';
import ChooseMusicAppScreen from './ChooseMusicAppScreen';
import ChooseVoiceScreen from './ChooseVoiceScreen';
import SubscriptionScreen from './SubscriptionScreen';
import ChangePasswordScreen from './ChangePasswordScreen';
import DeleteAccountConfirmScreen from './DeleteAccountConfirmScreen';
import DataPrivacyScreen from './DataPrivacyScreen';
import HelpSupportScreen from './HelpSupportScreen';

interface StackEntry {
  screen: SettingsScreenName;
  params?: Record<string, any>;
}

interface Props {
  visible: boolean;
  // returnToPresence is forwarded from SettingsNavProps.close — see
  // HomeScreen's usage, which switches the active tab only when it's set.
  onClose: (opts?: { returnToPresence?: boolean }) => void;
  initialScreen?: SettingsScreenName;
}

export default function SettingsNavigator({ visible, onClose, initialScreen }: Props) {
  const insets = useSafeAreaInsets();
  const [stack, setStack] = useState<StackEntry[]>([{ screen: 'main' }]);
  const wasVisible = useRef(false);

  // Jump straight to a requested screen when the modal opens (e.g. a deep
  // link from a tab banner) instead of always landing on the settings home.
  useEffect(() => {
    if (visible && !wasVisible.current) {
      setStack(initialScreen ? [{ screen: 'main' }, { screen: initialScreen }] : [{ screen: 'main' }]);
    }
    wasVisible.current = visible;
  }, [visible, initialScreen]);

  const current = stack[stack.length - 1];

  const navigate = (screen: SettingsScreenName, params?: Record<string, any>) => {
    setStack(prev => [...prev, { screen, params }]);
  };

  const goBack = () => {
    if (stack.length <= 1) {
      handleClose();
      return;
    }
    setStack(prev => prev.slice(0, -1));
  };

  const handleClose = (opts?: { returnToPresence?: boolean }) => {
    setStack([{ screen: 'main' }]);
    onClose(opts);
  };

  const navProps: SettingsNavProps = { navigate, goBack, close: handleClose, params: current.params };

  const renderScreen = () => {
    switch (current.screen) {
      case 'main':                return <SettingsScreen {...navProps} onClose={handleClose} />;
      case 'edit-profile':        return <EditProfileScreen {...navProps} />;
      case 'connected-services':  return <ConnectedServicesScreen {...navProps} />;
      case 'screen-time':         return <ScreenTimeSettingsScreen {...navProps} />;
      case 'focus-mode':          return <FocusModeScreen {...navProps} />;
      case 'check-in':            return <CheckInSettingsScreen {...navProps} />;
      case 'integration-detail':  return <IntegrationDetailScreen {...navProps} />;
      case 'integration-success': return <IntegrationSuccessScreen {...navProps} />;
      case 'choose-music':        return <ChooseMusicAppScreen {...navProps} />;
      case 'choose-voice':        return <ChooseVoiceScreen {...navProps} />;
      case 'subscription':        return <SubscriptionScreen {...navProps} />;
      case 'change-password':     return <ChangePasswordScreen {...navProps} />;
      case 'delete-account-confirm': return <DeleteAccountConfirmScreen {...navProps} />;
      case 'data-privacy':        return <DataPrivacyScreen {...navProps} />;
      case 'help-support':        return <HelpSupportScreen {...navProps} />;
      default:                    return null;
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => handleClose()}
    >
      <View style={styles.root}>
        <AppBackground />
        <View style={styles.overlay} />
        <View style={[styles.content, { paddingTop: insets.top }]}>
          {renderScreen()}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#08162A',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.88)',
    zIndex: 1,
  },
  content: {
    flex: 1,
    zIndex: 2,
  },
});

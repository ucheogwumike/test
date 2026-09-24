import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { Eye, EyeSlash } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { accountApi } from '../../../api/account';
import AppModal, { ModalButton } from '../../../components/AppModal';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { styles as ui } from './SettingsUI';

function PasswordField({
  label, value, onChange, show, onToggle,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
}) {
  return (
    <View style={ui.fieldGroup}>
      <Text style={ui.fieldLabel}>{label}</Text>
      <View style={ui.inputShell}>
        <TextInput
          style={ui.input}
          value={value}
          onChangeText={onChange}
          secureTextEntry={!show}
          placeholder={label}
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          autoCapitalize="none"
        />
        <TouchableOpacity onPress={onToggle} activeOpacity={0.7} style={styles.eyeBtn}>
          {show ? (
            <Eye size={19} color={colors.cloud} weight="regular" />
          ) : (
            <EyeSlash size={19} color={colors.cloud} weight="regular" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function ChangePasswordScreen({ goBack }: SettingsNavProps) {
  const [currentPw, setCurrentPw] = useState('');
  const [newPw,     setNewPw]     = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew,     setShowNew]     = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));
  const showAlert = (title: string, message: string, onOk?: () => void) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK', onPress: onOk }] });

  const handleSave = async () => {
    if (!currentPw || !newPw || !confirmPw) {
      showAlert('Error', 'Please fill in all fields');
      return;
    }
    if (newPw !== confirmPw) {
      showAlert('Error', 'New passwords do not match');
      return;
    }
    if (newPw.length < 8) {
      showAlert('Error', 'New password must be at least 8 characters');
      return;
    }
    try {
      setLoading(true);
      await accountApi.changePassword({ current_password: currentPw, new_password: newPw });
      showAlert('Success', 'Password changed successfully', goBack);
    } catch (e: any) {
      showAlert('Error', e.response?.data?.message ?? 'Failed to change password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <GlassHeader title="Change Password" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={ui.formStack}>
          <PasswordField
            label="Current Password"
            value={currentPw}
            onChange={setCurrentPw}
            show={showCurrent}
            onToggle={() => setShowCurrent(v => !v)}
          />
          <PasswordField
            label="New Password"
            value={newPw}
            onChange={setNewPw}
            show={showNew}
            onToggle={() => setShowNew(v => !v)}
          />
          <PasswordField
            label="Confirm Password"
            value={confirmPw}
            onChange={setConfirmPw}
            show={showConfirm}
            onToggle={() => setShowConfirm(v => !v)}
          />
        </View>

        <TouchableOpacity
          style={[ui.primaryButton, loading && ui.primaryButtonDisabled]}
          onPress={handleSave}
          activeOpacity={0.8}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator size="small" color={colors.seaDeep} />
            : <Text style={ui.primaryButtonText}>Update Password</Text>
          }
        </TouchableOpacity>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },
  eyeBtn: {
    padding: 4,
  },
});

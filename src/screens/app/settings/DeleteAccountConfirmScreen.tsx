import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { deleteAccount, finalizeAccountDeletion } from '../../../store/slices/authSlice';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

export default function DeleteAccountConfirmScreen({ goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));
  const showAlert = (title: string, message: string) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK' }] });

  const handleDelete = async () => {
    if (!password) {
      showAlert('Error', 'Please enter your password to confirm.');
      return;
    }
    try {
      setLoading(true);
      const message = await dispatch(deleteAccount({ password })).unwrap();
      // Auth state stays intact until the user dismisses this — clearing it
      // immediately would flip RootNavigator back to Welcome and unmount this
      // screen before the confirmation could be shown. Dismissing scrubs the
      // device (permissions, prefs, stored data) and then clears the session.
      setModal({
        visible: true,
        title: 'Account Deleted',
        message,
        buttons: [{ label: 'OK', onPress: () => dispatch(finalizeAccountDeletion()) }],
      });
    } catch (message) {
      showAlert("Couldn't Delete Account", typeof message === 'string' ? message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <SettingsHeader title="Delete Account" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.warning}>
          This will permanently erase your account and all your data. This cannot be reversed.
          Enter your password to confirm.
        </Text>

        <View style={styles.card}>
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Password</Text>
            <View style={styles.fieldRow}>
              <TextInput
                style={styles.fieldInput}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="Password"
                placeholderTextColor="rgba(255,255,255,0.25)"
                autoCorrect={false}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(v => !v)} activeOpacity={0.7} style={styles.eyeBtn}>
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={19}
                  color="rgba(255,255,255,0.45)"
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.deleteBtn, loading && styles.deleteBtnDisabled]}
          onPress={handleDelete}
          activeOpacity={0.8}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator size="small" color="#ffffff" />
            : <Text style={styles.deleteBtnText}>Permanently Delete Account</Text>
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
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
  },

  warning: {
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 20,
  },

  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 24,
    overflow: 'hidden',
  },
  fieldBlock: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  fieldLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fieldInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: '#ffffff',
    height: 36,
  },
  eyeBtn: {
    padding: 4,
  },

  deleteBtn: {
    backgroundColor: 'rgba(255,80,80,0.85)',
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
  },
  deleteBtnDisabled: { opacity: 0.5 },
  deleteBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
});

import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { Eye, EyeSlash } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { deleteAccount, finalizeAccountDeletion } from '../../../store/slices/authSlice';
import AppModal, { ModalButton } from '../../../components/AppModal';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import { styles as ui } from './SettingsUI';

export default function DeleteAccountConfirmScreen({ goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[]; onDismiss?: () => void;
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
      // screen before the confirmation could be shown. The account is already
      // gone server-side at this point, so any way of dismissing (OK, backdrop
      // tap, Android back) must finalize — not just an OK press, or the
      // session is left stranded on an authenticated screen.
      setModal({
        visible: true,
        title: 'Account Deleted',
        message,
        buttons: [{ label: 'OK' }],
        onDismiss: () => dispatch(finalizeAccountDeletion()),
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
      <GlassHeader title="Delete Account" onBack={goBack} />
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

        <View style={ui.formStack}>
          <View style={ui.fieldGroup}>
            <Text style={ui.fieldLabel}>Password</Text>
            <View style={ui.inputShell}>
              <TextInput
                style={ui.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="Password"
                placeholderTextColor={colors.muted}
                autoCorrect={false}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(v => !v)} activeOpacity={0.7} style={styles.eyeBtn}>
                {showPassword ? (
                  <Eye size={19} color={colors.cloud} weight="regular" />
                ) : (
                  <EyeSlash size={19} color={colors.cloud} weight="regular" />
                )}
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
            ? <ActivityIndicator size="small" color={colors.paper} />
            : <Text style={styles.deleteBtnText}>Permanently Delete Account</Text>
          }
        </TouchableOpacity>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={() => { closeModal(); modal.onDismiss?.(); }}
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

  warning: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.cloud,
    marginBottom: 20,
  },

  eyeBtn: {
    padding: 4,
  },

  deleteBtn: {
    height: 50,
    backgroundColor: colors.dangerAction,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  deleteBtnDisabled: { opacity: 0.55 },
  deleteBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.paper,
  },
});

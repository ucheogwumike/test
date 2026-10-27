import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { ArrowLeft, CheckCircle } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '../../api/auth';
import type { ResetPasswordScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

export default function ResetPasswordScreen({ navigation, route }: ResetPasswordScreenProps) {
  const { token, userId } = route.params;
  const insets = useSafeAreaInsets();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleReset = async () => {
    if (!password || !confirmPassword) return;
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await authApi.resetPassword({ token, user_id: userId, new_password: password });
      setDone(true);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const canSend = password.length > 0 && confirmPassword.length > 0 && !done;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.overlay} pointerEvents="none" />
      <View style={[styles.inner, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
        {/* Back */}
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.navigate('SignIn')}>
          <ArrowLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>

        <Text style={styles.title}>Set New Password</Text>
        <Text style={styles.subtitle}>Choose a new password for your account.</Text>

        {/* Success banner */}
        {done && (
          <View style={styles.successBanner}>
            <CheckCircle size={16} color={colors.successForeground} weight="fill" />
            <Text style={styles.successText}>Password updated. Sign in with your new password</Text>
          </View>
        )}

        {/* Error */}
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* New password */}
        <Text style={styles.label}>New Password</Text>
        <TextInput
          style={[styles.input, done && styles.inputSent]}
          placeholder="Enter a new password"
          placeholderTextColor={colors.muted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!done}
        />

        <View style={{ height: 16 }} />

        {/* Confirm password */}
        <Text style={styles.label}>Confirm Password</Text>
        <TextInput
          style={[styles.input, done && styles.inputSent]}
          placeholder="Re-enter your new password"
          placeholderTextColor={colors.muted}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!done}
        />

        <View style={styles.spacer} />

        {/* Reset / Continue button */}
        <TouchableOpacity
          style={[styles.sendButton, (!canSend && !done || loading) && styles.sendButtonDisabled]}
          onPress={done ? () => navigation.navigate('SignIn') : handleReset}
          disabled={(!canSend && !done) || loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={colors.sea} />
          ) : (
            <Text style={[styles.sendText, (!canSend && !done) && styles.sendTextDisabled]}>
              {done ? 'Continue to Sign in' : 'Reset Password'}
            </Text>
          )}
        </TouchableOpacity>

        {!done && (
          <TouchableOpacity onPress={() => navigation.navigate('SignIn')} style={styles.backLink}>
            <Text style={styles.backLinkText}>Back to Sign in</Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.seaDeep,
    opacity: 0.3,
  },
  inner: { flex: 1, paddingHorizontal: 16 },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cloud,
    backgroundColor: colors.sea,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.82,
    marginBottom: 28,
  },

  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 24,
    lineHeight: 30,
    color: colors.paper,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.paper,
    marginBottom: 24,
  },

  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.success,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 20,
  },
  successText: { color: colors.successForeground, fontFamily: Archivo.Medium, fontSize: 11, flex: 1 },

  errorBox: {
    backgroundColor: colors.notificationDangerSurface,
    borderRadius: colors.radius,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: colors.notificationDanger, fontFamily: Archivo.Regular, fontSize: 14 },

  label: {
    color: colors.paper,
    fontFamily: Archivo.Medium,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 9,
  },
  input: {
    backgroundColor: colors.sea,
    borderRadius: 24,
    height: 48,
    paddingHorizontal: 16,
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
    borderWidth: 1,
    borderColor: colors.paper,
  },
  inputSent: {
    opacity: 0.78,
  },

  spacer: { flex: 1 },

  sendButton: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  sendButtonDisabled: {
    borderWidth: 1,
    borderColor: colors.cloud,
    backgroundColor: colors.seaDeep,
    opacity: 0.72,
  },
  sendText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.sea,
  },
  sendTextDisabled: {
    color: colors.paper,
  },

  backLink: { alignItems: 'center', paddingVertical: 4 },
  backLinkText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.paper },
});

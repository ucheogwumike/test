import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { ArrowLeft, CheckCircle } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '../../api/auth';
import type { ForgotPasswordScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

export default function ForgotPasswordScreen({ navigation }: ForgotPasswordScreenProps) {
  const insets = useSafeAreaInsets();

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async () => {
    if (!email.trim()) return;
    setError('');
    setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSent(true);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const canSend = email.trim().length > 0 && !sent;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.overlay} pointerEvents="none" />
      <View style={[styles.inner, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
        {/* Back */}
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>

        <Text style={styles.title}>Reset Password</Text>
        <Text style={styles.subtitle}>
          Enter your email and we'll send you a link to reset your password.
        </Text>

        {/* Success banner */}
        {sent && (
          <View style={styles.successBanner}>
            <CheckCircle size={16} color={colors.successForeground} weight="fill" />
            <Text style={styles.successText}>Check your inbox. Reset link sent</Text>
          </View>
        )}

        {/* Error */}
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* Email */}
        <Text style={styles.label}>Email Address</Text>
        <TextInput
          style={[styles.input, sent && styles.inputSent]}
          placeholder="Enter a valid email address"
          placeholderTextColor={colors.muted}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!sent}
        />

        <View style={styles.spacer} />

        {/* Send / Sent button */}
        <TouchableOpacity
          style={[styles.sendButton, (!canSend || loading) && styles.sendButtonDisabled]}
          onPress={handleSend}
          disabled={!canSend || loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={colors.sea} />
          ) : (
            <Text style={[styles.sendText, (!canSend || sent) && styles.sendTextDisabled]}>
              {sent ? 'Link Sent' : 'Send Reset Link'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('SignIn')} style={styles.backLink}>
          <Text style={styles.backLinkText}>Back to Sign in</Text>
        </TouchableOpacity>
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
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.success,
    borderRadius: 4,
    paddingHorizontal: 12,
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

import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '../../api/auth';
import type { ForgotPasswordScreenProps } from '../../types/navigation';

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
      <View style={[styles.inner, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
        {/* Back */}
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>

        <Text style={styles.title}>Reset Password</Text>
        <Text style={styles.subtitle}>
          Enter your email and we'll send you a link to reset your password.
        </Text>

        {/* Success banner */}
        {sent && (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle" size={18} color="#ffffff" style={{ marginRight: 8 }} />
            <Text style={styles.successText}>Check your inbox - reset link sent</Text>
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
          placeholderTextColor="rgba(255,255,255,0.45)"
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
            <ActivityIndicator color="#1b3f6a" />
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

const INPUT_BG = 'rgba(255,255,255,0.14)';
const INPUT_BORDER = 'rgba(255,255,255,0.2)';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'rgba(4, 12, 28, 0.35)' },
  inner: { flex: 1, paddingHorizontal: 24 },

  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },

  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 22,
    marginBottom: 24,
  },

  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(34,197,94,0.75)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 20,
  },
  successText: { color: '#ffffff', fontSize: 14, fontWeight: '500', flex: 1 },

  errorBox: {
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: '#fca5a5', fontSize: 14 },

  label: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  input: {
    backgroundColor: INPUT_BG,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 16,
    color: '#ffffff',
    borderWidth: 1,
    borderColor: INPUT_BORDER,
  },
  inputSent: {
    color: 'rgba(255,255,255,0.6)',
  },

  spacer: { flex: 1 },

  sendButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 16,
  },
  sendButtonDisabled: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  sendText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1b3f6a',
  },
  sendTextDisabled: {
    color: 'rgba(255,255,255,0.65)',
  },

  backLink: { alignItems: 'center', paddingVertical: 4 },
  backLinkText: { fontSize: 15, color: 'rgba(255,255,255,0.75)', fontWeight: '500' },
});

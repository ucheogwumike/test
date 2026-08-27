import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { verifyCode, clearError } from '../../store/slices/authSlice';
import { authApi } from '../../api/auth';
import type { VerifyEmailScreenProps } from '../../types/navigation';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

export default function VerifyEmailScreen({ navigation, route }: VerifyEmailScreenProps) {
  const { email } = route.params;
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { isLoading, error, verificationToken, devCode } = useAppSelector((s) => s.auth);

  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const refs = useRef<(TextInput | null)[]>([]);

  // Dev mode: auto-fill with the real OTP the server returned and auto-submit
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_MODE !== 'development' || !devCode || !verificationToken) return;
    const codeStr = devCode.slice(0, CODE_LENGTH).padEnd(CODE_LENGTH, '0');
    setDigits(codeStr.split(''));
    const t = setTimeout(() => {
      dispatch(clearError());
      dispatch(verifyCode({ code: codeStr, verificationToken })).then((result) => {
        if (verifyCode.fulfilled.match(result)) {
          if (result.payload.loginData) {
            navigation.navigate('YoureIn');
          } else {
            console.warn('[VerifyEmail] dev auto-fill: verified but no token returned — staying on screen');
          }
        }
      });
    }, 600);
    return () => clearTimeout(t);
  }, [devCode, verificationToken]);

  // Countdown timer
  useEffect(() => {
    if (countdown <= 0) return;
    const id = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [countdown]);

  const handleDigit = (text: string, index: number) => {
    const char = text.replace(/[^0-9]/g, '').slice(-1);
    const next = [...digits];
    next[index] = char;
    setDigits(next);
    if (char && index < CODE_LENGTH - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (text: string) => {
    const clean = text.replace(/[^0-9]/g, '').slice(0, CODE_LENGTH);
    if (clean.length === CODE_LENGTH) {
      setDigits(clean.split(''));
      refs.current[CODE_LENGTH - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    dispatch(clearError());
    const code = digits.join('');
    if (!verificationToken) return;
    const result = await dispatch(verifyCode({ code, verificationToken }));
    if (verifyCode.fulfilled.match(result)) {
      if (result.payload.loginData) {
        navigation.navigate('YoureIn');
      } else {
        console.warn('[VerifyEmail] Verified but server returned no token — cannot proceed to onboarding');
      }
    }
  };

  const handleResend = async () => {
    if (!verificationToken) return;
    setResending(true);
    try {
      await authApi.resendVerificationCode(verificationToken);
      setCountdown(RESEND_SECONDS);
      setDigits(Array(CODE_LENGTH).fill(''));
      refs.current[0]?.focus();
    } finally {
      setResending(false);
    }
  };

  const isFilled = digits.every((d) => d !== '');

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.overlay} pointerEvents="none" />
      <View style={[styles.inner, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
        {/* Back */}
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>

        <Text style={styles.title}>Verify your email</Text>
        <Text style={styles.subtitle}>
          Enter the verification code sent to your email{'\n'}
          <Text style={styles.emailText}>{email}</Text>
        </Text>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* OTP boxes */}
        <View style={styles.otpRow}>
          {digits.map((digit, i) => (
            <TextInput
              key={i}
              ref={(r) => { refs.current[i] = r; }}
              style={[styles.otpBox, digit ? styles.otpBoxFilled : null]}
              value={digit}
              onChangeText={(t) => {
                if (t.length > 1) { handlePaste(t); return; }
                handleDigit(t, i);
              }}
              onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, i)}
              keyboardType="number-pad"
              maxLength={CODE_LENGTH}
              selectTextOnFocus
              caretHidden
              textAlign="center"
            />
          ))}
        </View>

        {/* Resend */}
        <View style={styles.resendRow}>
          {countdown > 0 ? (
            <Text style={styles.resendLabel}>
              Didn't receive code?{' '}
              <Text style={styles.resendTimer}>Resend in {countdown}s</Text>
            </Text>
          ) : (
            <TouchableOpacity onPress={handleResend} disabled={resending}>
              <Text style={styles.resendLabel}>
                Didn't receive code?{' '}
                <Text style={styles.resendActive}>
                  {resending ? 'Sending…' : 'Resend'}
                </Text>
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.spacer} />

        {/* Verify button */}
        <TouchableOpacity
          style={[styles.verifyButton, (!isFilled || isLoading) && styles.disabled]}
          onPress={handleVerify}
          disabled={!isFilled || isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color="#1b3f6a" />
          ) : (
            <Text style={styles.verifyText}>Verify Account</Text>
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
const INPUT_BORDER = 'rgba(255,255,255,0.22)';

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.88)',
  },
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
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 22,
    marginBottom: 32,
  },
  emailText: { color: '#ffffff', fontWeight: '600' },

  errorBox: {
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: '#fca5a5', fontSize: 14 },

  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 20,
  },
  otpBox: {
    flex: 1,
    aspectRatio: 0.85,
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: INPUT_BORDER,
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
  },
  otpBoxFilled: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderColor: 'rgba(255,255,255,0.55)',
  },

  resendRow: { marginBottom: 12 },
  resendLabel: { fontSize: 14, color: 'rgba(255,255,255,0.65)' },
  resendTimer: { color: 'rgba(255,255,255,0.65)' },
  resendActive: { color: '#ffffff', fontWeight: '600' },

  spacer: { flex: 1 },

  verifyButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 16,
  },
  disabled: { opacity: 0.45 },
  verifyText: { fontSize: 17, fontWeight: '600', color: '#1b3f6a' },

  backLink: { alignItems: 'center', paddingVertical: 4 },
  backLinkText: { fontSize: 15, color: 'rgba(255,255,255,0.75)', fontWeight: '500' },
});

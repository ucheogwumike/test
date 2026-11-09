import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { ArrowLeft } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { verifyCode, clearError } from '../../store/slices/authSlice';
import { authApi } from '../../api/auth';
import { capture } from '../../lib/analytics/posthog';
import { clearOnboardingSignupInProgress, isOnboardingSignupInProgress } from '../../store/onboardingWizardData';
import type { VerifyEmailScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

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

  // Part One (OnboardingChatScreen) already ran, unauthenticated, before
  // anyone reaches signup now — so verification always continues toward Part
  // Two from here, regardless of whether this screen was reached from
  // onboarding's finish() or a generic entry point (e.g. SignIn's "create
  // account" link).
  const proceedAfterVerification = () => {
    const fromOnboarding = isOnboardingSignupInProgress();
    capture('onboarding_signup_completed', { from_onboarding: fromOnboarding });
    if (fromOnboarding) clearOnboardingSignupInProgress();
    navigation.navigate('OnboardingLoading');
  };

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
            proceedAfterVerification();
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
        proceedAfterVerification();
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
          <ArrowLeft size={20} color={colors.paper} weight="regular" />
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
            <ActivityIndicator color={colors.sea} />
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
    marginBottom: 10,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 16,
    lineHeight: 24,
    color: colors.paper,
    marginBottom: 32,
  },
  emailText: { fontFamily: Archivo.SemiBold, color: colors.paper },

  errorBox: {
    backgroundColor: colors.notificationDangerSurface,
    borderRadius: colors.radius,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: colors.notificationDanger, fontFamily: Archivo.Regular, fontSize: 14 },

  otpRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  otpBox: {
    flex: 1,
    height: 50,
    minWidth: 0,
    backgroundColor: colors.sea,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.cloud,
    fontFamily: Archivo.Medium,
    fontSize: 22,
    color: colors.paper,
    textAlign: 'center',
  },
  otpBoxFilled: {
    borderColor: colors.paper,
  },

  resendRow: { marginBottom: 12 },
  resendLabel: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper },
  resendTimer: { fontFamily: Archivo.Regular, color: colors.paper },
  resendActive: { fontFamily: Archivo.SemiBold, color: colors.paper },

  spacer: { flex: 1 },

  verifyButton: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  disabled: { opacity: 0.55 },
  verifyText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },

  backLink: { alignItems: 'center', paddingVertical: 4 },
  backLinkText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.paper },
});

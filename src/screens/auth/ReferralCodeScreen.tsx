import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { validateReferralCode, clearReferralCode } from '../../store/slices/referralSlice';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import type { ReferralCodeScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

export default function ReferralCodeScreen({ navigation }: ReferralCodeScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [input, setInput] = useState('');
  const validateLoading = useAppSelector(s => s.referral.validateLoading);
  const validateError = useAppSelector(s => s.referral.validateError);
  const confirmedPartner = useAppSelector(s => s.referral.partnerName);

  const { stepCompleted, stepSkipped } = useOnboardingStepTracking(
    'referral', 'referral_code', 0, 1,
    'Q1: Have a referral code?', navigation,
  );

  const handleContinue = async () => {
    const code = input.trim();
    if (!code) { stepCompleted(); navigation.navigate('Paywall'); return; }
    const res = await dispatch(validateReferralCode(code));
    if ((res as any).meta?.requestStatus === 'rejected') return;
    stepCompleted();
    navigation.navigate('Paywall');
  };

  const handleSkip = () => {
    stepSkipped();
    dispatch(clearReferralCode());
    navigation.navigate('Paywall');
  };

  const onChangeInput = (text: string) => {
    setInput(text);
    if (validateError || confirmedPartner) dispatch(clearReferralCode());
  };

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <KeyboardAvoidingView style={styles.kav} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.content, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.body}>
            <Text style={styles.eyebrow}>ONE LAST THING</Text>
            <Text style={styles.heading}>Have a referral code?</Text>
            <Text style={styles.subtitle}>
              If someone sent you here, enter their code below. Otherwise, just continue.
            </Text>

            <View style={styles.fieldBlock}>
              <TextInput
                style={styles.underlineInput}
                placeholder="Referral code"
                placeholderTextColor={colors.muted}
                value={input}
                onChangeText={onChangeInput}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="done"
                editable={!validateLoading}
                onSubmitEditing={handleContinue}
              />
              <View style={styles.underline} />
              {validateError ? (
                <Text style={styles.errorText}>{validateError}</Text>
              ) : confirmedPartner ? (
                <Text style={styles.successText}>Code applied — {confirmedPartner}</Text>
              ) : null}
            </View>
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.primaryBtn, validateLoading && { opacity: 0.6 }]}
              onPress={handleContinue}
              disabled={validateLoading}
              activeOpacity={0.85}
            >
              {validateLoading
                ? <ActivityIndicator color={colors.sea} />
                : <Text style={styles.primaryBtnText}>Continue</Text>}
            </TouchableOpacity>
            {!!input.trim() && (
              <TouchableOpacity onPress={handleSkip} disabled={validateLoading} activeOpacity={0.7} style={styles.skipBtn}>
                <Text style={styles.skipText}>Skip</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.3 },
  kav: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 16, justifyContent: 'space-between' },

  body: { flex: 1, justifyContent: 'center' },
  eyebrow: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    letterSpacing: 2.5,
    color: colors.frostText,
    marginBottom: 14,
  },
  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 28,
    color: colors.paper,
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.cloud,
    marginBottom: 32,
  },

  fieldBlock: { gap: 4 },
  underlineInput: {
    fontFamily: Archivo.Medium,
    fontSize: 20,
    color: colors.paper,
    paddingVertical: 8,
    letterSpacing: 1,
  },
  underline: {
    height: 1,
    backgroundColor: colors.glassBorder,
    marginBottom: 10,
  },
  errorText: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.notificationDanger },
  successText: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.success },

  footer: { gap: 8 },
  primaryBtn: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },
  skipBtn: { alignItems: 'center', paddingVertical: 10 },
  skipText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.frostText },
});

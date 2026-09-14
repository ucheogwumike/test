import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { validateReferralCode, clearReferralCode } from '../../store/slices/referralSlice';
import type { ReferralCodeScreenProps } from '../../types/navigation';

export default function ReferralCodeScreen({ navigation }: ReferralCodeScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [input, setInput] = useState('');
  const validateLoading = useAppSelector(s => s.referral.validateLoading);
  const validateError = useAppSelector(s => s.referral.validateError);
  const confirmedPartner = useAppSelector(s => s.referral.partnerName);

  const handleContinue = async () => {
    const code = input.trim();
    if (!code) { navigation.navigate('Paywall'); return; }
    const res = await dispatch(validateReferralCode(code));
    if ((res as any).meta?.requestStatus === 'rejected') return;
    navigation.navigate('Paywall');
  };

  const handleSkip = () => {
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
                placeholderTextColor="rgba(255,255,255,0.4)"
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
                ? <ActivityIndicator color="#1b3f6a" />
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
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4, 12, 28, 0.55)' },
  kav: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 22, justifyContent: 'space-between' },

  body: { flex: 1, justifyContent: 'center' },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 2.5,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: 14,
  },
  heading: {
    fontSize: 30,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.5,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.72)',
    marginBottom: 32,
  },

  fieldBlock: { gap: 4 },
  underlineInput: {
    fontSize: 20,
    color: '#ffffff',
    paddingVertical: 8,
    letterSpacing: 1,
  },
  underline: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginBottom: 10,
  },
  errorText: { fontSize: 13, color: '#ff8a80' },
  successText: { fontSize: 13, color: '#8ee6a8' },

  footer: { gap: 8 },
  primaryBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 17, fontWeight: '600', color: '#1b3f6a' },
  skipBtn: { alignItems: 'center', paddingVertical: 10 },
  skipText: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.5)' },
});

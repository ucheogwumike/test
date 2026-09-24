import React, { useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { seedWelcomeMessage } from '../../store/slices/intelligenceSlice';
import { intelligenceApi } from '../../api/intelligence';
import { setOnboardingWizardData } from '../../store/onboardingWizardData';
import type { OnboardingLoadingScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

function energyDescriptor(level: number) {
  if (level <= 33) return 'low';
  if (level <= 66) return 'moderate';
  return 'strong';
}

function buildSummary(preferredName: string, energyLevel: number, sleepState: string, heaviestOn: string[]) {
  const sleepThin = sleepState === 'poor' || sleepState === 'barely';
  const topWeight = heaviestOn[0]?.toLowerCase();

  const parts: string[] = [`Your energy is ${energyDescriptor(energyLevel)}.`];
  if (sleepThin && topWeight) parts.push(`Sleep has been thin and ${topWeight} is carrying the most weight for you right now.`);
  else if (sleepThin)         parts.push(`Sleep has been thin lately.`);
  else if (topWeight)         parts.push(`${topWeight[0].toUpperCase()}${topWeight.slice(1)} is carrying the most weight for you right now.`);

  return parts.join(' ');
}

export default function OnboardingLoadingScreen({ navigation, route }: OnboardingLoadingScreenProps) {
  const { preferredName, profession, currentState, energyLevel, sleepState, heaviestOn, hardestHours } = route.params;
  const dispatch = useAppDispatch();
  const insets   = useSafeAreaInsets();

  // PostOnboardingWizardScreen now runs after the paywall rather than right
  // here, so its recap data is stashed for later instead of passed forward
  // through ReferralCode/Paywall (which don't otherwise need it).
  useEffect(() => {
    setOnboardingWizardData({ preferredName, profession, currentState, energyLevel });
  }, []);

  const authState = useAppSelector(s => s.auth);
  const pendingUser = authState.pendingAuth?.user ?? authState.user;
  const userId = pendingUser?.user_id ?? '';

  // ── Entrance fade ──────────────────────────────────────────────────────────

  const containerOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(containerOpacity, {
      toValue: 1, duration: 900,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, []);

  // ── Kick off AI priming request as soon as the screen mounts ────────────────
  // Fire-and-forget: the welcome message just needs to land before the user
  // reaches the home screen, which is now several screens away (paywall flow).

  useEffect(() => {
    // "[System] " tag keeps this internal priming turn out of the user-facing
    // chat history — see HistoryTab's isSystemQuery()/SYSTEM_QUERY_PATTERN.
    const prompt =
      `[System] The user has just finished setting up their Reviel profile. ` +
      `Their preferred name is "${preferredName}", they are currently feeling "${currentState}", ` +
      `their energy level is ${energyLevel} out of 100, and they slept "${sleepState}". ` +
      `Write a warm, brief personalised first message from Reviel greeting them by their preferred name, ` +
      `gently acknowledging how they feel right now. Keep it to 2-3 sentences. ` +
      `Be caring and present — no lists, no headers, no sign-off.`;

    intelligenceApi.sendMessage(prompt, userId)
      .then(({ data }) => { dispatch(seedWelcomeMessage(data)); })
      .catch((err) => { console.warn('[OnboardingLoading] AI priming request failed:', err); });
  }, []);

  const handleStart = useCallback(() => {
    navigation.navigate('ReferralCode');
  }, [navigation]);

  // ── Render ─────────────────────────────────────────────────────────────────

  const summary = buildSummary(preferredName, energyLevel, sleepState, heaviestOn);

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <Animated.View
        style={[
          styles.content,
          { opacity: containerOpacity, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <Text style={styles.screenLabel}>Patterns</Text>

        <View style={styles.body}>
          <View style={styles.summaryCard}>
            <Text style={styles.eyebrow}>YOUR PATTERNS</Text>
            <Text style={styles.summaryText}>
              That's everything, {preferredName}. Here's what I already see: {summary} Your Patterns page is
              ready, and when you need a real person, they're one tap away. Let's begin.
            </Text>
          </View>

          <Text style={styles.insightsLabel}>YOUR INSIGHTS</Text>

          <View style={styles.insightGrid}>
            <InsightCard label="Starting State" value={currentState || '—'} />
            <InsightCard label="Your Energy" value={String(energyLevel)} />
            <InsightCard label="How you slept" value={capitalize(sleepState) || '—'} />
            <InsightCard label="What weighs on you" value={heaviestOn[0] ?? '—'} />
            <InsightCard label="Hardest hours" value={hardestHours || '—'} wide />
          </View>
        </View>

        <TouchableOpacity style={styles.startBtn} onPress={handleStart} activeOpacity={0.85}>
          <Text style={styles.startBtnText}>Start with Reviel</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

function capitalize(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function InsightCard({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={[styles.insightCard, wide && styles.insightCardWide]}>
      <View style={styles.insightDot} />
      <Text style={styles.insightLabel}>{label}</Text>
      <Text style={styles.insightValue}>{value}</Text>
    </View>
  );
}

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.45 },
  content: {
    flex: 1,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
  },
  screenLabel: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
    marginBottom: 20,
  },

  body: { flex: 1 },
  summaryCard: {
    backgroundColor: CARD,
    borderWidth: 0.5,
    borderColor: CARD_B,
    borderRadius: 8,
    padding: 16,
  },
  eyebrow: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 2,
    color: colors.frostText,
    marginBottom: 10,
  },
  summaryText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.cloud,
  },
  insightsLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.5,
    color: colors.frostText,
    marginTop: 22,
    marginBottom: 12,
  },

  insightGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  insightCard: {
    width: '48.5%',
    backgroundColor: CARD,
    borderWidth: 0.5,
    borderColor: CARD_B,
    borderRadius: 10,
    padding: 16,
    gap: 6,
  },
  insightCardWide: { width: '100%' },
  insightDot: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: colors.frostText,
  },
  insightLabel: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText },
  insightValue: { fontFamily: CanelaText.Medium, fontSize: 19, color: colors.paper },

  startBtn: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  startBtnText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },
});

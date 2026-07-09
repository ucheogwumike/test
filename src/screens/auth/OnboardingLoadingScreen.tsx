import React, { useEffect, useRef, useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { confirmAuth, markSetupComplete } from '../../store/slices/authSlice';
import { seedWelcomeMessage } from '../../store/slices/intelligenceSlice';
import { intelligenceApi } from '../../api/intelligence';
import type { OnboardingLoadingScreenProps } from '../../types/navigation';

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

export default function OnboardingLoadingScreen({ route }: OnboardingLoadingScreenProps) {
  const { preferredName, currentState, energyLevel, sleepState, heaviestOn, hardestHours } = route.params;
  const dispatch = useAppDispatch();
  const insets   = useSafeAreaInsets();

  const authState = useAppSelector(s => s.auth);
  const pendingUser = authState.pendingAuth?.user ?? authState.user;
  const userId = pendingUser?.user_id ?? '';

  const [isFinishing, setIsFinishing] = useState(false);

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

  const primingPromise = useRef<Promise<void> | null>(null);

  const startPriming = useCallback(() => {
    const prompt =
      `The user has just finished setting up their Reviel profile. ` +
      `Their preferred name is "${preferredName}", they are currently feeling "${currentState}", ` +
      `their energy level is ${energyLevel} out of 100, and they slept "${sleepState}". ` +
      `Write a warm, brief personalised first message from Reviel greeting them by their preferred name, ` +
      `gently acknowledging how they feel right now. Keep it to 2-3 sentences. ` +
      `Be caring and present — no lists, no headers, no sign-off.`;

    return intelligenceApi.sendMessage(prompt, userId)
      .then(({ data }) => { dispatch(seedWelcomeMessage(data)); })
      .catch((err) => { console.warn('[OnboardingLoading] AI priming request failed:', err); });
  }, [userId, preferredName, currentState, energyLevel, sleepState, dispatch]);

  useEffect(() => {
    primingPromise.current = startPriming();
  }, []);

  // ── Finish onboarding ────────────────────────────────────────────────────────

  const handleStart = useCallback(async () => {
    setIsFinishing(true);

    const timeout = new Promise<void>(resolve => setTimeout(resolve, 15000));
    await Promise.race([primingPromise.current ?? Promise.resolve(), timeout]);

    dispatch(confirmAuth());
    dispatch(markSetupComplete());
  }, [dispatch]);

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
          <Text style={styles.eyebrow}>THAT'S EVERYTHING</Text>
          <Text style={styles.heading}>Here's what I see, {preferredName}</Text>
          <Text style={styles.summary}>{summary}</Text>
          <Text style={styles.summary}>
            Your patterns page is ready - and when you need a real person, they're one tap away.
          </Text>

          <Text style={styles.insightsLabel}>YOUR INSIGHTS</Text>

          <View style={styles.insightGrid}>
            <InsightCard label="Starting State" value={currentState || '—'} />
            <InsightCard label="Your Energy" value={String(energyLevel)} />
            <InsightCard label="How you slept" value={capitalize(sleepState) || '—'} />
            <InsightCard label="What weighs on you" value={heaviestOn[0] ?? '—'} />
            <InsightCard label="Hardest hours" value={hardestHours || '—'} wide />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.startBtn, isFinishing && { opacity: 0.6 }]}
          onPress={handleStart}
          disabled={isFinishing}
          activeOpacity={0.85}
        >
          {isFinishing
            ? <ActivityIndicator color="#1b3f6a" />
            : <Text style={styles.startBtnText}>Start with Reviel</Text>}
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

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4, 12, 28, 0.55)' },
  content: {
    flex: 1,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
  },
  screenLabel: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 20,
  },

  body: { flex: 1 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: 10,
  },
  heading: {
    fontSize: 34,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 40,
    letterSpacing: -0.5,
    marginBottom: 16,
  },
  summary: {
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.72)',
    marginBottom: 10,
  },
  insightsLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 22,
    marginBottom: 12,
  },

  insightGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  insightCard: {
    width: '47%',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },
  insightCardWide: { width: '100%' },
  insightDot: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  insightLabel: { fontSize: 13, color: 'rgba(255,255,255,0.6)' },
  insightValue: { fontSize: 19, fontWeight: '700', color: '#ffffff' },

  startBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 20,
  },
  startBtnText: { fontSize: 17, fontWeight: '600', color: '#1b3f6a' },
});

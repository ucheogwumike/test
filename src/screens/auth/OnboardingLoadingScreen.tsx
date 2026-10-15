import React, { useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { seedWelcomeMessage } from '../../store/slices/intelligenceSlice';
import { intelligenceApi } from '../../api/intelligence';
import type { OnboardingLoadingScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

// Transition screen shown right after OnboardingChatScreen's nine reflective
// questions — recaps the reflection it just generated while an AI priming
// message is sent in the background (consumed by HomeScreen once the person
// actually reaches it, several screens later). Name/profession and the rest
// of the registration-stat questionnaire happen next (PostOnboardingChatScreen,
// before the paywall), so there's no personalized insight data to show here
// yet — just what was just reflected back to them.

export default function OnboardingLoadingScreen({ navigation, route }: OnboardingLoadingScreenProps) {
  const { headline, reflection } = route.params;
  const dispatch = useAppDispatch();
  const insets   = useSafeAreaInsets();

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
  // We don't know their name yet (collected post-paywall), so this leans on
  // what was just reflected back to them instead.

  useEffect(() => {
    // "[System] " tag keeps this internal priming turn out of the user-facing
    // chat history — see HistoryTab's isSystemQuery()/SYSTEM_QUERY_PATTERN.
    const prompt =
      `[System] The user has just finished a short reflective check-in. Here's what was ` +
      `reflected back to them: "${headline} ${reflection}". Write a warm, brief personalised ` +
      `first message from Reviel acknowledging this, without using their name (not known yet). ` +
      `Keep it to 2-3 sentences. Be caring and present — no lists, no headers, no sign-off.`;

    intelligenceApi.sendMessage(prompt, userId)
      .then(({ data }) => { dispatch(seedWelcomeMessage(data)); })
      .catch((err) => { console.warn('[OnboardingLoading] AI priming request failed:', err); });
  }, []);

  const handleStart = useCallback(() => {
    navigation.navigate('PostOnboardingChat');
  }, [navigation]);

  // ── Render ─────────────────────────────────────────────────────────────────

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
            <Text style={styles.eyebrow}>YOUR FIRST REFLECTION</Text>
            <Text style={styles.summaryHeadline}>{headline}</Text>
            <Text style={styles.summaryText}>{reflection}</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.startBtn} onPress={handleStart} activeOpacity={0.85}>
          <Text style={styles.startBtnText}>Start with Reviel</Text>
        </TouchableOpacity>
      </Animated.View>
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

  body: { flex: 1, justifyContent: 'center' },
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
  summaryHeadline: {
    fontFamily: CanelaText.Medium,
    fontSize: 20,
    color: colors.paper,
    lineHeight: 26,
    marginBottom: 10,
  },
  summaryText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.cloud,
  },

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

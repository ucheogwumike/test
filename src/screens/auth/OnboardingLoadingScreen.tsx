import React, { useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clock, MoonStars, WaveSine } from 'phosphor-react-native';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { seedWelcomeMessage } from '../../store/slices/intelligenceSlice';
import { intelligenceApi } from '../../api/intelligence';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import type { OnboardingLoadingScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

// Transition screen shown right after Part One (OnboardingChatScreen) —
// "Part One complete, now let's learn your week" framing, while an AI
// priming message is sent in the background using the reflection Part One
// just generated (consumed by HomeScreen once the person actually reaches
// it, several screens later). Name/profession and the rest of the practical
// questionnaire happen next (Part Two, PostOnboardingChatScreen).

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
  // We don't know their name yet here (collected in Part One, not surfaced on
  // this screen), so this leans on what was just reflected back to them.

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
        <View style={styles.body}>
          <View style={styles.quoteBubble}>
            <Text style={styles.quoteText}>&ldquo;I have what I need to begin.&rdquo;</Text>
          </View>

          <View style={styles.chip}>
            <Text style={styles.chipText}>PART ONE COMPLETE</Text>
          </View>

          <Text style={styles.upNext}>UP NEXT · PART TWO</Text>
          <Text style={styles.headline}>Now I need to{'\n'}know your week.</Text>
          <Text style={styles.bodyText}>
            The next part is practical. Where your time goes, how you sleep, when the hard hours land.
          </Text>

          <View style={styles.iconRow}>
            <View style={styles.iconItem}>
              <Clock size={22} color={colors.sand} weight="regular" />
              <Text style={styles.iconLabel}>Your time</Text>
            </View>
            <View style={styles.iconDivider} />
            <View style={styles.iconItem}>
              <MoonStars size={22} color={colors.sand} weight="regular" />
              <Text style={styles.iconLabel}>Your sleep</Text>
            </View>
            <View style={styles.iconDivider} />
            <View style={styles.iconItem}>
              <WaveSine size={22} color={colors.sand} weight="regular" />
              <Text style={styles.iconLabel}>Your rhythm</Text>
            </View>
          </View>

          <Text style={styles.bodyText}>
            It's how I learn to reach you at the right moment, instead of a generic one.
          </Text>
          <Text style={styles.smallText}>
            Five more questions. You can skip any of them and come back later.
          </Text>
        </View>

        <View style={{ gap: 14 }}>
          <TouchableOpacity style={styles.startBtn} onPress={handleStart} activeOpacity={0.85}>
            <Text style={styles.startBtnText}>Begin Part Two</Text>
          </TouchableOpacity>
          <NeedHelpButton onPress={() => navigation.navigate('Help')} />
        </View>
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

  body: { flex: 1, justifyContent: 'center' },

  quoteBubble: {
    backgroundColor: CARD,
    borderWidth: 0.5,
    borderColor: CARD_B,
    borderRadius: 8,
    padding: 16,
    marginBottom: 22,
  },
  quoteText: {
    fontFamily: CanelaText.RegularItalic,
    fontSize: 14,
    lineHeight: 21,
    color: colors.cloud,
  },

  chip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.sand,
    borderRadius: 100,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 18,
  },
  chipText: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: colors.sand,
  },

  upNext: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: colors.frostText,
    marginBottom: 10,
  },
  headline: {
    fontFamily: CanelaText.Bold,
    fontSize: 32,
    lineHeight: 38,
    color: colors.paper,
    letterSpacing: -0.3,
    marginBottom: 16,
  },
  bodyText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.cloud,
    marginBottom: 20,
  },
  smallText: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.frostText,
  },

  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
    borderRadius: 14,
    paddingVertical: 18,
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  iconItem: { flex: 1, alignItems: 'center', gap: 8 },
  iconDivider: { width: 0.5, height: 36, backgroundColor: CARD_B },
  iconLabel: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },

  startBtn: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBtnText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },
});

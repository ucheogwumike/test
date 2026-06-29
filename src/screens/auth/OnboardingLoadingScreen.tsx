import React, { useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { confirmAuth, markSetupComplete } from '../../store/slices/authSlice';
import { seedWelcomeMessage } from '../../store/slices/intelligenceSlice';
import { intelligenceApi } from '../../api/intelligence';
import BroadcastingOrb from '../../components/BroadcastingOrb';
import type { OnboardingLoadingScreenProps } from '../../types/navigation';

export default function OnboardingLoadingScreen({ route }: OnboardingLoadingScreenProps) {
  const { preferredName, currentState, energyLevel, sleepState } = route.params;
  const dispatch = useAppDispatch();
  const insets   = useSafeAreaInsets();

  const authState = useAppSelector(s => s.auth);
  const pendingUser = authState.pendingAuth?.user ?? authState.user;
  const userId = pendingUser?.user_id ?? '';

  console.log('[OnboardingLoading] auth state on mount — token:', !!authState.token, '| pendingAuth:', !!authState.pendingAuth, '| user:', authState.user?.user_id ?? null, '| setupComplete:', authState.setupComplete);

  // ── Entrance fade ──────────────────────────────────────────────────────────

  const containerOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(containerOpacity, {
      toValue: 1, duration: 1100,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, []);

  // ── Rotating messages (slow cross-fade) ───────────────────────────────────

  const msg1Opacity = useRef(new Animated.Value(1)).current;
  const msg2Opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const crossfade = (toA: number, toB: number) =>
      Animated.parallel([
        Animated.timing(msg1Opacity, { toValue: toA, duration: 1300, delay: 2800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(msg2Opacity, { toValue: toB, duration: 1300, delay: 2800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]);

    const loop = () => {
      Animated.sequence([crossfade(0, 1), crossfade(1, 0)])
        .start(({ finished }) => { if (finished) loop(); });
    };
    loop();

    return () => {
      msg1Opacity.stopAnimation();
      msg2Opacity.stopAnimation();
    };
  }, []);

  // ── Intelligence request ───────────────────────────────────────────────────

  const finish = useCallback(async () => {
    console.log('[OnboardingLoading] finish() started — userId:', userId || '(empty)');

    const prompt =
      `The user has just finished setting up their Reviel profile. ` +
      `Their preferred name is "${preferredName}", they are currently feeling "${currentState}", ` +
      `their energy level is ${energyLevel} out of 100, and they slept "${sleepState}". ` +
      `Write a warm, brief personalised first message from Reviel greeting them by their preferred name, ` +
      `gently acknowledging how they feel right now. Keep it to 2-3 sentences. ` +
      `Be caring and present — no lists, no headers, no sign-off.`;

    let timedOut = false;
    const timeout = new Promise<void>(resolve => setTimeout(() => {
      timedOut = true;
      console.log('[OnboardingLoading] AI request timed out after 35s — proceeding');
      resolve();
    }, 35000));

    try {
      console.log('[OnboardingLoading] Sending intelligence request…');
      await Promise.race([
        intelligenceApi.sendMessage(prompt, userId).then(({ data }) => {
          if (!timedOut) console.log('[OnboardingLoading] AI response received in time');
          else console.log('[OnboardingLoading] AI response arrived after timeout — welcome message still seeded');
          dispatch(seedWelcomeMessage(data));
        }),
        timeout,
      ]);
    } catch (err) {
      console.warn('[OnboardingLoading] AI request failed:', err);
    }

    console.log('[OnboardingLoading] Dispatching confirmAuth + markSetupComplete');
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
    console.log('[OnboardingLoading] Done — navigation should switch to App');
  }, [userId, preferredName, currentState, energyLevel, sleepState, dispatch]);

  useEffect(() => {
    finish();
  }, []);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <Animated.View
        style={[
          styles.center,
          { opacity: containerOpacity, paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <BroadcastingOrb orbSize={20} maxScale={5.8} duration={3200} />

        <View style={styles.messagesWrap}>
          <Animated.Text style={[styles.message, { opacity: msg1Opacity }]}>
            Hey {preferredName}, you{"'"}re almost there
          </Animated.Text>
          <Animated.Text style={[styles.message, styles.messageOverlay, { opacity: msg2Opacity }]}>
            Setting up your experience
          </Animated.Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.6)',
  },
  center: {
    alignItems: 'center',
    gap: 44,
  },
  messagesWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
  },
  message: {
    fontSize: 17,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    fontWeight: '300',
    letterSpacing: 0.3,
  },
  messageOverlay: {
    position: 'absolute',
  },
});

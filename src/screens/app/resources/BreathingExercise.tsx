import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated,
} from 'react-native';
import { CaretLeft, Waves, Play, Pause } from 'phosphor-react-native';
import { useResponsive } from '../../../hooks/useResponsive';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const INHALE_MS = 6000;
const EXHALE_MS = 6000;
const OUTER_SIZE = { phone: 220, tablet: 340 };
const INNER_RATIO = 148 / 220;

interface Props {
  onBack: () => void;
  initialDuration?: number; // seconds: 30 or 60
}

type ExerciseScreen = 'intro' | 'active';

export default function BreathingExercise({ onBack, initialDuration }: Props) {
  const { isTablet } = useResponsive();
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const outerSize = isTablet ? OUTER_SIZE.tablet : OUTER_SIZE.phone;
  const innerSize = outerSize * INNER_RATIO;
  const [screen, setScreen] = useState<ExerciseScreen>('intro');
  const [phase, setPhase] = useState<'inhale' | 'exhale'>('inhale');
  const [paused, setPaused] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(
    initialDuration ?? null,
  );

  const scaleAnim = useRef(new Animated.Value(1.0)).current;
  const glowAnim  = useRef(new Animated.Value(0.35)).current;
  const animRef   = useRef<Animated.CompositeAnimation | null>(null);
  const isRunRef  = useRef(false);
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const logCompletion = useCallback(() => {
    dispatch(logFunctionUsage({
      functions: 'breathingExercise',
      domain: 'breathing',
      payload: { duration: initialDuration ?? null },
      user_id: user?.user_id ?? 'anonymous',
    }));
  }, [dispatch, user, initialDuration]);

  useEffect(() => {
    return () => {
      isRunRef.current = false;
      animRef.current?.stop();
      clearTimer();
    };
  }, [clearTimer]);

  useEffect(() => {
    if (countdown !== 0) return;
    isRunRef.current = false;
    animRef.current?.stop();
    clearTimer();
    logCompletion();
    onBack();
  }, [countdown, onBack, clearTimer, logCompletion]);

  const startCountdown = useCallback((from: number) => {
    clearTimer();
    setCountdown(from);
    timerRef.current = setInterval(() => {
      setCountdown(c => {
        if (c === null || c <= 1) { clearTimer(); return 0; }
        return c - 1;
      });
    }, 1000);
  }, [clearTimer]);

  const runPhase = (p: 'inhale' | 'exhale') => {
    setPhase(p);
    const toScale = p === 'inhale' ? 1.42 : 1.0;
    const toGlow  = p === 'inhale' ? 0.75 : 0.35;
    const dur     = p === 'inhale' ? INHALE_MS : EXHALE_MS;

    const anim = Animated.parallel([
      Animated.timing(scaleAnim, { toValue: toScale, duration: dur, useNativeDriver: true }),
      Animated.timing(glowAnim,  { toValue: toGlow,  duration: dur, useNativeDriver: true }),
    ]);
    animRef.current = anim;
    anim.start(({ finished }) => {
      if (finished && isRunRef.current) {
        runPhase(p === 'inhale' ? 'exhale' : 'inhale');
      }
    });
  };

  const handleBegin = () => {
    isRunRef.current = true;
    scaleAnim.setValue(1.0);
    glowAnim.setValue(0.35);
    setScreen('active');
    setPaused(false);
    runPhase('inhale');
    if (initialDuration) startCountdown(initialDuration);
  };

  const handlePause = () => {
    isRunRef.current = false;
    animRef.current?.stop();
    setPaused(true);
    clearTimer();
  };

  const handleResume = () => {
    isRunRef.current = true;
    scaleAnim.setValue(1.0);
    glowAnim.setValue(0.35);
    setPaused(false);
    runPhase('inhale');
    if (initialDuration && countdown !== null && countdown > 0) {
      timerRef.current = setInterval(() => {
        setCountdown(c => {
          if (c === null || c <= 1) { clearTimer(); return 0; }
          return c - 1;
        });
      }, 1000);
    }
  };

  const handleDone = () => {
    isRunRef.current = false;
    animRef.current?.stop();
    clearTimer();
    logCompletion();
    onBack();
  };

  if (screen === 'intro') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
            <CaretLeft size={20} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Breathing Exercises</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.introScroll}>
          <View style={styles.glassHero}>
            <View style={styles.practiceIconLarge}>
              <Waves size={34} color={colors.paper} weight="regular" />
            </View>
            <Text style={styles.introHeading}>
              {initialDuration
                ? `${initialDuration}-second breathing session`
                : `Take a moment to slow down`}
            </Text>
            <View style={styles.stepList}>
              {[
                'Breathe in for 6 seconds',
                'Exhale slowly, gently',
                ...(initialDuration ? [`Session ends after ${initialDuration} seconds`] : []),
              ].map((step, index) => (
                <View key={step} style={styles.stepRow}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberLabel}>{index + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </View>
            <TouchableOpacity style={styles.beginBtn} onPress={handleBegin} activeOpacity={0.85}>
              <Text style={styles.beginBtnText}>Begin</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={onBack} activeOpacity={0.7} style={styles.skipWrap}>
            <Text style={styles.skipText}>Skip for now</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleDone} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Breathing Exercises</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.activeBody}>
        <View style={[styles.circleWrap, { width: outerSize, height: outerSize }]}>
          {/* Static outer ring */}
          <View style={[styles.outerRing, { width: outerSize, height: outerSize, borderRadius: outerSize / 2 }]} />
          {/* Animated inner fill */}
          <Animated.View
            style={[
              styles.innerCircle,
              { width: innerSize, height: innerSize, borderRadius: innerSize / 2 },
              { transform: [{ scale: scaleAnim }], opacity: glowAnim },
            ]}
          />
        </View>
        <Text style={styles.phaseLabel}>
          {paused
            ? 'Paused'
            : phase === 'inhale'
              ? 'Breathe in...'
              : 'Breathe out...'}
        </Text>
        {initialDuration && countdown !== null ? (
          <Text style={styles.countdownLabel}>{countdown}s</Text>
        ) : null}
      </View>

      <View style={styles.activeActions}>
        <TouchableOpacity
          style={styles.controlBtn}
          onPress={paused ? handleResume : handlePause}
          activeOpacity={0.8}
        >
          {paused ? (
            <Play size={20} color={colors.paper} weight="fill" />
          ) : (
            <Pause size={20} color={colors.paper} weight="fill" />
          )}
          <Text style={styles.controlBtnText}>{paused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.controlBtn, styles.doneBtn]}
          onPress={handleDone}
          activeOpacity={0.8}
        >
          <Text style={styles.doneBtnText}>Done</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 17,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  headerSpacer: {
    width: 38,
  },

  // ── Intro ─────────────────────────────────────────────────────────────────────
  introScroll: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    gap: 18,
  },
  glassHero: {
    minHeight: 380,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  practiceIconLarge: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sea,
    marginBottom: 18,
  },
  introHeading: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    lineHeight: 29,
    color: colors.paper,
    textAlign: 'center',
    maxWidth: 300,
  },
  stepList: {
    alignSelf: 'stretch',
    gap: 17,
    marginTop: 29,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  stepNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.seaDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 13,
    color: colors.paper,
  },
  stepText: {
    fontFamily: Archivo.Regular,
    fontSize: 16,
    color: colors.paper,
  },
  beginBtn: {
    alignSelf: 'stretch',
    height: 49,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  beginBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
  skipWrap: {
    alignItems: 'center',
  },
  skipText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.frostText,
  },

  // ── Active ────────────────────────────────────────────────────────────────────
  activeBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 36,
  },
  circleWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: colors.glassBorder,
  },
  innerCircle: {
    backgroundColor: colors.glassStrong,
    borderWidth: 1.5,
    borderColor: colors.paper,
  },
  phaseLabel: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
    letterSpacing: 0.4,
  },
  countdownLabel: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.frostText,
    letterSpacing: 0.3,
  },
  activeActions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 24,
    paddingBottom: 36,
  },
  controlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 49,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
  },
  controlBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
  doneBtn: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  doneBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.sea,
  },
});

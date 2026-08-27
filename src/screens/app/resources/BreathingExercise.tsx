import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useResponsive } from '../../../hooks/useResponsive';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';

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
            <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Breathing Exercises</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.introBody}>
          <View style={styles.introIconWrap}>
            <Ionicons name="flower-outline" size={36} color="rgba(255,255,255,0.5)" />
          </View>
          <Text style={styles.introHeading}>
            {initialDuration
              ? `${initialDuration}-second\nbreathing session`
              : `Take a moment\nto slow down`}
          </Text>
          <View style={styles.bullets}>
            <View style={styles.bulletRow}>
              <View style={styles.dot} />
              <Text style={styles.bulletText}>Breathe in for 6 seconds</Text>
            </View>
            <View style={styles.bulletRow}>
              <View style={styles.dot} />
              <Text style={styles.bulletText}>Exhale slowly, gently</Text>
            </View>
            {initialDuration ? (
              <View style={styles.bulletRow}>
                <View style={styles.dot} />
                <Text style={styles.bulletText}>Session ends after {initialDuration} seconds</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.introActions}>
          <TouchableOpacity style={styles.beginBtn} onPress={handleBegin} activeOpacity={0.85}>
            <Text style={styles.beginBtnText}>Begin</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onBack} activeOpacity={0.7}>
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
          <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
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
          <Ionicons
            name={paused ? 'play' : 'pause'}
            size={20}
            color="rgba(255,255,255,0.9)"
          />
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
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    letterSpacing: 0.2,
  },
  headerSpacer: {
    width: 38,
  },

  // ── Intro ─────────────────────────────────────────────────────────────────────
  introBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 26,
  },
  introIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  introHeading: {
    fontSize: 26,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    lineHeight: 36,
  },
  bullets: {
    alignSelf: 'stretch',
    gap: 12,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  bulletText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '500',
  },
  introActions: {
    paddingHorizontal: 24,
    paddingBottom: 36,
    gap: 18,
    alignItems: 'center',
  },
  beginBtn: {
    alignSelf: 'stretch',
    paddingVertical: 16,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
  },
  beginBtnText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0a1220',
  },
  skipText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.45)',
    fontWeight: '500',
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
    borderColor: 'rgba(255,255,255,0.2)',
  },
  innerCircle: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  phaseLabel: {
    fontSize: 22,
    fontWeight: '600',
    color: '#fff',
    letterSpacing: 0.4,
  },
  countdownLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.45)',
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
    paddingVertical: 15,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  controlBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.9)',
  },
  doneBtn: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderColor: 'transparent',
  },
  doneBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0a1220',
  },
});

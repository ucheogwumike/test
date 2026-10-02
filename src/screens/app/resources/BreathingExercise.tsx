import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
} from 'react-native';
import { CaretLeft, Waves } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const ROUNDS = 4;
const PHASES = [
  { label: 'Breathe in slowly', seconds: 4, tip: 'Let the breath arrive without forcing it.' },
  { label: 'Hold', seconds: 4, tip: 'Keep only what feels comfortable.' },
  { label: 'Breathe out gently', seconds: 6, tip: 'Let your shoulders soften as you breathe out.' },
];

interface Props {
  onBack: () => void;
}

type Screen = 'intro' | 'active' | 'complete';

export default function BreathingExercise({ onBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);

  const [screen, setScreen] = useState<Screen>('intro');
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [seconds, setSeconds] = useState(PHASES[0].seconds);
  const [round, setRound] = useState(1);
  const complete = round > ROUNDS;

  useEffect(() => {
    if (screen !== 'active' || complete) return;
    const timeout = setTimeout(() => {
      if (seconds > 1) {
        setSeconds(s => s - 1);
        return;
      }
      if (phaseIndex === PHASES.length - 1) {
        const nextRound = round + 1;
        setRound(nextRound);
        if (nextRound > ROUNDS) return;
        setPhaseIndex(0);
        setSeconds(PHASES[0].seconds);
      } else {
        const next = phaseIndex + 1;
        setPhaseIndex(next);
        setSeconds(PHASES[next].seconds);
      }
    }, 1000);
    return () => clearTimeout(timeout);
  }, [screen, complete, phaseIndex, seconds, round]);

  useEffect(() => {
    if (complete && screen === 'active') {
      dispatch(logFunctionUsage({
        functions: 'breathingExercise',
        domain: 'breathing',
        payload: {},
        user_id: user?.user_id ?? 'anonymous',
      }));
      setScreen('complete');
    }
  }, [complete, screen, dispatch, user]);

  const handleBegin = () => {
    setPhaseIndex(0);
    setSeconds(PHASES[0].seconds);
    setRound(1);
    setScreen('active');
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

        <View style={styles.introBody}>
          <View style={styles.glassHero}>
            <View style={styles.iconDisc}>
              <Waves size={34} color={colors.paper} weight="regular" />
            </View>
            <Text style={styles.introHeading}>Take a moment to slow down</Text>
            <Text style={styles.introSub}>Follow the instructions on your screen</Text>
            <View style={styles.stepList}>
              {['Breathe in slowly', 'Hold', 'Breathe out gently', 'Hold'].map((item, i) => (
                <View key={i} style={styles.stepRow}>
                  <View style={styles.stepNum}>
                    <Text style={styles.stepNumLabel}>{i + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{item}</Text>
                </View>
              ))}
            </View>
            <TouchableOpacity style={styles.outlineBtn} onPress={handleBegin} activeOpacity={0.85}>
              <Text style={styles.outlineBtnText}>Begin</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  if (screen === 'complete') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
            <CaretLeft size={20} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Breathing Exercises</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.activeBody}>
          <View style={styles.orbWrap}>
            <View style={[styles.orbRing, { borderColor: colors.paper, opacity: 0.5 }]} />
            <View style={[styles.orbMiddle, { borderColor: colors.paper }]}>
              <View style={[styles.orbCore, { backgroundColor: colors.paper }]} />
            </View>
          </View>
          <Text style={styles.completeHeading}>You made room for a breath.</Text>
          <Text style={styles.phaseTip}>Stay here for as long as you need.</Text>
          <TouchableOpacity style={[styles.outlineBtn, styles.outlineBtnWide]} onPress={onBack} activeOpacity={0.85}>
            <Text style={styles.outlineBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const phase = PHASES[phaseIndex];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Breathing Exercises</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.activeBody}>
        <View style={styles.orbWrap}>
          <View style={[styles.orbRing, { borderColor: colors.paper, opacity: 0.5 }]} />
          <View style={[styles.orbMiddle, { borderColor: colors.paper }]}>
            <View style={[styles.orbCore, { backgroundColor: colors.sand }]} />
          </View>
        </View>

        <Text style={styles.roundEyebrow}>ROUND {round} OF {ROUNDS}</Text>
        <Text style={styles.phaseLabel}>{phase.label}</Text>
        <Text style={[styles.countdown, { color: colors.sand }]}>{seconds}</Text>
        <Text style={styles.phaseTip}>{phase.tip}</Text>

        <TouchableOpacity style={[styles.outlineBtn, styles.outlineBtnWide, { marginTop: 40 }]} onPress={onBack} activeOpacity={0.8}>
          <Text style={styles.outlineBtnText}>Leave exercise</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  headerSpacer: { width: 38 },

  introBody: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  glassHero: {
    minHeight: 460,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  iconDisc: {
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
    maxWidth: 320,
  },
  introSub: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.paper,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 330,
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
  stepNum: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.seaDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.paper,
  },
  stepText: {
    fontFamily: Archivo.Regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.paper,
  },
  outlineBtn: {
    height: 50,
    paddingHorizontal: 24,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    alignSelf: 'stretch',
  },
  outlineBtnWide: {
    alignSelf: 'stretch' as const,
    marginHorizontal: 24,
  },
  outlineBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.paper,
  },

  activeBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  orbWrap: {
    width: 168,
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  orbRing: {
    position: 'absolute',
    width: 154,
    height: 154,
    borderRadius: 77,
    borderWidth: 1,
  },
  orbMiddle: {
    width: 106,
    height: 106,
    borderRadius: 53,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbCore: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  roundEyebrow: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.3,
    color: colors.sand,
    textAlign: 'center',
  },
  phaseLabel: {
    fontFamily: CanelaText.Medium,
    fontSize: 30,
    lineHeight: 38,
    color: colors.paper,
    textAlign: 'center',
    marginTop: 12,
  },
  countdown: {
    fontFamily: CanelaText.Medium,
    fontSize: 56,
    lineHeight: 64,
    marginTop: 9,
  },
  phaseTip: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors.cloud,
    textAlign: 'center',
    maxWidth: 310,
    marginTop: 14,
  },
  completeHeading: {
    fontFamily: CanelaText.Medium,
    fontSize: 30,
    lineHeight: 38,
    color: colors.paper,
    textAlign: 'center',
  },
});

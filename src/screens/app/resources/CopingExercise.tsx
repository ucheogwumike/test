import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, Image, TouchableOpacity, StyleSheet, Text, View,
} from 'react-native';
import { CaretLeft } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import { captureResourceActivityCompleted } from '../../../lib/analytics/posthog';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const CUE_INTERVAL_MS = 5000;

const STEPS = [
  {
    name: 'Neck Rolls',
    posture: 'Stand or Sit Still',
    cues: [
      'Start tall and let both shoulders soften.',
      'Bend your neck gently towards the right.',
      'Return to centre, then let it soften to the left.',
    ],
    image: require('../../../../assets/coping-neck-rolls.png'),
  },
  {
    name: 'Wrist Circles',
    posture: 'Stand or Sit Still',
    cues: [
      'Extend both wrists in front of you.',
      'Make slow circles away from your body.',
      'Reverse the circles and keep your jaw soft.',
    ],
    image: require('../../../../assets/coping-wrist-circles.png'),
  },
  {
    name: 'Side Stretches',
    posture: 'Stand Upright',
    cues: [
      'Stand upright with both feet grounded.',
      'Raise your right arm overhead.',
      'Lean gently to the left, then return to centre.',
    ],
    image: require('../../../../assets/coping-side-stretches.png'),
  },
  {
    name: 'Shoulder Rolls',
    posture: 'Stand or Sit Tall',
    cues: [
      'Let your arms hang comfortably by your sides.',
      'Roll both shoulders up, back, and down.',
      'Repeat slowly, leaving space between each roll.',
    ],
    image: require('../../../../assets/coping-shoulder-rolls.png'),
  },
  {
    name: 'Calf Raises',
    posture: 'Stand Tall',
    cues: [
      'Stand tall and keep a soft bend in your knees.',
      'Lift both heels slowly from the floor.',
      'Lower with control and feel both feet return.',
    ],
    image: require('../../../../assets/coping-calf-raises.png'),
  },
] as const;

interface Props {
  onBack: () => void;
}

export default function CopingExercise({ onBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const [step, setStep] = useState(0);
  const [cueIndex, setCueIndex] = useState(0);
  const cueOpacity = useRef(new Animated.Value(1)).current;
  const cueTimerVersion = useRef(0);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  useEffect(() => {
    const version = cueTimerVersion.current + 1;
    cueTimerVersion.current = version;
    cueOpacity.setValue(0);
    const fadeIn = Animated.timing(cueOpacity, { toValue: 1, duration: 500, useNativeDriver: true });
    fadeIn.start();

    if (cueIndex === current.cues.length - 1) {
      return () => fadeIn.stop();
    }

    const timeout = setTimeout(() => {
      if (cueTimerVersion.current === version) {
        setCueIndex(i => i + 1);
      }
    }, CUE_INTERVAL_MS);

    return () => {
      fadeIn.stop();
      clearTimeout(timeout);
      if (cueTimerVersion.current === version) cueTimerVersion.current += 1;
    };
  }, [cueIndex, cueOpacity, current.cues.length, step]);

  const handleNext = () => {
    if (isLast) {
      dispatch(logFunctionUsage({
        functions: 'copingExercise',
        domain: 'coping',
        payload: {},
        user_id: user?.user_id ?? 'anonymous',
      }));
      captureResourceActivityCompleted('coping');
      onBack();
    } else {
      cueTimerVersion.current += 1;
      setCueIndex(0);
      setStep(s => s + 1);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Coping Exercises</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.stage}>
        <Image
          source={current.image}
          resizeMode="contain"
          style={styles.illustration}
        />
        <Text style={styles.moveName}>{current.name}</Text>
        <Text style={styles.posture}>{current.posture}</Text>

        <Text style={styles.cueCounter}>
          GUIDED STEP {cueIndex + 1} OF {current.cues.length}
        </Text>
        <Animated.Text style={[styles.instruction, { opacity: cueOpacity }]}>
          {current.cues[cueIndex]}
        </Animated.Text>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.nextBtn} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.nextBtnText}>{isLast ? 'Complete' : "I'm ready for the next"}</Text>
          </TouchableOpacity>
          {!isLast && (
            <TouchableOpacity style={styles.endBtn} onPress={onBack} activeOpacity={0.75}>
              <Text style={styles.endBtnText}>End Exercise</Text>
            </TouchableOpacity>
          )}
        </View>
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
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 15,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  headerSpacer: {
    width: 32,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 20,
    paddingHorizontal: 12,
  },
  illustration: {
    width: 158,
    height: 128,
  },
  moveName: {
    fontFamily: CanelaText.Medium,
    fontSize: 16,
    color: colors.paper,
    lineHeight: 22,
    marginTop: 2,
  },
  posture: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
    lineHeight: 20,
    marginTop: 1,
  },
  cueCounter: {
    fontFamily: Archivo.SemiBold,
    fontSize: 10,
    color: colors.sand,
    letterSpacing: 1.1,
    lineHeight: 14,
    marginTop: 78,
    textAlign: 'center',
  },
  instruction: {
    fontFamily: CanelaText.Medium,
    fontSize: 24,
    color: colors.paper,
    lineHeight: 31,
    textAlign: 'center',
    marginTop: 9,
    maxWidth: 320,
  },
  actions: {
    alignSelf: 'stretch',
    marginTop: 'auto',
    gap: 12,
    paddingBottom: 48,
  },
  nextBtn: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  nextBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.ink,
    lineHeight: 20,
  },
  endBtn: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endBtnText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.paper,
    lineHeight: 20,
  },
});

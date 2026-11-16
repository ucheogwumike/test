import React, { useEffect, useRef, useState } from 'react';
import { Animated, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { CaretLeft } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import { captureResourceActivityCompleted } from '../../../lib/analytics/posthog';
import { GROUNDING_PROMPTS } from '../../../constants/regulation';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const FADE_MS = 900;
const PAUSE_MS = 3600;

interface Props {
  onBack: () => void;
}

export default function GroundingExercise({ onBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const fade = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(0);
  const complete = index >= GROUNDING_PROMPTS.length;

  useEffect(() => {
    if (complete) {
      dispatch(logFunctionUsage({
        functions: 'groundingExercise',
        domain: 'grounding',
        payload: {},
        user_id: user?.user_id ?? 'anonymous',
      }));
      captureResourceActivityCompleted('grounding');
      return;
    }
    fade.setValue(0);
    const animation = Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: FADE_MS, useNativeDriver: true }),
      Animated.delay(PAUSE_MS),
      Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
    ]);
    animation.start(({ finished }) => {
      if (finished) setIndex(i => i + 1);
    });
    return () => animation.stop();
  }, [complete, fade, index, dispatch, user]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Grounding Exercises</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.stage}>
        {complete ? (
          <View style={styles.promptBlock}>
            <Text style={styles.completeHeading}>You are here.</Text>
            <Text style={styles.completeSub}>Nothing more is required right now.</Text>
            <TouchableOpacity style={styles.doneBtn} onPress={onBack} activeOpacity={0.85}>
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Animated.View style={[styles.promptBlock, { opacity: fade }]}>
            <Text style={styles.eyebrow}>GROUNDING</Text>
            <Text style={styles.prompt}>{GROUNDING_PROMPTS[index]}</Text>
          </Animated.View>
        )}

        {!complete && (
          <TouchableOpacity style={styles.leaveBtn} onPress={onBack} activeOpacity={0.7}>
            <Text style={styles.leaveBtnText}>Leave exercise</Text>
          </TouchableOpacity>
        )}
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
  stage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  promptBlock: {
    alignItems: 'center',
    gap: 14,
  },
  eyebrow: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.3,
    color: colors.sand,
    textAlign: 'center',
  },
  prompt: {
    fontFamily: CanelaText.Medium,
    fontSize: 26,
    lineHeight: 34,
    color: colors.paper,
    textAlign: 'center',
  },
  completeHeading: {
    fontFamily: CanelaText.Medium,
    fontSize: 30,
    lineHeight: 38,
    color: colors.paper,
    textAlign: 'center',
  },
  completeSub: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors.cloud,
    textAlign: 'center',
    maxWidth: 310,
    marginTop: 4,
  },
  doneBtn: {
    height: 50,
    minWidth: 160,
    paddingHorizontal: 24,
    borderRadius: 25,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 30,
  },
  doneBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.seaDeep,
  },
  leaveBtn: {
    position: 'absolute',
    bottom: 48,
    alignSelf: 'center',
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  leaveBtnText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.paper,
    textDecorationLine: 'underline',
  },
});

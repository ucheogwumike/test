import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet } from 'react-native';
import { CaretLeft, Cube } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import { captureResourceActivityCompleted } from '../../../lib/analytics/posthog';
import { PERSPECTIVE_QUESTIONS, type PerspectiveAnswers } from '../../../constants/regulation';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

interface Props {
  onBack: () => void;
  onComplete?: (answers: PerspectiveAnswers) => void;
}

export default function PerspectiveExercise({ onBack, onComplete }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(['', '', '']);

  const current = PERSPECTIVE_QUESTIONS[step];
  const isLast = step === PERSPECTIVE_QUESTIONS.length - 1;
  const canContinue = answers[step].trim().length > 0;

  const handleAnswerChange = (text: string) => {
    setAnswers(prev => prev.map((a, i) => (i === step ? text : a)));
  };

  const handleContinue = () => {
    if (!canContinue) return;
    if (!isLast) {
      setStep(s => s + 1);
      return;
    }
    const result: PerspectiveAnswers = { q1: answers[0], q2: answers[1], q3: answers[2] };
    dispatch(logFunctionUsage({
      functions: 'perspectiveExercise',
      domain: 'perspective',
      payload: {},
      user_id: user?.user_id ?? 'anonymous',
    }));
    captureResourceActivityCompleted('perspective');
    if (onComplete) onComplete(result);
    else onBack();
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Perspective</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.glassHero}>
          <View style={styles.iconWrap}>
            <Cube size={32} color={colors.paper} weight="regular" />
          </View>
          <Text style={styles.eyebrow}>{current.eyebrow} OF {PERSPECTIVE_QUESTIONS.length}</Text>
          <Text style={styles.heading}>{current.question}</Text>

          <View style={styles.answerCard}>
            <TextInput
              multiline
              value={answers[step]}
              onChangeText={handleAnswerChange}
              placeholder={current.placeholder}
              placeholderTextColor={colors.cloud}
              textAlignVertical="top"
              style={styles.answerInput}
            />
          </View>

          <TouchableOpacity
            style={[styles.actionBtn, !canContinue && styles.actionBtnDisabled]}
            onPress={handleContinue}
            disabled={!canContinue}
            activeOpacity={0.85}
          >
            <Text style={styles.actionBtnText}>{isLast ? 'Complete' : 'Continue'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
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
  body: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  glassHero: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  iconWrap: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.sea,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  eyebrow: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.2,
    color: colors.sand,
    marginBottom: 9,
  },
  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    lineHeight: 29,
    color: colors.paper,
    textAlign: 'center',
    maxWidth: 320,
  },
  answerCard: {
    alignSelf: 'stretch',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frost,
    padding: 16,
    marginTop: 24,
    minHeight: 120,
  },
  answerInput: {
    flex: 1,
    minHeight: 88,
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    padding: 0,
  },
  actionBtn: {
    alignSelf: 'stretch',
    height: 49,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  actionBtnDisabled: {
    opacity: 0.48,
  },
  actionBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
});

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';

const STEPS = [
  {
    title: 'Come back to yourself',
    description:
      'Grounding brings your attention back to the present moment. Follow each step at your own pace — there is no rush.',
    action: "Let's begin",
  },
  {
    title: 'Feel what is around you',
    description:
      'Look around you and quietly name 5 things you can see. Notice their colours, shapes, and textures.',
    action: 'Next',
  },
  {
    title: 'Let your ears speak',
    description:
      'Close your eyes and listen. Name 4 sounds you can hear right now — near or far, loud or faint.',
    action: 'Next',
  },
  {
    title: 'Take a slow breath',
    description:
      'Feel the weight of your body and notice 3 things you can physically touch or feel — the ground, air, or fabric against your skin.',
    action: 'Finish',
  },
];

interface Props {
  onBack: () => void;
}

export default function GroundingExercise({ onBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isFirst = step === 0;
  const isLast  = step === STEPS.length - 1;

  const handleAction = () => {
    if (isLast) {
      dispatch(logFunctionUsage({
        functions: 'groundingExercise',
        domain: 'grounding',
        payload: {},
        user_id: user?.user_id ?? 'anonymous',
      }));
      onBack();
    } else {
      setStep(s => s + 1);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Grounding Exercises</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Progress dots */}
      <View style={styles.progressRow}>
        {STEPS.map((_, i) => (
          <View
            key={i}
            style={[styles.progressDot, i <= step && styles.progressDotActive]}
          />
        ))}
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.description}>{current.description}</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.actionBtn} onPress={handleAction} activeOpacity={0.85}>
          <Text style={styles.actionBtnText}>{current.action}</Text>
        </TouchableOpacity>
        {!isFirst && (
          <TouchableOpacity onPress={onBack} activeOpacity={0.7}>
            <Text style={styles.doneText}>I'm done for now</Text>
          </TouchableOpacity>
        )}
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
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  progressDotActive: {
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 22,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    lineHeight: 38,
  },
  description: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.62)',
    textAlign: 'center',
    lineHeight: 25,
  },
  actions: {
    paddingHorizontal: 24,
    paddingBottom: 36,
    gap: 18,
    alignItems: 'center',
  },
  actionBtn: {
    alignSelf: 'stretch',
    paddingVertical: 16,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0a1220',
  },
  doneText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.45)',
    fontWeight: '500',
  },
});

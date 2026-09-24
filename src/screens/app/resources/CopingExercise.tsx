import React, { useState } from 'react';
import {
  View, Text, Image, TouchableOpacity, StyleSheet, ScrollView,
} from 'react-native';
import { CaretLeft, Heart } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

interface Step {
  title: string;
  description: string;
  image?: ReturnType<typeof require>;
}

const STEPS: Step[] = [
  {
    title: 'Body Reset',
    description:
      'A short series of gentle movements to release tension and help you feel more settled in your body. Move through each step slowly.',
  },
  {
    title: 'Drop your right ear towards your right shoulder',
    description:
      'Hold gently for 5 seconds, feeling the stretch along the left side of your neck. Slowly return to centre, then repeat on the other side.',
    image: require('../../../../assets/step1.jpeg'),
  },
  {
    title: 'Extend both arms in front of you',
    description:
      'Reach both arms forward at shoulder height. Hold and feel the stretch across your upper back. Breathe deeply.',
    image: require('../../../../assets/step2.jpeg'),
  },
  {
    title: 'Raise your right arm overhead',
    description:
      'Gently lean to the left, stretching the right side of your body. Hold for 5 seconds. Switch and repeat on the other side.',
  },
];

interface Props {
  onBack: () => void;
}

export default function CopingExercise({ onBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isFirst = step === 0;
  const isLast  = step === STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      dispatch(logFunctionUsage({
        functions: 'copingExercise',
        domain: 'coping',
        payload: {},
        user_id: user?.user_id ?? 'anonymous',
      }));
      onBack();
    } else {
      setStep(s => s + 1);
    }
  };

  const nextLabel = isLast ? 'Finish' : isFirst ? 'Begin' : "I'm ready for the next step";

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Coping Exercises</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Hero image or icon */}
        {current.image ? (
          <View style={styles.imageWrap}>
            <Image source={current.image} style={styles.image} resizeMode="cover" />
          </View>
        ) : (
          <View style={[styles.iconWrap, isFirst && styles.iconWrapLarge]}>
            {isFirst ? (
              <Heart size={40} color={colors.frostText} weight="regular" />
            ) : (
              <Text style={styles.stepNum}>{step}</Text>
            )}
          </View>
        )}

        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.description}>{current.description}</Text>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.nextBtn} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.nextBtnText}>{nextLabel}</Text>
          </TouchableOpacity>
          {!isFirst && (
            <TouchableOpacity style={styles.doneBtn} onPress={onBack} activeOpacity={0.75}>
              <Text style={styles.doneBtnText}>I'm done for now</Text>
            </TouchableOpacity>
          )}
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
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 48,
    alignItems: 'center',
    gap: 20,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  imageWrap: {
    width: '100%',
    aspectRatio: 1.5,
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 4,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  iconWrapLarge: {
    width: 90,
    height: 90,
    borderRadius: 45,
    marginTop: 20,
  },
  stepNum: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
    textAlign: 'center',
    lineHeight: 29,
  },
  description: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.cloud,
    textAlign: 'center',
    lineHeight: 22,
  },
  actions: {
    alignSelf: 'stretch',
    gap: 12,
    marginTop: 8,
  },
  nextBtn: {
    height: 49,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
  doneBtn: {
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.cloud,
  },
});

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useAppSelector } from '../../hooks/useAppSelector';
import { DEFAULT_THEME_ID } from '../../constants/themes';
import { useReduce } from './kit';

const BRAND = '#243E4F';
// Deliberate muted blue, green, slate and lavender neighbours of Reviel blue.
// A restrained atmosphere, not a clinical claim that a colour calms everyone.
const CHAPTERS: Record<string, string> = {
  name: '#163F57',
  cope: '#134434',
  trigger: '#41344C',
  wish: '#2E4230',
  'show-up': '#233C57',
  notice: '#104247',
  become: '#463145',
  corner: '#224132',
  work: '#174058',
  tank: '#124338',
  sleep: '#313655',
  heaviest: '#423447',
  hardest: '#154149',
};

/** Quiet chapter shifts, not claims about an answer's emotional meaning. */
export function questionnaireColor(step: string) {
  return CHAPTERS[step] ?? BRAND;
}

export function QuestionnaireAtmosphere({ step }: { step: string }) {
  const backgroundTheme = useAppSelector((s) => s.app.backgroundTheme);
  const reduce = useReduce();
  const target = questionnaireColor(step);
  const [from, setFrom] = useState(target);
  const [to, setTo] = useState(target);
  const progress = useRef(new Animated.Value(1)).current;
  const settledColor = useRef(target);

  useEffect(() => {
    const previous = settledColor.current;
    settledColor.current = target;
    setFrom(previous);
    setTo(target);
    progress.setValue(reduce ? 1 : 0);
    const transition = Animated.timing(progress, {
      toValue: 1, duration: reduce ? 0 : 1200,
      easing: Easing.inOut(Easing.ease), useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [target, reduce, progress]);

  // A personally chosen atmosphere is never overwritten by onboarding.
  if (backgroundTheme !== DEFAULT_THEME_ID) return null;
  return (
    <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: from }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: to, opacity: progress }]} />
      <Animated.Image
        source={require('../../../assets/images/testimonial-grain.png')}
        resizeMode="repeat"
        style={[StyleSheet.absoluteFill, { opacity: 0.06 }]}
      />
    </View>
  );
}

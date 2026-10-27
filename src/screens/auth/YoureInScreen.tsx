import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { YoureInScreenProps } from '../../types/navigation';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

export default function YoureInScreen({ navigation }: YoureInScreenProps) {
  const insets = useSafeAreaInsets();

  // Frame 2 — label
  const labelOpacity = useRef(new Animated.Value(0)).current;
  // Frame 3 — heading + body
  const headingOpacity = useRef(new Animated.Value(0)).current;
  const headingY       = useRef(new Animated.Value(32)).current;
  const bodyOpacity    = useRef(new Animated.Value(0)).current;
  // Frame 4 — button + caption + help
  const btnOpacity = useRef(new Animated.Value(0)).current;
  const btnY       = useRef(new Animated.Value(16)).current;

  const fade = (anim: Animated.Value, delay: number, duration = 1360) =>
    Animated.timing(anim, {
      toValue: 1, duration, delay,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

  const slideUp = (anim: Animated.Value, delay: number) =>
    Animated.timing(anim, {
      toValue: 0, duration: 1700, delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

  useEffect(() => {
    Animated.parallel([
      fade(labelOpacity, 850),
      fade(headingOpacity, 2040, 1700),
      slideUp(headingY, 2040),
      fade(bodyOpacity, 3200, 1700),
      fade(btnOpacity, 4600),
      slideUp(btnY, 4600),
    ]).start();
  }, []);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 32 }]}>
      <View style={styles.overlay} pointerEvents="none" />

      {/* "BEFORE WE BEGIN" */}
      <Animated.Text style={[styles.label, { opacity: labelOpacity, top: '15%' }]}>
        BEFORE WE BEGIN
      </Animated.Text>

      <View style={styles.body}>
        <Animated.Text
          style={[styles.heading, { opacity: headingOpacity, transform: [{ translateY: headingY }] }]}
        >
          Everyone's week{'\n'}has a pattern.
        </Animated.Text>

        <Animated.Text style={[styles.bodyText, { opacity: bodyOpacity }]}>
          Most people never get to see theirs. Answer a few questions and I'll start piecing yours
          together: what drains you, what refills you, and when.
        </Animated.Text>
      </View>

      <Animated.View style={{ opacity: btnOpacity, transform: [{ translateY: btnY }], gap: 14 }}>
        <TouchableOpacity
          style={styles.readyBtn}
          onPress={() => navigation.navigate('OnboardingChat')}
          activeOpacity={0.85}
        >
          <Text style={styles.readyText}>Show me mine</Text>
        </TouchableOpacity>
        <Text style={styles.caption}>About four minutes</Text>
        <NeedHelpButton onPress={() => navigation.navigate('Help')} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: 'space-between',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.seaDeep,
    opacity: 0.65,
  },

  label: {
    left: 0,
    right: 0,
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.frostText,
    letterSpacing: 1.5,
    textAlign: 'center',
  },

  body: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 24,
  },

  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 42,
    lineHeight: 48,
    color: colors.paper,
    letterSpacing: -0.2,
    marginBottom: 24,
    textAlign: 'center',
  },
  bodyText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors.cloud,
    textAlign: 'center',
  },

  readyBtn: {
    backgroundColor: colors.paper,
    borderRadius: 26,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 16,
    color: colors.seaDeep,
    letterSpacing: 0.3,
  },
  caption: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    textAlign: 'center',
  },
});

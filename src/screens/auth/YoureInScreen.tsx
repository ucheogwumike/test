import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { YoureInScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

const LINES = [
  "I'm built to listen, not to fix.",
  "The more you share, the better I notice.",
  "That's all I ask.",
];

export default function YoureInScreen({ navigation }: YoureInScreenProps) {
  const insets = useSafeAreaInsets();

  // Frame 2 — label
  const labelOpacity = useRef(new Animated.Value(0)).current;
  // Frame 3 — heading
  const headingOpacity = useRef(new Animated.Value(0)).current;
  const headingY       = useRef(new Animated.Value(32)).current;
  // Frame 4-6 — support lines (one per frame)
  const line0Opacity = useRef(new Animated.Value(0)).current;
  const line1Opacity = useRef(new Animated.Value(0)).current;
  const line2Opacity = useRef(new Animated.Value(0)).current;
  // Frame 6 — button
  const btnOpacity = useRef(new Animated.Value(0)).current;
  const btnY       = useRef(new Animated.Value(16)).current;

  const fade = (anim: Animated.Value, delay: number, duration = 1530) =>
    Animated.timing(anim, {
      toValue: 1, duration, delay,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

  const slideUp = (anim: Animated.Value, delay: number) =>
    Animated.timing(anim, {
      toValue: 0, duration: 1870, delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

  useEffect(() => {
    Animated.parallel([
      // Frame 2
      fade(labelOpacity, 850, 1360),
      // Frame 3
      fade(headingOpacity, 2040, 1700),
      slideUp(headingY, 2040),
      // Frame 4
      fade(line0Opacity, 4760),
      // Frame 5
      fade(line1Opacity, 6630),
      // Frame 6
      fade(line2Opacity, 8500),
      fade(btnOpacity, 9860),
      slideUp(btnY, 9860),
    ]).start();
  }, []);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 32 }]}>
      <View style={styles.overlay} pointerEvents="none" />

      {/* Frame 2 — "BEFORE WE BEGIN" — pinned at 50% from top */}
      <Animated.Text style={[styles.label, { opacity: labelOpacity, top: '15%' }]}>
        BEFORE WE BEGIN
      </Animated.Text>

      {/* Frames 3–6 — body text */}
      <View style={styles.body}>
        {/* Frame 3 */}
        <Animated.Text
          style={[styles.heading, { opacity: headingOpacity, transform: [{ translateY: headingY }] }]}
        >
          You don't have {'\n'}to perform here.
        </Animated.Text>

        {/* Frames 4–6 */}
        <View style={styles.lines}>
          <Animated.Text style={[styles.line, { opacity: line0Opacity }]}>
            I'm built to listen, not to fix.
          </Animated.Text>
          <Animated.Text style={[styles.line, { opacity: line1Opacity }]}>
            The more you share, the better I notice.
          </Animated.Text>
          <Animated.Text style={[styles.line, { opacity: line2Opacity }]}>
            That's all I ask.
          </Animated.Text>
        </View>
      </View>

      {/* Frame 6 — button (only tappable once visible) */}
      <Animated.View style={{ opacity: btnOpacity, transform: [{ translateY: btnY }] }}>
        <TouchableOpacity
          style={styles.readyBtn}
          onPress={() => navigation.navigate('OnboardingChat')}
          activeOpacity={0.85}
        >
          <Text style={styles.readyText}>I'm Ready</Text>
        </TouchableOpacity>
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
    marginBottom: 40,
    textAlign: 'center',
  },

  lines: {
    gap: 20,
    alignItems: 'center',
  },
  line: {
    fontFamily: Archivo.Regular,
    fontSize: 18,
    lineHeight: 26,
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
});

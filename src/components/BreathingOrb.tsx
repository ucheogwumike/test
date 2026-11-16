import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import colors from '../constants/colors';
import { Archivo } from '../constants/fonts';

interface Props {
  /** Outer ring diameter at rest — everything else scales off this. */
  size?: number;
  /** Ms for one half-cycle (inhale or exhale) — a full breath is 2x this. */
  duration?: number;
  easing?: (value: number) => number;
  /** Visually "engaged" state — tints the core and, if `label` is set, swaps its copy. */
  active?: boolean;
  accentColor?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  delayLongPress?: number;
  label?: string;
  activeLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Slow, continuous scale+fade pulse meant to be watched/breathed along with —
 * not the ping-style BroadcastingOrb (components/BroadcastingOrb.tsx), which
 * reads as "live/listening" rather than "breathe in, breathe out". Shared by
 * PostOnboardingWizardScreen's "Breathe with me" prompt and BreathingExercise.
 */
export default function BreathingOrb({
  size = 150,
  duration = 2600,
  easing = Easing.inOut(Easing.sin),
  active = false,
  accentColor = colors.sand,
  onPress,
  onLongPress,
  delayLongPress,
  label,
  activeLabel,
  style,
}: Props) {
  const breathe = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration, easing, useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration, easing, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [breathe, duration, easing]);

  const outerScale   = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] });
  const innerScale   = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const outerOpacity = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.5] });

  const ringOuter = size * 0.9067;
  const ringInner = size * 0.64;
  const core      = size * 0.1733;

  const interactive = !!(onPress || onLongPress);
  const Wrapper: React.ElementType = interactive ? TouchableOpacity : View;

  return (
    <View style={[styles.section, style]}>
      <Wrapper
        accessibilityRole={interactive ? 'button' : undefined}
        accessibilityLabel={interactive ? 'Begin a quiet breath' : undefined}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={delayLongPress}
        activeOpacity={interactive ? 0.85 : undefined}
        style={[styles.pressable, { width: size, height: size }]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              width: ringOuter, height: ringOuter, borderRadius: ringOuter / 2,
              borderColor: colors.cloud,
              opacity: outerOpacity, transform: [{ scale: outerScale }],
            },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              width: ringInner, height: ringInner, borderRadius: ringInner / 2,
              borderColor: colors.cloud, opacity: 0.68,
              transform: [{ scale: innerScale }],
            },
          ]}
        />
        <View
          style={[
            styles.core,
            { width: core, height: core, borderRadius: core / 2, backgroundColor: colors.paper },
            active && { backgroundColor: accentColor },
          ]}
        />
      </Wrapper>
      {!!label && (
        <Text style={styles.label}>{active && activeLabel ? activeLabel : label}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { alignItems: 'center' },
  pressable: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 1 },
  core: {},
  label: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1,
    color: colors.paper,
    marginTop: -1,
  },
});

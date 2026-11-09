import React, { forwardRef, useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  PressableProps,
  PressableStateCallbackType,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * Opt in tactile surface, matching the raised onboarding CTA language:
 * a soft contact shadow under the shape, a slightly deeper lower edge, and a
 * restrained depression while pressed. It is a drop in Pressable: same props,
 * same ref, same callbacks, same gesture ownership. Geometry is never changed
 * (no added border widths, padding or margins); depth lives in boxShadow,
 * edge colour and a pressed transform.
 *
 * depth
 *   raised  filled primary actions (light pills, gold buttons)
 *   soft    glass buttons, icon buttons, standalone tappable cards
 *   press   rows inside an existing card, tabs; no resting shadow, only the press
 *   none    passthrough, behaves exactly like Pressable
 */
export type TactileDepth = 'raised' | 'soft' | 'press' | 'none';
export type TactileTone = 'light' | 'glass' | 'dark';

export type TactileState = { pressed: boolean; disabled?: boolean | null };

const SHADOW = '6, 18, 26';

export function tactileSurface(
  depth: TactileDepth,
  { pressed, disabled }: TactileState,
  tone: TactileTone = depth === 'raised' ? 'light' : 'glass',
): ViewStyle | null {
  if (depth === 'none') return null;
  const edge = tone === 'light' ? 'rgba(160, 182, 194, 0.95)' : tone === 'dark' ? 'rgba(0, 0, 0, 0.42)' : 'rgba(4, 16, 24, 0.30)';
  if (disabled) return depth === 'press' ? null : { boxShadow: `0px 1px 2px rgba(${SHADOW}, 0.12)` };
  if (depth === 'press') {
    return pressed ? { transform: [{ translateY: 1 }, { scale: 0.992 }] } : null;
  }
  if (depth === 'raised') {
    return pressed
      ? {
          borderBottomColor: edge,
          boxShadow: `0px 2px 5px rgba(${SHADOW}, 0.18), inset 0px 2px 4px rgba(${SHADOW}, 0.10)`,
          transform: [{ translateY: 2 }, { scale: 0.985 }],
        }
      : {
          borderBottomColor: edge,
          boxShadow: `0px 7px 14px rgba(${SHADOW}, 0.26), 0px 2px 0px ${edge}`,
        };
  }
  return pressed
    ? {
        borderBottomColor: edge,
        boxShadow: `0px 1px 3px rgba(${SHADOW}, 0.16), inset 0px 1px 3px rgba(${SHADOW}, 0.16)`,
        transform: [{ translateY: 1 }, { scale: 0.988 }],
      }
    : {
        borderBottomColor: edge,
        boxShadow: `0px 4px 10px rgba(${SHADOW}, 0.20), 0px 1px 0px rgba(${SHADOW}, 0.22)`,
      };
}

export type TactilePressableProps = PressableProps & {
  depth?: TactileDepth;
  tone?: TactileTone;
};

export const TactilePressable = forwardRef<React.ComponentRef<typeof Pressable>, TactilePressableProps>(function TactilePressable(
  { depth = 'soft', tone, style, disabled, ...rest },
  ref,
) {
  return (
    <Pressable
      ref={ref}
      disabled={disabled}
      {...rest}
      style={(state: PressableStateCallbackType) => {
        const own = typeof style === 'function' ? style(state) : style;
        return [own, tactileSurface(depth, { pressed: state.pressed, disabled }, tone)] as StyleProp<ViewStyle>;
      }}
    />
  );
});

export const TOGGLE_WIDTH = 46;
export const TOGGLE_HEIGHT = 26;
const KNOB = 20;
export const TOGGLE_TRAVEL = TOGGLE_WIDTH - KNOB - 6;

/** Accessibility contract for the switch, kept pure so it can be tested without rendering. */
export function toggleA11y(value: boolean, disabled?: boolean) {
  return {
    accessibilityRole: 'switch' as const,
    accessibilityState: { checked: value, disabled: !!disabled },
    accessibilityValue: { text: value ? 'On' : 'Off' },
  };
}

export function nextToggleValue(value: boolean, disabled?: boolean) {
  return disabled ? value : !value;
}

/** Inset track with a dimensional knob. Controlled: `value` is the source of truth. */
export function TactileToggle({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
  testID,
  onColor = '#D6B363',
  offColor = 'rgba(6, 18, 26, 0.34)',
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  testID?: string;
  onColor?: string;
  offColor?: string;
}) {
  const reduce = useReducedMotion();
  const v = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(value ? 1 : 0); return; }
    const a = Animated.timing(v, { toValue: value ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [value, reduce, v]);

  return (
    <Pressable
      testID={testID}
      {...toggleA11y(value, disabled)}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={8}
      onPress={() => { if (!disabled) onValueChange(nextToggleValue(value, disabled)); }}
      style={[toggleStyles.track, { backgroundColor: value ? onColor : offColor }, disabled && toggleStyles.disabled]}
    >
      {({ pressed }) => (
        <Animated.View
          pointerEvents="none"
          style={[
            toggleStyles.knob,
            pressed && !disabled && toggleStyles.knobPressed,
            { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, TOGGLE_TRAVEL] }) }] },
          ]}
        />
      )}
    </Pressable>
  );
}

const toggleStyles = StyleSheet.create({
  track: {
    width: TOGGLE_WIDTH,
    height: TOGGLE_HEIGHT,
    borderRadius: TOGGLE_HEIGHT / 2,
    padding: 3,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(4, 14, 20, 0.40)',
    boxShadow: 'inset 0px 2px 4px rgba(4, 14, 20, 0.42), inset 0px -1px 1px rgba(255, 255, 255, 0.16)',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#FAFAFA',
    boxShadow: '0px 2px 4px rgba(6, 18, 26, 0.38), 0px 0px 1px rgba(6, 18, 26, 0.30), inset 0px -2px 2px rgba(120, 146, 160, 0.30)',
  },
  knobPressed: {
    boxShadow: '0px 1px 2px rgba(6, 18, 26, 0.34), inset 0px -1px 2px rgba(120, 146, 160, 0.34)',
  },
  disabled: { opacity: 0.42 },
});

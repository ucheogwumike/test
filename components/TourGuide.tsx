import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Animated,
  Easing,
} from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface TourGuideProps {
  onFinish: () => void;
}

export default function TourGuide({ onFinish }: TourGuideProps) {
  const insets = useSafeAreaInsets();
  const [stepIndex, setStepIndex] = useState(0);

  // Spotlight pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Tooltip content fade transition
  const fadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Pulse animation for the active highlight spotlight
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.35,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1.0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, []);

  // Compute dynamic positions relative to screen dimensions and safe area insets
  const tabY = screenHeight - insets.bottom - 28;
  const headerY = insets.top + 33;

  // Tab items are split into 4 columns
  const tabWidth = screenWidth / 4;
  const presenceX = tabWidth * 0.5;
  const patternsX = tabWidth * 1.5;
  const historyX = tabWidth * 2.5;
  const resourcesX = tabWidth * 3.5;

  // Theme button is on the right, offset to match Home header actions layout
  const themeX = screenWidth - 145;

  const steps = [
    {
      title: 'Presence Page',
      description: "Start here. Share what's on your mind and Reviel listen- no agenda, no judgement. It's your space, take your time.",
      targetX: presenceX,
      targetY: tabY,
      arrowPosition: 'bottom' as const,
    },
    {
      title: 'Your Patterns',
      description: 'Reviel identifies your patterns based on conversations and your connected devices, and then tells you what she notices.',
      targetX: patternsX,
      targetY: tabY,
      arrowPosition: 'bottom' as const,
    },
    {
      title: 'Your Timeline',
      description: 'Every conversion you have lives here. These conversations always remain private and there to access at anytime.',
      targetX: historyX,
      targetY: tabY,
      arrowPosition: 'bottom' as const,
    },
    {
      title: 'Your Resources',
      description: 'A variety of practices and sleep support to help you overcome whatsoever you are going through - easy to follow and use.',
      targetX: resourcesX,
      targetY: tabY,
      arrowPosition: 'bottom' as const,
    },
    {
      title: 'Themes',
      description: 'Change your theme based on how you are currently feeling. Reviel lets you set the mood and choose feels more like you',
      targetX: themeX,
      targetY: headerY,
      arrowPosition: 'top' as const,
    },
  ];

  const currentStep = steps[stepIndex];

  const handleNext = () => {
    if (stepIndex < steps.length - 1) {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start(() => {
        setStepIndex(stepIndex + 1);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }).start();
      });
    } else {
      onFinish();
    }
  };

  const handleSkip = () => {
    onFinish();
  };

  const cardWidth = 342;
  const cardLeft = (screenWidth - cardWidth) / 2;
  const arrowWidth = 16;
  const arrowLeft = currentStep.targetX - cardLeft - arrowWidth / 2;

  // Tooltip position (top or bottom placement based on visual target)
  const cardPositionStyle =
    currentStep.arrowPosition === 'bottom'
      ? { bottom: insets.bottom + 72 }
      : { top: insets.top + 78 };

  return (
    <View style={StyleSheet.absoluteFillObject}>
      {/* Dimmed backdrop */}
      <View style={styles.backdrop} />

      {/* Pulsing spotlight ring centered over active element */}
      <Animated.View
        style={[
          styles.spotlightRing,
          {
            left: currentStep.targetX - 22,
            top: currentStep.targetY - 22,
            transform: [{ scale: pulseAnim }],
          },
        ]}
      />

      {/* Tooltip Card with animation */}
      <Animated.View
        style={[
          styles.card,
          cardPositionStyle,
          {
            opacity: fadeAnim,
          },
        ]}
      >
        {/* Step Indicator dots */}
        <View style={styles.dotsContainer}>
          {steps.map((_, i) => {
            const active = i === stepIndex;
            return (
              <View
                key={i}
                style={[
                  styles.dot,
                  active ? styles.dotActive : styles.dotInactive,
                ]}
              />
            );
          })}
        </View>

        {/* Text descriptions */}
        <Text style={styles.title}>{currentStep.title}</Text>
        <Text style={styles.description}>{currentStep.description}</Text>

        {/* Buttons footer */}
        <View style={styles.footer}>
          {stepIndex < steps.length - 1 ? (
            <TouchableOpacity onPress={handleSkip} activeOpacity={0.7}>
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          ) : (
            <View />
          )}

          <TouchableOpacity
            style={styles.nextButton}
            onPress={handleNext}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>
              {stepIndex === steps.length - 1 ? 'Finish' : 'Next'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Triangle pointer arrow */}
        {currentStep.arrowPosition === 'bottom' ? (
          <Svg
            width="16"
            height="8"
            viewBox="0 0 16 8"
            style={{
              position: 'absolute',
              bottom: -8,
              left: arrowLeft,
            }}
          >
            <Polygon points="0,0 8,8 16,0" fill="rgba(24, 34, 52, 0.95)" />
          </Svg>
        ) : (
          <Svg
            width="16"
            height="8"
            viewBox="0 0 16 8"
            style={{
              position: 'absolute',
              top: -8,
              left: arrowLeft,
            }}
          >
            <Polygon points="8,0 0,8 16,8" fill="rgba(24, 34, 52, 0.95)" />
          </Svg>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.58)',
  },
  spotlightRing: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#ffffff',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    zIndex: 10001,
  },
  card: {
    position: 'absolute',
    width: 342,
    left: (screenWidth - 342) / 2,
    backgroundColor: 'rgba(16, 25, 41, 0.96)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    padding: 22,
    zIndex: 10002,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  dotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
  },
  dot: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#ffffff',
  },
  dotActive: {
    width: 18,
    opacity: 1,
  },
  dotInactive: {
    width: 5,
    opacity: 0.35,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  description: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.82)',
    lineHeight: 20,
    marginBottom: 24,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skipText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 15,
    fontWeight: '500',
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  nextButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingHorizontal: 28,
    paddingVertical: 11,
  },
  nextButtonText: {
    color: '#12253f',
    fontSize: 15,
    fontWeight: '600',
  },
});

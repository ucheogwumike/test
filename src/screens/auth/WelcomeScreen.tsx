import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Animated,
} from 'react-native';
import Svg, { Defs, Mask, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import gsap from 'gsap';
import type { WelcomeScreenProps } from '../../types/navigation';
import { APP_VERSION } from '../../constants';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export default function WelcomeScreen({ navigation }: WelcomeScreenProps) {
  const insets = useSafeAreaInsets();
  const [animFinished, setAnimFinished] = useState(false);
  
  // SVG viewBox string state - animated to zoom smoothly and natively without stretching pixels
  const [viewBox, setViewBox] = useState(`0 0 ${screenWidth} ${screenHeight}`);
  
  // Opacities for the transition
  const [overlayOpacity, setOverlayOpacity] = useState(1);
  const contentOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const focalX = screenWidth / 2 - 20; // focus coordinate of the letter 'v'
    const focalY = screenHeight / 2; // vertical center coordinate

    const animTarget = {
      scale: 1,
    };

    // GSAP drives the scale value to shrink the viewBox window (simulating infinitely sharp zoom)
    const tween = gsap.to(animTarget, {
      scale: 30, // Deeper zoom to pass completely inside the letters
      duration: 10,
      ease: 'power2.inOut',
      onUpdate: () => {
        const s = animTarget.scale;

        // The viewBox dimensions shrink as scale increases
        const currentWidth = screenWidth / s;
        const currentHeight = screenHeight / s;

        // Shift coordinates to keep (focalX, focalY) locked at the screen center
        const currentX = focalX - (focalX / s);
        const currentY = focalY - (focalY / s);

        setViewBox(`${currentX} ${currentY} ${currentWidth} ${currentHeight}`);

        // Fade overlay out & content in during the final stages of zoom (scale 22 -> 30)
        if (s > 22) {
          const progress = (s - 22) / 8; // 0 to 1
          setOverlayOpacity(1 - progress);
          contentOpacity.setValue(progress);
        }
      },
      onComplete: () => {
        setAnimFinished(true);
      },
    });

    return () => {
      tween.kill();
    };
  }, []);

  return (
    <View style={styles.container}>
      {/* SVG White Masking Overlay using viewBox zoom for perfect vector sharpness */}
      {!animFinished && (
        <View 
          style={[
            StyleSheet.absoluteFillObject, 
            { 
              opacity: overlayOpacity,
            }
          ]} 
          pointerEvents="none"
        >
          <Svg 
            width="100%" 
            height="100%" 
            viewBox={viewBox}
            style={StyleSheet.absoluteFillObject}
          >
            <Defs>
              <Mask id="welcomeMask" x="0" y="0" width={screenWidth} height={screenHeight}>
                {/* White background: mask canvas is fully opaque */}
                <Rect x={0} y={0} width={screenWidth} height={screenHeight} fill="#ffffff" />
                {/* Black cutout text centered perfectly in absolute coordinate space */}
                <SvgText
                  x={screenWidth / 2}
                  y={screenHeight / 2}
                  fontSize="58"
                  fontWeight="bold"
                  fontFamily="CanelaTrial-Bold"
                  textAnchor="middle"
                  alignmentBaseline="middle"
                  fill="#000000"
                  letterSpacing={-1.5}
                >
                  Reviel
                </SvgText>
              </Mask>
            </Defs>
            {/* Opaque white rect masked by our cutout welcomeMask */}
            <Rect x={0} y={0} width={screenWidth} height={screenHeight} fill="#ffffff" mask="url(#welcomeMask)" />
          </Svg>
        </View>
      )}

      {/* Main Content Container (fades in as zoom completes) */}
      <Animated.View 
        style={[
          styles.mainContent, 
          { 
            opacity: animFinished ? 1 : contentOpacity 
          }
        ]}
      >
        {/* Header padding to respect safe areas */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]} />

        {/* Headline & Subtitle in dark colors */}
        <View style={styles.textBlock}>
          <Text style={styles.headline}>{`You're\nhere.`}</Text>
          <Text style={styles.subtitle}>Take a breath. We'll go slowly</Text>
        </View>

        {/* Bottom content with high contrast buttons */}
        <View style={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.buttons}>
            <TouchableOpacity
              style={styles.beginButton}
              onPress={() => navigation.navigate('SignUp')}
              activeOpacity={0.85}
            >
              <Text style={styles.beginText}>Begin</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signInButton}
              onPress={() => navigation.navigate('SignIn')}
              activeOpacity={0.8}
            >
              <Text style={styles.signInText}>Sign In</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.version}>Version {APP_VERSION}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  mainContent: {
    flex: 1,
    justifyContent: 'space-between',
  },
  header: {
    paddingHorizontal: 24,
    height: 120,
  },
  content: {
    zIndex: 2,
    paddingHorizontal: 24,
  },
  textBlock: {
    paddingHorizontal: 24,
    zIndex: 2,
    marginBottom: 40,
  },
  headline: {
    fontSize: 54,
    fontWeight: '800',
    color: '#ffffff',
    fontFamily: 'Canela-Bold',
    lineHeight: 60,
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 17,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '400',
  },
  buttons: {
    gap: 12,
    marginBottom: 20,
  },
  beginButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  beginText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#000000',
  },
  signInButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ffffff',
  },
  signInText: {
    fontSize: 17,
    fontWeight: '500',
    color: '#ffffff',
  },
  version: {
    textAlign: 'center',
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 13,
  },
});

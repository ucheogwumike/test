import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
} from 'react-native';
import Svg, { Defs, Mask, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import gsap from 'gsap';
import type { WelcomeScreenProps } from '../../types/navigation';
import { APP_VERSION } from '../../constants';
import { useResponsive } from '../../hooks/useResponsive';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';
import { HandHeart } from 'phosphor-react-native';

// Shared by the SvgText glyph and the zoom's focal point so they can't drift
// apart — that mismatch is why the zoom used to land between 'v' and 'i'
// instead of on 'v' itself after the font size changed without the focal
// point being recalculated.
const WORDMARK_FONT_SIZE = 125;
const WORDMARK_LETTER_SPACING = -1.5;

// SvgText resolves fonts natively, bypassing expo-font's JS-side useFonts()
// mapping. iOS looks up the font's embedded PostScript name; Android's
// res/font linking resolves by the font file's own name instead.
const WORDMARK_FONT_FAMILY = Platform.OS === 'ios' ? 'CanelaTrial-Bold' : 'Canela-Bold-Trial';

// Horizontal offset (px) of the visual center of the 'v' glyph in "Reviel"
// relative to the whole string's own center (where textAnchor="middle"
// anchors it). Derived from CanelaTrial-Bold's actual advance widths via
// fontTools — R:723 e:511 v:482 i:285 e:511 l:284 units (unitsPerEm 1000):
//   offset = fontSize * ((a_R + a_e - a_i - a_e2 - a_l) / 2 / 1000) - letterSpacing / 2
function vGlyphOffsetX(fontSize: number, letterSpacing: number): number {
  return fontSize * 0.077 - letterSpacing / 2;
}

export default function WelcomeScreen({ navigation }: WelcomeScreenProps) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight, isTablet, contentMaxWidth } = useResponsive();
  const [started, setStarted] = useState(false);
  const [animFinished, setAnimFinished] = useState(false);

  // useResponsive() gives the current window size, but that can still drift
  // from the container's true edge-to-edge rendered bounds (status bar / home
  // indicator bands) on physical devices. onLayout gives the container's
  // actual rendered size, which the mask below must match exactly or the
  // white fill falls short of the real edges — leaving the AppBackground
  // video visible in a sliver there instead of just through the letter cutout.
  const [layoutSize, setLayoutSize] = useState({ width: screenWidth, height: screenHeight });

  // SVG viewBox string state - animated to zoom smoothly and natively without stretching pixels
  const [viewBox, setViewBox] = useState(`0 0 ${screenWidth} ${screenHeight}`);

  // Opacities for the transition
  const [overlayOpacity, setOverlayOpacity] = useState(1);
  const contentOpacity = useRef(new Animated.Value(0)).current;

  const handleContainerLayout = (e: { nativeEvent: { layout: { width: number; height: number } } }) => {
    const { width, height } = e.nativeEvent.layout;
    if (width === layoutSize.width && height === layoutSize.height) return;
    setLayoutSize({ width, height });
    if (!started) setViewBox(`0 0 ${width} ${height}`);
  };

  useEffect(() => {
    const timer = setTimeout(() => setStarted(true), 1000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!started) return;

    const { width: layoutWidth, height: layoutHeight } = layoutSize;
    const focalX = layoutWidth / 2 + vGlyphOffsetX(WORDMARK_FONT_SIZE, WORDMARK_LETTER_SPACING);
    const focalY = layoutHeight / 2; // vertical center coordinate

    const animTarget = {
      scale: 1,
    };

    // GSAP drives the scale value to shrink the viewBox window (simulating infinitely sharp zoom)
    const tween = gsap.to(animTarget, {
      scale: 30, // Deeper zoom to pass completely inside the letters
      duration: 5,
      ease: 'power2.inOut',
      onUpdate: () => {
        const s = animTarget.scale;

        // The viewBox dimensions shrink as scale increases
        const currentWidth = layoutWidth / s;
        const currentHeight = layoutHeight / s;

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
  }, [started]);

  return (
    <View style={styles.container} onLayout={handleContainerLayout}>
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
              <Mask id="welcomeMask" x="0" y="0" width={layoutSize.width} height={layoutSize.height}>
                {/* White background: mask canvas is fully opaque */}
                <Rect x={0} y={0} width={layoutSize.width} height={layoutSize.height} fill="#ffffff" />
                {/* Black cutout text centered perfectly in absolute coordinate space */}
                <SvgText
                  x={layoutSize.width / 2}
                  y={layoutSize.height / 2}
                  fontSize={WORDMARK_FONT_SIZE}
                  fontWeight="bold"
                  fontFamily={WORDMARK_FONT_FAMILY}
                  textAnchor="middle"
                  alignmentBaseline="middle"
                  fill="#000000"
                  letterSpacing={WORDMARK_LETTER_SPACING}
                >
                  Reviel
                </SvgText>
              </Mask>
            </Defs>
            {/* Opaque white rect masked by our cutout welcomeMask */}
            <Rect x={0} y={0} width={layoutSize.width} height={layoutSize.height} fill="#ffffff" mask="url(#welcomeMask)" />
          </Svg>
        </View>
      )}

      {/* Main Content Container (fades in as zoom completes) */}
      <Animated.View
        style={[
          styles.mainContent,
          {
            opacity: animFinished ? 1 : contentOpacity,
          }
        ]}
        pointerEvents={started ? 'auto' : 'none'}
      >
        {/* Header padding to respect safe areas */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]} />

        {/* Headline & Subtitle */}
        <View style={[styles.textBlock, isTablet && { maxWidth: contentMaxWidth, alignSelf: 'center', width: '100%' }]}>
          <Text style={styles.headline}>{`You're\nhere.`}</Text>
          <Text style={styles.subtitle}>Take a breath. We'll go slowly</Text>
        </View>

        {/* Bottom section — buttons + version */}
        <View
          style={[
            styles.content,
            { paddingBottom: insets.bottom + 24 },
            isTablet && { maxWidth: contentMaxWidth, alignSelf: 'center', width: '100%' },
          ]}
        >
          {/* Begin */}
          <TouchableOpacity
            style={styles.beginButton}
            onPress={() => navigation.navigate('SignUpChoice')}
            activeOpacity={0.85}
          >
            <Text style={styles.beginText}>Begin</Text>
          </TouchableOpacity>

          {/* Sign in */}
          <TouchableOpacity
            onPress={() => navigation.navigate('SignIn')}
            activeOpacity={0.7}
            style={styles.signInButton}
          >
            <Text style={styles.signInText}>Sign in</Text>
          </TouchableOpacity>

          {/* Need help now */}
          <TouchableOpacity
            style={styles.helpButton}
            onPress={() => navigation.navigate('Help')}
            activeOpacity={0.85}
          >
            <HandHeart size={18} color={colors.paper} weight="fill" />
            <Text style={styles.helpText}>Need help now?</Text>
          </TouchableOpacity>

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
  textBlock: {
    paddingHorizontal: 24,
    zIndex: 2,
    marginBottom: 40,
  },
  content: {
    zIndex: 2,
    paddingHorizontal: 24,
    gap: 12,
  },
  headline: {
    fontSize: 56,
    color: colors.paper,
    fontFamily: CanelaText.Medium,
    lineHeight: 58,
    marginBottom: 18,
    letterSpacing: -1.2,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.paper,
    fontFamily: Archivo.Regular,
    opacity: 0.9,
    letterSpacing: 0.05,
  },
  beginButton: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  beginText: {
    fontSize: 15,
    fontFamily: Archivo.SemiBold,
    color: colors.ink,
    letterSpacing: 0.3,
  },
  signInButton: {
    paddingVertical: 4,
    alignItems: 'center',
  },
  signInText: {
    fontSize: 13,
    fontFamily: Archivo.Medium,
    color: colors.paper,
  },
  helpButton: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4A2E08',
    borderRadius: 24,
    borderWidth: 2.5,
    borderColor: colors.sand,
    height: 48,
    paddingHorizontal: 28,
    gap: 8,
  },
  helpText: {
    fontSize: 14,
    fontFamily: Archivo.SemiBold,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  version: {
    textAlign: 'center',
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 9,
    letterSpacing: 0.2,
    opacity: 0.72,
    marginBottom: 8,
  },
});

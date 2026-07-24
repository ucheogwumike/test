import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, Mask, Rect, Text as SvgText } from 'react-native-svg';

type Config = {
  fadeIn: number;
  hold: number;
  fadeOut: number;
  scaleTo: number;
  offsetX: number; // focal point x from screen centre (negative = left)
  offsetY: number; // focal point y from screen centre (negative = up)
  extraHold?: number;
  overlap: number; // ms the next image starts before this one finishes fading out
};

const CONFIGS: Config[] = [
  // Zoom in towards the letter 'v' of 'Reviel' (slightly left of center)
  { 
    fadeIn: 800, 
    hold: 1000, 
    fadeOut: 800, 
    scaleTo: 18.0, 
    offsetX: -22, 
    offsetY: 0,  
    extraHold: 500, 
    overlap: 600 
  },
];

type Anim = {
  opacity: Animated.Value;
  scale: Animated.Value;
  translateX: Animated.Value;
  translateY: Animated.Value;
};

function startDelay(index: number): number {
  let t = 0;
  for (let i = 0; i < index; i++) {
    const c = CONFIGS[i];
    t += c.fadeIn + c.hold + (c.extraHold ?? 0) + (c.fadeOut - c.overlap);
  }
  return t;
}

function buildAnim(anim: Anim, index: number): Animated.CompositeAnimation {
  const cfg = CONFIGS[index];
  const delay = startDelay(index);
  const totalHold = cfg.hold + (cfg.extraHold ?? 0);
  const totalDuration = cfg.fadeIn + totalHold + cfg.fadeOut;

  // Zoom focal point: to keep (offsetX, offsetY) stationary while scaling to S,
  // translate by -offsetX*(S-1), -offsetY*(S-1)
  const finalTX = -cfg.offsetX * (cfg.scaleTo - 1);
  const finalTY = -cfg.offsetY * (cfg.scaleTo - 1);

  // Zoom accelerates towards the end to feel like diving through the letter
  const zoomEasing = Easing.inOut(Easing.cubic);

  return Animated.parallel([
    // ── Opacity ──
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(anim.opacity, {
        toValue: 1,
        duration: cfg.fadeIn,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.delay(totalHold),
      Animated.timing(anim.opacity, {
        toValue: 0,
        duration: cfg.fadeOut,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
    ]),

    // ── Scale ──
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(anim.scale, {
        toValue: cfg.scaleTo,
        duration: totalDuration,
        easing: zoomEasing,
        useNativeDriver: true,
      }),
    ]),

    // ── TranslateX ──
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(anim.translateX, {
        toValue: finalTX,
        duration: totalDuration,
        easing: zoomEasing,
        useNativeDriver: true,
      }),
    ]),

    // ── TranslateY ──
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(anim.translateY, {
        toValue: finalTY,
        duration: totalDuration,
        easing: zoomEasing,
        useNativeDriver: true,
      }),
    ]),
  ]);
}

export function AnimatedSplashScreen({ onFinish }: { onFinish: () => void }) {
  const anims = useRef<Anim[]>([
    {
      opacity:     new Animated.Value(0),
      scale:       new Animated.Value(1),
      translateX:  new Animated.Value(0),
      translateY:  new Animated.Value(0),
    }
  ]).current;

  useEffect(() => {
    const master = Animated.parallel(
      anims.map((anim, i) => buildAnim(anim, i)),
    );
    master.start(({ finished }) => {
      if (finished) onFinish();
    });
    return () => master.stop();
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.overlayContainer,
          {
            opacity: anims[0].opacity,
            transform: [
              { translateX: anims[0].translateX },
              { translateY: anims[0].translateY },
              { scale:      anims[0].scale      },
            ],
          },
        ]}
      >
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <Mask id="splashMask" x="0" y="0" width="100%" height="100%">
              {/* White background: keeps overlay opaque */}
              <Rect width="100%" height="100%" fill="#ffffff" />
              {/* Black 'Reviel' text: cuts through the mask to show background */}
              <SvgText
                x="50%"
                y="50%"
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
          {/* Rect applying the cutout mask */}
          <Rect width="100%" height="100%" fill="#ffffff" mask="url(#splashMask)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    zIndex: 99,
  },
  overlayContainer: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
});

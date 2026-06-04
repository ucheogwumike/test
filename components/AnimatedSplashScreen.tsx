import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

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
  // Logo — zoom in towards the V (left of centre)
  { fadeIn: 700, hold: 800, fadeOut: 650, scaleTo: 1.65, offsetX: -58, offsetY: 5,  extraHold: 900, overlap: 550 },
  // Step 1 — V cutout, zoom towards the opening
  { fadeIn: 550, hold: 400, fadeOut: 550, scaleTo: 1.4,  offsetX: -25, offsetY: 0,                  overlap: 480 },
  // Step 2 — V expands, zoom continues
  { fadeIn: 550, hold: 400, fadeOut: 600, scaleTo: 1.4,  offsetX: -15, offsetY: 0,                  overlap: 480 },
  // Step 3 — full ocean, gentle Ken Burns settle
  { fadeIn: 650, hold: 1000, fadeOut: 650, scaleTo: 1.09, offsetX: 0,  offsetY: 0, extraHold: 700,  overlap: 0   },
];

const SOURCES = [
  require('../assets/logo.jpeg'),
  require('../assets/step1.jpeg'),
  require('../assets/step2.jpeg'),
  require('../assets/step3.jpeg'),
] as const;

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

  // Logo zoom accelerates towards the end (feels like diving into the V).
  // Other images use a smooth in-out so the zoom feels continuous.
  const zoomEasing = index === 0
    ? Easing.in(Easing.cubic)
    : Easing.inOut(Easing.quad);

  return Animated.parallel([
    // ── Opacity — smooth sine curve for seamless crossfades ──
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

    // ── Scale ────────────────────────────────────────────────
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(anim.scale, {
        toValue: cfg.scaleTo,
        duration: totalDuration,
        easing: zoomEasing,
        useNativeDriver: true,
      }),
    ]),

    // ── TranslateX ───────────────────────────────────────────
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(anim.translateX, {
        toValue: finalTX,
        duration: totalDuration,
        easing: zoomEasing,
        useNativeDriver: true,
      }),
    ]),

    // ── TranslateY ───────────────────────────────────────────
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
  const anims = useRef<Anim[]>(
    SOURCES.map(() => ({
      opacity:     new Animated.Value(0),
      scale:       new Animated.Value(1),
      translateX:  new Animated.Value(0),
      translateY:  new Animated.Value(0),
    })),
  ).current;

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
      {SOURCES.map((src, i) => (
        <Animated.Image
          key={i}
          source={src}
          style={[
            styles.image,
            {
              opacity: anims[i].opacity,
              transform: [
                { translateX: anims[i].translateX },
                { translateY: anims[i].translateY },
                { scale:      anims[i].scale      },
              ],
            },
          ]}
          resizeMode={i === 0 ? 'contain' : 'cover'}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
    overflow: 'hidden',
    zIndex: 99,
  },
  image: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { T, useReduce } from './kit';
import {
  BreathClock, BreathPhase, breathAt, clockElapsed, clockPause, clockRun, CUE_LABEL, PREPARATION_LABEL, cueFor, newClock, REDUCED_TOTAL_MS, REST_SCALE, SCALE_AT, TOTAL_MS,
} from './breathingTiming';

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const EASE = Easing.inOut(Easing.sin);

/** Native phase-boundary haptic: a soft lift for inhale, a heavier settle for exhale. */
function pulse(kind: 'inhale' | 'exhale') {
  if (Platform.OS === 'web') return;
  const style = kind === 'inhale' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium;
  try { void Haptics.impactAsync(style)?.catch?.(() => Haptics.selectionAsync().catch(() => undefined)); } catch { /* unsupported */ }
}

const STREAKS = 22;
const TUNNEL = 3;
/** Travel driver period. Slow enough to read as drifting forward, never strobing. */
const TRAVEL_MS = 5200;

/** Quiet perspective travel: streaks stretch outward from a vanishing point while faint rings pass by. */
function DepthField({ travel, size, active }: { travel: Animated.Value; size: number; active: Animated.Value }) {
  const seeds = useMemo(() => Array.from({ length: STREAKS }, (_, i) => {
    const r = Math.sin(i * 12.9898) * 43758.5453;
    const rand = r - Math.floor(r);
    return { angle: (i / STREAKS) * Math.PI * 2 + rand * 0.5, offset: (i * 0.37) % 1, len: 10 + rand * 22, far: 0.95 + rand * 0.6 };
  }), []);
  const reach = size * 1.35;
  return (
    <Animated.View pointerEvents="none" style={[b.field, { opacity: active }]}>
      {Array.from({ length: TUNNEL }, (_, i) => {
        const p = Animated.modulo(Animated.add(travel, i / TUNNEL), 1);
        return (
          <Animated.View key={`ring-${i}`} style={[b.tunnel, {
            width: size, height: size, borderRadius: size / 2,
            opacity: p.interpolate({ inputRange: [0, 0.25, 0.8, 1], outputRange: [0, 0.22, 0.06, 0] }),
            transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.25, 2.4] }) }],
          }]} />
        );
      })}
      {seeds.map((sd, i) => {
        const p = Animated.modulo(Animated.add(travel, sd.offset), 1);
        const cos = Math.cos(sd.angle), sin = Math.sin(sd.angle);
        const r0 = size * 0.18, r1 = reach * sd.far;
        return (
          <Animated.View key={i} style={[b.streak, {
            width: sd.len,
            opacity: p.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 0.55, 0.3, 0] }),
            transform: [
              { translateX: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [cos * r0, cos * (r0 + (r1 - r0) * 0.3), cos * r1] }) },
              { translateY: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [sin * r0, sin * (r0 + (r1 - r0) * 0.3), sin * r1] }) },
              { rotate: `${sd.angle}rad` },
              { scaleX: p.interpolate({ inputRange: [0, 1], outputRange: [0.3, 2.2] }) },
            ],
          }]} />
        );
      })}
    </Animated.View>
  );
}

/** Autoplay breath transition. Plays once while `active`, then calls onDone exactly once. */
export function BreathingPause({ active, size, onDone }: { active: boolean; size: number; onDone: () => void }) {
  const reduce = useReduce();
  const total = reduce ? REDUCED_TOTAL_MS : TOTAL_MS;
  const [phase, setPhase] = useState<BreathPhase | null>(null);
  const clock = useRef<BreathClock>(newClock());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef<BreathPhase | null>(null);
  const doneRef = useRef(false);
  const forceRef = useRef(false);
  const onDoneRef = useRef(onDone); onDoneRef.current = onDone;
  const scale = useRef(new Animated.Value(REST_SCALE)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const cue = useRef(new Animated.Value(0)).current;
  const anims = useRef<Animated.CompositeAnimation | null>(null);
  const travel = useRef(new Animated.Value(0)).current;
  const travelLoop = useRef<Animated.CompositeAnimation | null>(null);

  const stop = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    anims.current?.stop(); anims.current = null;
    travelLoop.current?.stop(); travelLoop.current = null;
    scale.stopAnimation(); fade.stopAnimation(); cue.stopAnimation(); travel.stopAnimation();
  }, [scale, fade, cue, travel]);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true; stop(); onDoneRef.current();
  }, [stop]);

  const tick = useCallback(() => {
    const e = clockElapsed(clock.current, now());
    const f = breathAt(e, total);
    if (f.phase === 'done') { finish(); return; }
    const prev = phaseRef.current;
    if (prev !== f.phase || forceRef.current) {
      forceRef.current = false;
      phaseRef.current = f.phase; setPhase(f.phase);
      const cueKind = cueFor(prev, f.phase);
        if (!reduce && cueKind) pulse(cueKind);
      anims.current?.stop();
      if (reduce) {
        anims.current = Animated.sequence([
          Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.delay(Math.max(0, f.phaseRemaining - 600)),
          Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }),
        ]);
      } else {
        const exhale = f.phase === 'exhale';
        cue.setValue(0);
        anims.current = Animated.parallel([
          Animated.timing(scale, { toValue: SCALE_AT[f.phase], duration: f.phaseRemaining, easing: EASE, useNativeDriver: true }),
          Animated.sequence([
            Animated.timing(cue, { toValue: 1, duration: 650, easing: EASE, useNativeDriver: true }),
            Animated.delay(Math.max(0, f.phaseRemaining - 1300)),
            Animated.timing(cue, { toValue: 0, duration: 650, easing: EASE, useNativeDriver: true }),
          ]),
          exhale
            ? Animated.sequence([Animated.delay(Math.max(0, f.phaseRemaining - 1600)), Animated.timing(fade, { toValue: 0, duration: 1600, easing: EASE, useNativeDriver: true })])
            : Animated.timing(fade, { toValue: 1, duration: 900, easing: EASE, useNativeDriver: true }),
        ]);
      }
      anims.current.start();
    }
    timer.current = setTimeout(tick, Math.max(16, Math.min(f.phaseRemaining, 250)));
  }, [total, reduce, finish, fade, cue, scale]);

  const run = useCallback(() => {
    if (doneRef.current) return;
    clock.current = clockRun(clock.current, now());
    forceRef.current = true; // re-animate the current phase on resume, without replaying its cue
    if (!reduce) {
      travelLoop.current?.stop();
      travel.setValue(0);
      travelLoop.current = Animated.loop(Animated.timing(travel, { toValue: 1, duration: TRAVEL_MS, easing: Easing.linear, useNativeDriver: true }));
      travelLoop.current.start();
    }
    if (timer.current) clearTimeout(timer.current);
    tick();
  }, [tick, reduce, travel]);

  const halt = useCallback(() => { clock.current = clockPause(clock.current, now()); stop(); }, [stop]);

  useEffect(() => {
    if (active) run(); else halt();
    return halt;
  }, [active, run, halt]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (!active || doneRef.current) return;
      if (s === 'active') run(); else halt();
    });
    return () => sub.remove();
  }, [active, run, halt]);

  const word = !reduce && phase && phase !== 'done' ? CUE_LABEL[phase] : '';
  const preparation = reduce ? 'Turning what you shared into insights for you.' : phase ? PREPARATION_LABEL[phase] : '';
  const cueOp = cue.interpolate({ inputRange: [0, 1], outputRange: [0, 0.92] });
  const A = size * 1.9;

  return (
    <View style={b.root} accessible accessibilityLiveRegion="polite" accessibilityLabel={[word, preparation].filter(Boolean).join('. ') || 'A moment before your reading'}>
      <Svg pointerEvents="none" width="100%" height="100%" style={b.haze}>
        <Defs>
          <RadialGradient id="tide-haze" cx="50%" cy="46%" r="70%">
            <Stop offset="0" stopColor="#8fa894" stopOpacity="0.22" />
            <Stop offset="0.6" stopColor="#5f7a74" stopOpacity="0.1" />
            <Stop offset="1" stopColor="#1c3242" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#tide-haze)" />
      </Svg>
      {!reduce ? <DepthField travel={travel} size={size} active={fade} /> : null}
      <Animated.View pointerEvents="none" style={[b.center, { opacity: fade, transform: [{ scale }] }]}>
        <Svg width={A} height={A} style={b.abs}>
          <Defs>
            <RadialGradient id="tide-aura" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#e9ae5c" stopOpacity="0.16" />
              <Stop offset="0.45" stopColor="#9fbccb" stopOpacity="0.12" />
              <Stop offset="1" stopColor="#9fbccb" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={A / 2} cy={A / 2} r={A / 2} fill="url(#tide-aura)" />
        </Svg>
        <View style={[b.orb, { width: size, height: size, borderRadius: size / 2 }]} />
        <View style={[b.orbInner, { width: size * 0.9, height: size * 0.9, borderRadius: size * 0.45 }]} />
      </Animated.View>
      <Animated.Text style={[b.word, { opacity: reduce ? fade : Animated.multiply(cueOp, fade) }]}>{word}</Animated.Text>
      <Animated.Text pointerEvents="none" style={[b.preparation, { top: '50%', marginTop: size * 0.62 + 28, opacity: reduce ? fade : cueOp }]}>
        {preparation}
      </Animated.Text>
      <Pressable testID="breathing-skip" accessibilityRole="button" accessibilityLabel="Skip to your reading" hitSlop={10} onPress={finish} style={b.skip}>
        <Text style={b.skipText}>Skip</Text>
      </Pressable>
    </View>
  );
}

const b = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  abs: { position: 'absolute' },
  haze: { position: 'absolute', left: 0, top: 0 },
  field: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  tunnel: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(216,230,236,0.9)' },
  streak: { position: 'absolute', height: 1.2, borderRadius: 1, backgroundColor: 'rgba(232,240,236,0.9)' },
  orb: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.32)', backgroundColor: 'rgba(216,230,236,0.05)' },
  orbInner: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(233,174,92,0.22)' },
  word: { position: 'absolute', color: '#fff', fontFamily: T.sans, fontSize: 17, letterSpacing: 0.6 },
  preparation: { position: 'absolute', left: 24, right: 24, color: '#fff', fontFamily: T.sans, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  skip: { position: 'absolute', bottom: 8, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  skipText: { color: '#fff', opacity: 0.5, fontFamily: T.sans, fontSize: 13 },
});

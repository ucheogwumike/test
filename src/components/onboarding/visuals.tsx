import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText, ClipPath } from 'react-native-svg';
import { AnimatedPath, buzz, EASE_OUT3, s as ks, T, useLater, useReduce } from './kit';
import { hexAlpha } from '../../constants/accentColors';

// Animated injects a native layout prop that is not a valid SVG attribute on web.
const WebCircle = React.forwardRef<React.ComponentRef<typeof Circle>, React.ComponentProps<typeof Circle> & { collapsable?: boolean }>(
  function WebCircle({ collapsable: _collapsable, ...props }, ref) {
    return <Circle {...props} ref={ref} />;
  },
);
const AnimatedCircle = Animated.createAnimatedComponent(Platform.OS === 'web' ? WebCircle : Circle);

/* ── count up (cubic ease-out, source countUp) ─────────────────────────── */
export function CountUp({ to, ms = 1400, dec = 0, suffix = '%', start, style, from = 0 }: {
  to: number; ms?: number; dec?: number; suffix?: string; start: boolean; style?: object; from?: number;
}) {
  const reduce = useReduce();
  const [v, setV] = useState(reduce ? to : from);
  useEffect(() => {
    if (reduce) { setV(to); return; }
    if (!start) return;
    let raf = 0; const t0 = Date.now();
    const f = () => { const k = Math.min(1, (Date.now() - t0) / ms); setV(to * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [start, to, ms, reduce]);
  return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}
    style={[{ width: '100%', textAlign: 'center', flexShrink: 1 }, style]}>{`${v.toFixed(dec)}${suffix}`}</Text>;
}

/* ── 100 dot grid ──────────────────────────────────────────────────────── */
export function DotGrid({ state, cell = 8, gap = 5 }: { state: ('idle' | 'lit' | 'gone')[]; cell?: number; gap?: number }) {
  return (
    <View accessible={false} style={{ width: 25 * cell + 24 * gap, flexDirection: 'row', flexWrap: 'wrap', gap, alignSelf: 'center', marginTop: 20 }}>
      {state.map((st, i) => (
        <View key={i} style={{ width: cell, height: cell, borderRadius: cell / 2, backgroundColor: st === 'lit' ? T.gold : 'rgba(255,255,255,0.18)', opacity: st === 'gone' ? 0.08 : 1, transform: [{ scale: st === 'lit' ? 1.15 : 1 }] }} />
      ))}
    </View>
  );
}

/* ── horizontal track (scaleX with left origin, 1.6s cubic-bezier(.3,0,.2,1)) ─ */
export function Track({ pct, color, start }: { pct: number; color: string; start: boolean }) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(reduce ? pct / 100 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(pct / 100); return; }
    if (!start) return;
    const a = Animated.timing(v, { toValue: pct / 100, duration: 1600, easing: Easing.bezier(0.3, 0, 0.2, 1), useNativeDriver: true });
    a.start(); return () => a.stop();
  }, [start, pct, reduce, v]);
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.14)', marginTop: 16, marginHorizontal: 40, overflow: 'hidden' }}>
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, right: 0, borderRadius: 4, backgroundColor: color, transformOrigin: 'left', transform: [{ scaleX: v }] }} />
    </View>
  );
}

/* ── chip threads (trigger screen) ─────────────────────────────────────── */
export function Threads({ points, w, h }: { points: [number, number][]; w: number; h: number }) {
  const reduce = useReduce();
  let len = 0;
  for (let k = 1; k < points.length; k++) len += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]) * 1.4 + 60;
  const dash = Math.max(400, Math.ceil(len));
  const v = useRef(new Animated.Value(reduce ? 0 : dash)).current;
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (reduce) { v.setValue(0); return; }
    v.setValue(dash);
    const a = Animated.timing(v, { toValue: 0, duration: 1000, easing: Easing.ease, useNativeDriver: false });
    a.start(); return () => a.stop();
  }, [key, reduce, v, dash]);
  let d = '';
  for (let k = 1; k < points.length; k++) {
    const [a, b] = [points[k - 1], points[k]];
    d += `M${a[0]} ${a[1]} Q${(a[0] + b[0]) / 2} ${Math.max(a[1], b[1]) + 26} ${b[0]} ${b[1]} `;
  }
  return (
    <Svg pointerEvents="none" width={w} height={h} style={[StyleSheet.absoluteFill, { zIndex: 0 }]}>
      {d ? <AnimatedPath d={d} fill="none" stroke="#e9ae5c" strokeWidth={1.8} strokeLinecap="round" strokeDasharray={`${dash} ${dash}`} strokeDashoffset={v} opacity={0.9} /> : null}
    </Svg>
  );
}

/* ── stress wave (notice) ──────────────────────────────────────────────── */
const WAVE_D = 'M0 100 C70 98 120 88 160 62 S228 6 258 14 S318 96 346 102';
const SEGS: number[][] = [[0, 100, 70, 98, 120, 88, 160, 62], [160, 62, 200, 36, 228, 6, 258, 14], [258, 14, 288, 22, 318, 96, 346, 102]];
const WAVE_PTS: { x: number; y: number; l: number }[] = (() => {
  const pts: { x: number; y: number; l: number }[] = []; let L = 0; let px = 0; let py = 100;
  SEGS.forEach((sg) => {
    for (let i = 0; i <= 120; i++) {
      const t = i / 120, u = 1 - t;
      const x = u * u * u * sg[0] + 3 * u * u * t * sg[2] + 3 * u * t * t * sg[4] + t * t * t * sg[6];
      const y = u * u * u * sg[1] + 3 * u * u * t * sg[3] + 3 * u * t * t * sg[5] + t * t * t * sg[7];
      L += Math.hypot(x - px, y - py); px = x; py = y; pts.push({ x, y, l: L });
    }
  });
  return pts;
})();
const WAVE_L = WAVE_PTS[WAVE_PTS.length - 1].l;
function wavePoint(f: number) {
  const target = f * WAVE_L; let lo = 0, hi = WAVE_PTS.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (WAVE_PTS[m].l < target) lo = m + 1; else hi = m; }
  return WAVE_PTS[lo];
}
export const NOTICE_POS: Record<string, number> = { 'I notice immediately': 0.2, "Usually, but sometimes it's too late": 0.52, "I don't notice until I crash": 0.86, "I'm honestly not sure": 0.5 };
export const NOTICE_LAB: Record<string, string> = { 'I notice immediately': 'You notice here', "Usually, but sometimes it's too late": 'Close to the top', "I don't notice until I crash": 'After the fall', "I'm honestly not sure": 'Somewhere along here' };
export function StressWave({ value, width, scale = 1 }: { value: string; width: number; scale?: number }) {
  const reduce = useReduce();
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const blink = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!value) return;
    const to = NOTICE_POS[value] ?? 0.5;
    if (reduce) { atRef.current = to; setAt(to); return; }
    const from = atRef.current; const t0 = Date.now(); let raf = 0;
    const f = () => { const k = Math.min(1, (Date.now() - t0) / 900); const e = 1 - Math.pow(1 - k, 3); atRef.current = from + (to - from) * e; setAt(atRef.current); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  useEffect(() => {
    blink.setValue(1);
    if (reduce || !value.startsWith("I'm honestly")) return;
    const a = Animated.loop(Animated.sequence([
      Animated.timing(blink, { toValue: 0.25, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      Animated.timing(blink, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
    ]));
    a.start(); return () => a.stop();
  }, [value, reduce, blink]);
  const q = wavePoint(at);
  const h = 120 * scale;
  return (
    <Svg width={width} height={h + 14} viewBox={`0 -4 346 ${124}`} style={{ overflow: 'visible' }} accessibilityLabel={value ? NOTICE_LAB[value] : 'Stress curve'}>
      <Path d={WAVE_D} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth={2} />
      <Path d={WAVE_D} fill="none" stroke="#e9ae5c" strokeWidth={2.5} strokeLinecap="round" strokeDasharray={`${WAVE_L}`} strokeDashoffset={WAVE_L * (1 - at)} />
      {value ? (
        <>
          <Circle cx={q.x} cy={q.y} r={16} fill="rgba(233,174,92,.25)" />
          <AnimatedCircle cx={q.x} cy={q.y} r={7} fill="#fff" opacity={blink} />
          <SvgText x={Math.max(50, Math.min(296, q.x))} y={q.y > 60 ? q.y - 16 : q.y + 28} fill="rgba(255,255,255,.75)" fontSize={12} fontFamily={T.sans} textAnchor="middle">{NOTICE_LAB[value]}</SvgText>
        </>
      ) : null}
    </Svg>
  );
}

/* ── become orb: six states ────────────────────────────────────────────── */
export type OrbState = '' | 'shut' | 'over' | 'irr' | 'pret' | 'reas' | 'diff';
function useLoop(on: boolean, make: (v: Animated.Value) => Animated.CompositeAnimation) {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduce();
  const makeRef = useRef(make); makeRef.current = make;
  useEffect(() => {
    v.setValue(0);
    if (!on || reduce) return;
    const a = makeRef.current(v); a.start(); return () => a.stop();
  }, [on, reduce, v]);
  return v;
}
function useTo(target: number, duration = 800, easing = Easing.bezier(0.3, 1.4, 0.5, 1)) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(target)).current;
  useEffect(() => {
    if (reduce) { v.setValue(target); return; }
    const a = Animated.timing(v, { toValue: target, duration, easing, useNativeDriver: true }); a.start(); return () => a.stop();
  }, [target, duration, reduce, v, easing]);
  return v;
}
export function BecomeOrb({ state, size = 120 }: { state: OrbState; size?: number }) {
  const k = size / 120;
  const coreScale = useTo(state === 'shut' ? 0.7 : state === 'diff' ? 1.15 : 1);
  const coreOpacity = useTo(state === 'shut' ? 0.7 : state === 'diff' ? 0.75 : 1, 600, Easing.ease);
  const shellOpacity = useTo(state === 'shut' ? 1 : state === 'pret' ? 0.6 : 0, 600, Easing.ease);
  const satOpacity = useTo(state === 'over' ? 1 : 0, 600, Easing.ease);
  const warm = useTo(state === 'irr' ? 1 : 0, 800, Easing.ease);
  const halo = useTo(state === 'pret' ? 1 : 0, 600, Easing.ease);
  const blur = useTo(state === 'diff' ? 1 : 0, 800, Easing.ease);
  const spin = useLoop(state === 'over', (v) => Animated.loop(Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true })));
  const jit = useLoop(state === 'over' || state === 'pret', (v) => Animated.loop(Animated.sequence([
    Animated.timing(v, { toValue: 1, duration: 0, useNativeDriver: true }), Animated.delay(state === 'pret' ? 100 : 125),
    Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }), Animated.delay(state === 'pret' ? 100 : 125)])));
  const flick = useLoop(state === 'irr', (v) => Animated.loop(Animated.sequence([
    Animated.timing(v, { toValue: 1, duration: 500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    Animated.timing(v, { toValue: 0, duration: 500, easing: Easing.inOut(Easing.ease), useNativeDriver: true })])));
  const r1 = useLoop(state === 'reas', (v) => Animated.loop(Animated.timing(v, { toValue: 1, duration: 2000, easing: Easing.out(Easing.ease), useNativeDriver: true })));
  const r2 = useLoop(state === 'reas', (v) => Animated.sequence([Animated.delay(1000), Animated.loop(Animated.timing(v, { toValue: 1, duration: 2000, easing: Easing.out(Easing.ease), useNativeDriver: true }))]));
  const jx = jit.interpolate({ inputRange: [0, 1], outputRange: [0, 1.5] });
  const jy = jit.interpolate({ inputRange: [0, 1], outputRange: [0, -1] });
  const ring = (v: Animated.Value) => ({ opacity: state === 'reas' ? v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }) : 0, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.5] }) }] });
  const C = 46 * k;
  const coreSvg = (id: string, a: string, b: string, c: string) => (
    <Svg width={C} height={C}><Defs><RadialGradient id={id} cx="35%" cy="30%" r="70%"><Stop offset="0" stopColor={a} /><Stop offset="0.6" stopColor={b} /><Stop offset="1" stopColor={c} /></RadialGradient></Defs><Circle cx={C / 2} cy={C / 2} r={C / 2} fill={`url(#${id})`} /></Svg>
  );
  const center = (w: number) => ({ position: 'absolute' as const, left: size / 2 - w / 2, top: size / 2 - w / 2, width: w, height: w, borderRadius: w / 2 });
  return (
    <View accessible={false} style={{ width: size, height: size, alignSelf: 'center' }}>
      <Animated.View style={[center(C), { borderWidth: 1.5, borderColor: 'rgba(233,174,92,0.7)' }, ring(r1)]} />
      <Animated.View style={[center(C), { borderWidth: 1.5, borderColor: 'rgba(233,174,92,0.7)' }, ring(r2)]} />
      <Animated.View style={[center(70 * k), { borderWidth: state === 'pret' ? 1 : 5 * k, borderColor: 'rgba(255,255,255,0.35)', opacity: shellOpacity, transform: [{ scale: state === 'shut' ? 0.95 : 1 }, { translateX: state === 'pret' ? jx : 0 }, { translateY: state === 'pret' ? jy : 0 }] }]} />
      <Animated.View style={[center(96 * k), { borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)', opacity: satOpacity, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
        <View style={{ position: 'absolute', top: -5, left: 48 * k - 4.5, width: 9, height: 9, borderRadius: 4.5, backgroundColor: T.gold }} />
      </Animated.View>
      <Animated.View style={[center(C + 16), { backgroundColor: 'rgba(255,255,255,0.18)', opacity: halo }]} />
      <Animated.View style={[center(C * 1.9), { backgroundColor: 'rgba(216,230,236,0.18)', opacity: blur }]} />
      <Animated.View style={[center(C * 1.45), { backgroundColor: 'rgba(216,230,236,0.25)', opacity: blur }]} />
      <Animated.View style={[center(C), { shadowColor: '#fff', shadowOpacity: 0.35, shadowRadius: 15, opacity: coreOpacity, transform: [{ scale: Animated.multiply(coreScale, flick.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] })) }, { translateX: state === 'over' ? jx : 0 }, { translateY: state === 'over' ? jy : 0 }] }]}>
        {coreSvg('orbc', '#ffffff', '#d8e6ec', '#9fbccb')}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: warm }]}>{coreSvg('orbw', '#fff3dc', '#f2b46a', '#c76a3a')}</Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: C / 2, backgroundColor: '#fff', opacity: flick.interpolate({ inputRange: [0, 1], outputRange: [0, 0.2] }) }]} />
      </Animated.View>
    </View>
  );
}

/* ── week circles (bridge, stat-46) ────────────────────────────────────── */
export function DayCircle({ label, on, size = 30 }: { label: string; on: boolean; size?: number }) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(on ? 1 : 0); return; }
    const a = Animated.timing(v, { toValue: on ? 1 : 0, duration: 500, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }); a.start(); return () => a.stop();
  }, [on, reduce, v]);
  return (
    <View style={{ alignItems: 'center', gap: 8, width: 36 }}>
      <View style={{ width: size, height: size }}>
        <View style={{ position: 'absolute', inset: 0, borderRadius: size / 2, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)' }} />
        <Animated.View style={{ position: 'absolute', inset: 0, borderRadius: size / 2, borderWidth: 1.5, borderColor: T.gold, backgroundColor: 'rgba(233,174,92,0.85)', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }} />
      </View>
      <Text style={{ color: '#fff', opacity: 0.85, fontSize: 12, fontFamily: T.sans }}>{label}</Text>
    </View>
  );
}

/* ── liquid tank ───────────────────────────────────────────────────────── */
export const tankWords = (v: number) => v <= 20 ? 'Running on empty' : v <= 40 ? 'Low, and you can feel it' : v <= 60 ? 'Running on reserve, but moving' : v <= 80 ? 'Enough for today' : 'Full, for now';
const TANK_RED = [214, 92, 74], TANK_AMBER = [233, 174, 92], TANK_GREEN = [108, 190, 132];
/** Pure: tank color for 0..100. Red near empty, amber in the middle, green near full. */
export function tankColorAt(value: number): string {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0)) / 100;
  return v <= 0.5 ? mix(TANK_RED, TANK_AMBER, v / 0.5) : mix(TANK_AMBER, TANK_GREEN, (v - 0.5) / 0.5);
}
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], k: number) => '#' + a.map((x, i) => Math.round(x + (b[i] - x) * k).toString(16).padStart(2, '0')).join('');
export function Tank({ value, onChange, onDragStateChange, height = 234 }: { value: number; onChange: (v: number) => void; onDragStateChange?: (dragging: boolean) => void; height?: number }) {
  const reduce = useReduce();
  const w = height * (150 / 234);
  const target = useRef(value); target.current = value;
  const [frame, setFrame] = useState({ shown: value, ph: 0, amp: 4 });
  const st = useRef({ shown: value, ph: 0, amp: 4 });
  useEffect(() => {
    if (reduce) { st.current.shown = value; setFrame({ ...st.current }); return; }
  }, [value, reduce]);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const f = () => {
      const c = st.current; const v = target.current;
      c.shown += (v - c.shown) * 0.12; c.ph += 0.06; c.amp += (Math.min(10, 4 + Math.abs(v - c.shown) * 0.6) - c.amp) * 0.05;
      setFrame({ ...c }); raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);
  const lastTen = useRef(Math.floor(value / 10));
  const onChangeRef = useRef(onChange); onChangeRef.current = onChange;
  const boxH = useRef(height); boxH.current = height;
  const dragRef = useRef(onDragStateChange); dragRef.current = onDragStateChange;
  const startY = useRef(0);
  useEffect(() => () => { dragRef.current?.(false); }, []);
  const setFromY = (y: number) => {
    const h = boxH.current;
    const nv = Math.max(0, Math.min(100, Math.round((1 - (y - h * 8 / 250) / (h * 234 / 250)) * 100)));
    if (Math.floor(nv / 10) !== lastTen.current) { lastTen.current = Math.floor(nv / 10); buzz('select'); }
    onChangeRef.current(nv);
  };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true, onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => {
      startY.current = e.nativeEvent.locationY;
      dragRef.current?.(true);
      setFromY(startY.current);
    },
    onPanResponderMove: (_, gesture) => setFromY(startY.current + gesture.dy),
    onPanResponderRelease: () => dragRef.current?.(false),
    onPanResponderTerminate: () => dragRef.current?.(false),
  })).current;
  const { shown, ph, amp } = frame;
  const y = 242 - shown / 100 * 234;
  let d = `M0 ${y}`, d2 = `M0 ${y + 4}`;
  for (let x = 0; x <= 160; x += 8) { d += ` L${x} ${(y + Math.sin(x / 22 + ph) * amp * 0.6).toFixed(1)}`; d2 += ` L${x} ${(y + 5 + Math.sin(x / 18 - ph * 1.3) * amp * 0.5).toFixed(1)}`; }
  const base = hexRgb(tankColorAt(shown));
  const hi = mix(base, [255, 255, 255], 0.28), lo = mix(base, [20, 30, 40], 0.35);
  return (
    <View testID="onboarding-energy-slider" accessible accessibilityRole="adjustable" accessibilityLabel="How full is your tank"
      accessibilityValue={{ min: 0, max: 100, now: value, text: `${value}. ${tankWords(value)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(0, Math.min(100, value + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))}
      style={[{ width: w, height }, Platform.OS === 'web' && ({ touchAction: 'none' } as object)]} {...pan.panHandlers}>
      <Svg width={w} height={height} viewBox="0 0 160 250" pointerEvents="none">
        <Defs>
          <ClipPath id="vessel"><Rect x="8" y="8" width="144" height="234" rx="40" /></ClipPath>
          <LinearGradient id="liq" x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor={hi} /><Stop offset="1" stopColor={lo} /></LinearGradient>
        </Defs>
        <Rect x="8" y="8" width="144" height="234" rx="40" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.35)" strokeWidth={1.5} />
        <Rect x="5" y="5" width="150" height="240" rx="43" fill="none" stroke={tankColorAt(shown)} strokeOpacity={0.45} strokeWidth={1.2} />
        <G clipPath="url(#vessel)">
          <Path d={`${d} L160 250 L0 250Z`} fill="url(#liq)" opacity={0.9} />
          <Path d={`${d2} L160 250 L0 250Z`} fill={hi} opacity={0.35} />
        </G>
        <SvgText x="80" y="140" textAnchor="middle" fill="#fff" fontSize={54} fontWeight="600" fontFamily={T.sansSemi}>{Math.round(shown)}</SvgText>
      </Svg>
    </View>
  );
}

/* ── night sky ─────────────────────────────────────────────────────────── */
function Star({ i, blink }: { i: number; blink: boolean }) {
  const v = useLoop(blink, (a) => Animated.loop(Animated.sequence([
    Animated.delay((i % 7) * 70),
    Animated.timing(a, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    Animated.timing(a, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true })])));
  return <Animated.View style={{ position: 'absolute', left: `${(i * 37) % 100}%`, top: `${((i * 53) % 88) + 4}%`, width: 2, height: 2, borderRadius: 1, backgroundColor: '#fff', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0.18] }) }} />;
}
function Cloud({ on, width, top, dur, offset, skyW }: { on: boolean; width: number; top: number; dur: number; offset: number; skyW: number }) {
  const reduce = useReduce();
  const op = useTo(on ? 1 : 0, 800, Easing.ease);
  const v = useLoop(on, (a) => { a.setValue(offset); return Animated.sequence([
    Animated.timing(a, { toValue: 1, duration: dur * (1 - offset), easing: Easing.linear, useNativeDriver: true }),
    Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 0, duration: 0, useNativeDriver: true }), Animated.timing(a, { toValue: 1, duration: dur, easing: Easing.linear, useNativeDriver: true })]))]); });
  return <Animated.View style={{ position: 'absolute', left: 0, top, width, height: 26, borderRadius: 20, backgroundColor: 'rgba(170,190,205,0.75)', opacity: op, transform: [{ translateX: reduce ? skyW / 2 - width / 2 : v.interpolate({ inputRange: [0, 1], outputRange: [-140, skyW] }) }] }} />;
}
export function Sky({ state, height = 118 }: { state: string; height?: number }) {
  const [w, setW] = useState(346);
  const shadeX = state === 'okay' ? 0.5 : state === 'barely' ? 0.16 : state === 'poorly' ? 0.35 : 1.1;
  const reduce = useReduce();
  const sv = useRef(new Animated.Value(shadeX)).current;
  useEffect(() => {
    if (reduce) { sv.setValue(shadeX); return; }
    const a = Animated.timing(sv, { toValue: shadeX, duration: 1000, easing: Easing.bezier(0.3, 0, 0.2, 1), useNativeDriver: true }); a.start(); return () => a.stop();
  }, [shadeX, reduce, sv]);
  const m = Math.min(62, height - 30);
  return (
    <View accessible={false} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginTop: 16, marginHorizontal: 22, height, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%"><Defs><LinearGradient id="skyg" x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor="#0f1f2b" /><Stop offset="1" stopColor="#1b3344" /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#skyg)" /></Svg>
      {Array.from({ length: 26 }, (_, i) => <Star key={i} i={i} blink={state === 'barely'} />)}
      <View style={{ position: 'absolute', left: w / 2 - m / 2, top: (height - m) / 2 - 6, width: m, height: m, borderRadius: m / 2, overflow: 'hidden', backgroundColor: '#f5ecd8', shadowColor: '#fff0c8', shadowOpacity: 0.45, shadowRadius: 15 }}>
        <Animated.View style={{ position: 'absolute', inset: 0, borderRadius: m / 2, backgroundColor: '#132836', transform: [{ translateX: Animated.multiply(sv, m) }] }} />
      </View>
      <Cloud on={state === 'poorly'} width={130} top={height * 0.34} dur={7000} offset={0} skyW={w} />
      <Cloud on={state === 'poorly'} width={90} top={height * 0.56} dur={10000} offset={0.4} skyW={w} />
    </View>
  );
}

/* ── time-of-day sky (hardest question) ─────────────────────────────────── */
export type DayTime = '' | 'morning' | 'midday' | 'evening' | 'night' | 'varies';
/** Adapter from the hardest answer to a sky mode. Unknown answers give the neutral sky. */
const DAY_TIME_MAP: Record<string, DayTime> = { 'Early morning': 'morning', Midday: 'midday', Evening: 'evening', Overnight: 'night', Varies: 'varies', 'It Varies': 'varies' };
export function dayTimeFor(answer: string): DayTime { return DAY_TIME_MAP[answer] ?? ''; }
const SUN_POS: Record<DayTime, [number, number, number]> = { '': [0.5, 0.62, 0], morning: [0.24, 0.5, 1], midday: [0.5, 0.2, 1], evening: [0.76, 0.66, 1], night: [0.5, 1.1, 0], varies: [0.4, 0.42, 0.85] };
export function TimeSky({ value, height = 112 }: { value: DayTime; height?: number }) {
  const [w, setW] = useState(346);
  const reduce = useReduce();
  const [sx, sy, so] = SUN_POS[value];
  const ease = Easing.bezier(0.3, 0, 0.2, 1);
  const anim = (v: Animated.Value, to: number) => (reduce ? (v.setValue(to), null) : Animated.timing(v, { toValue: to, duration: 900, easing: ease, useNativeDriver: true }));
  const vx = useRef(new Animated.Value(sx)).current, vy = useRef(new Animated.Value(sy)).current, vo = useRef(new Animated.Value(so)).current;
  const day = useRef(new Animated.Value(0)).current, dusk = useRef(new Animated.Value(0)).current, night = useRef(new Animated.Value(0)).current, moon = useRef(new Animated.Value(0)).current;
  const isNight = value === 'night', isVar = value === 'varies';
  useEffect(() => {
    const list = [anim(vx, sx), anim(vy, sy), anim(vo, so),
      anim(day, value === 'morning' || value === 'midday' ? 1 : isVar ? 0.5 : 0),
      anim(dusk, value === 'evening' ? 1 : value === 'morning' ? 0.35 : 0),
      anim(night, isNight ? 1 : isVar ? 0.5 : 0), anim(moon, isNight || isVar ? 1 : 0)].filter(Boolean) as Animated.CompositeAnimation[];
    const a = Animated.parallel(list); a.start(); return () => a.stop();
  }, [value, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const S = Math.min(44, height * 0.38);
  const layer = (c: string, op: Animated.Value) => <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c, opacity: op }]} />;
  const sunColor = value === 'evening' ? '#f0a35a' : '#f6d48a';
  return (
    <View accessible accessibilityLabel={value ? `Sky for ${value === 'night' ? 'late at night' : value}` : 'A quiet sky'} onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ marginTop: 16, marginHorizontal: 22, height, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: '#2b4859' }}>
      {layer('#6f9db4', day)}
      {layer('#a8695a', dusk)}
      {layer('#0f1f2b', night)}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: night }]}>
        {Array.from({ length: 18 }, (_, i) => <View key={i} style={{ position: 'absolute', left: `${(i * 37) % 100}%`, top: `${((i * 53) % 80) + 6}%`, width: 2, height: 2, borderRadius: 1, backgroundColor: '#fff', opacity: 0.6 }} />)}
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: -S / 2, top: -S / 2, width: S, height: S, borderRadius: S / 2, backgroundColor: sunColor, opacity: vo,
        shadowColor: sunColor, shadowOpacity: 0.6, shadowRadius: 18,
        transform: [{ translateX: Animated.multiply(vx, w) }, { translateY: Animated.multiply(vy, height) }] }} />
      <Animated.View style={{ position: 'absolute', left: (isVar ? w * 0.62 : w / 2) - S * 0.4, top: height * 0.32 - S * 0.4, width: S * 0.8, height: S * 0.8, opacity: moon }}>
        <View style={{ width: S * 0.8, height: S * 0.8, borderRadius: S * 0.4, backgroundColor: '#f2ead6', overflow: 'hidden' }}>
          <View style={{ position: 'absolute', left: S * 0.28, top: -S * 0.08, width: S * 0.8, height: S * 0.8, borderRadius: S * 0.4, backgroundColor: '#132634' }} />
        </View>
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.18, backgroundColor: 'rgba(10,22,30,0.35)' }} />
    </View>
  );
}

/* ── 24h day strip ─────────────────────────────────────────────────────── */
export const DAY_WIN: Record<string, [number, number]> = { 'Early morning': [16.7, 20.8], Midday: [37.5, 20.8], Evening: [75, 20.8], Overnight: [0, 20.8] };
export function DayStrip({ value }: { value: string }) {
  const reduce = useReduce();
  const [w, setW] = useState(346);
  const [l] = DAY_WIN[value] ?? [0, 20.8];
  const x = useRef(new Animated.Value(l)).current;
  const op = useTo(value ? 1 : 0, 400, Easing.ease);
  useEffect(() => {
    if (!value) return;
    if (reduce) { x.setValue(l); return; }
    const a = Animated.timing(x, { toValue: l, duration: 800, easing: Easing.bezier(0.3, 1.2, 0.4, 1), useNativeDriver: true }); a.start(); return () => a.stop();
  }, [l, value, reduce, x]);
  return (
    <View style={{ marginTop: 20, marginHorizontal: 22 }} accessible accessibilityLabel={value ? `Hard hours: ${value}` : 'Twenty four hour day'}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 26, borderRadius: 13, overflow: 'hidden' }}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%"><Defs><LinearGradient id="day" x1="0" x2="1" y1="0" y2="0">
          {[['0', '#0f1d27'], ['0.2', '#1f3d52'], ['0.4', '#7fa5b8'], ['0.55', '#c7dbe3'], ['0.72', '#7fa5b8'], ['0.85', '#1f3d52'], ['1', '#0f1d27']].map(([o, c]) => <Stop key={o} offset={o} stopColor={c} />)}
        </LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#day)" /></Svg>
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: w * 0.208, borderRadius: 13, backgroundColor: 'rgba(233,174,92,0.75)', opacity: op, transform: [{ translateX: x.interpolate({ inputRange: [0, 100], outputRange: [0, w] }) }] }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        {['12a', '6a', '12p', '6p', '12a'].map((t, i) => <Text key={i} style={{ color: '#fff', opacity: 0.7, fontSize: 11, fontFamily: T.sans }}>{t}</Text>)}
      </View>
    </View>
  );
}

/* ── corner row ────────────────────────────────────────────────────────── */
export const CORNER_INI: Record<string, string> = { 'A friend': 'Fr', 'My partner': 'Pa', 'A family member': 'Fa', 'A chaplain or faith leader': 'Ch', 'A therapist': 'Th' };
function Lander({ text }: { text: string }) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (reduce) return; const a = Animated.timing(v, { toValue: 1, duration: 600, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }); a.start(); return () => a.stop(); }, [reduce, v]);
  return (
    <Animated.View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#f3dfbf', alignItems: 'center', justifyContent: 'center', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-120, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
      <Text style={{ color: T.navy, fontSize: 11.5, fontFamily: T.sansSemi }}>{text}</Text>
    </Animated.View>
  );
}
const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase() ?? '').join('');
/** Preview of a confirmed contact. Only render once a real name and valid phone exist. */
export function CornerRow({ name }: { name: string }) {
  return (
    <View style={{ marginTop: 12, marginHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34 }} accessibilityLiveRegion="polite">
      <Lander key={initials(name)} text={initials(name)} />
      <Text numberOfLines={1} style={{ flex: 1, color: '#fff', opacity: 0.9, fontSize: 14, fontFamily: T.sansMed }}>{name.trim()} is in your corner</Text>
    </View>
  );
}

/* ── watch-row icons ───────────────────────────────────────────────────── */
export function WatchIcon({ kind, on }: { kind: 'clock' | 'pulse' | 'reach'; on: boolean }) {
  const spin = useLoop(on && kind === 'clock', (v) => Animated.loop(Animated.timing(v, { toValue: 1, duration: 3000, easing: Easing.linear, useNativeDriver: true })));
  const pulse = useLoop(on && kind === 'pulse', (v) => Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 1320, easing: Easing.inOut(Easing.ease), useNativeDriver: false }), Animated.delay(880)])));
  const blink = useLoop(on && kind === 'reach', (v) => Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 800, useNativeDriver: false }), Animated.timing(v, { toValue: 0, duration: 800, useNativeDriver: false })])));
  const reduce = useReduce();
  const props = { fill: 'none', stroke: '#fff', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <View style={{ width: 22, height: 22, marginTop: 1 }}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        {kind === 'clock' ? <Circle cx={12} cy={12} r={9} {...props} /> : null}
        {kind === 'pulse' ? <AnimatedPath d="M2 12h5l2-5 4 10 2-5h7" {...props} stroke={on ? T.gold : '#fff'} strokeDasharray="40" strokeDashoffset={on && !reduce ? pulse.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) : on ? 0 : 40} /> : null}
        {kind === 'reach' ? <>
          <Circle cx={9} cy={8} r={3.4} {...props} /><Path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" {...props} />
          <AnimatedPath d="M17 9c1.6 1 2.6 2.6 2.6 4.5" {...props} stroke={on ? T.gold : '#fff'} opacity={on ? blink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] }) : 1} />
        </> : null}
      </Svg>
      {kind === 'clock' ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M12 12V7" {...props} /></Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

/* ── word-by-word quote ────────────────────────────────────────────────── */
function Word({ w, delay, size }: { w: string; delay: number; size: number }) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (reduce) return; const a = Animated.timing(v, { toValue: 1, duration: 500, delay, easing: Easing.ease, useNativeDriver: true }); a.start(); return () => a.stop(); }, [delay, reduce, v]);
  return <Animated.Text style={[qs.word, { fontSize: size, lineHeight: size * 1.3, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>{w} </Animated.Text>;
}
export function WordQuote({ text, size = 31, start = 400, step = 85 }: { text: string; size?: number; start?: number; step?: number }) {
  const words = useMemo(() => `“${text}”`.split(' '), [text]);
  return (
    <View accessible accessibilityLabel={text} style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, marginHorizontal: 28 }}>
      {words.map((w, i) => <Word key={i} w={w} size={size} delay={start + i * step} />)}
    </View>
  );
}
const qs = StyleSheet.create({ word: { color: '#fff', fontFamily: T.serifItalic } });

/* ── breathing dot ─────────────────────────────────────────────────────── */
export function BreatheDot({ size = 10, period = 4000, color = '#bcd7e3' }: { size?: number; period?: number; color?: string }) {
  const v = useLoop(true, (a) => Animated.loop(Animated.sequence([
    Animated.timing(a, { toValue: 1, duration: period / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    Animated.timing(a, { toValue: 0, duration: period / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true })])));
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, shadowColor: color, shadowOpacity: 0.8, shadowRadius: 7, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }} />;
}

/* ── progress ring (stat-46) ───────────────────────────────────────────── */
export function Ring({ pct, start, size = 150 }: { pct: number; start: boolean; size?: number }) {
  const reduce = useReduce();
  const C = 326.7;
  const v = useRef(new Animated.Value(reduce ? C * (1 - pct) : C)).current;
  useEffect(() => {
    if (reduce) { v.setValue(C * (1 - pct)); return; }
    if (!start) return;
    const a = Animated.timing(v, { toValue: C * (1 - pct), duration: 1600, easing: Easing.bezier(0.3, 0, 0.2, 1), useNativeDriver: false }); a.start(); return () => a.stop();
  }, [start, pct, reduce, v]);
  return (
    <View style={{ width: size, height: size, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Circle cx={60} cy={60} r={52} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth={7} />
        <AnimatedCircle cx={60} cy={60} r={52} fill="none" stroke="#e9ae5c" strokeWidth={7} strokeLinecap="round" transform="rotate(-90 60 60)" strokeDasharray={`${C}`} strokeDashoffset={v} />
      </Svg>
      <CountUp to={pct * 100} start={start} style={{ color: '#fff', fontFamily: T.sansSemi, fontSize: size * 0.23, fontVariant: ['tabular-nums'] }} />
    </View>
  );
}

export { useLoop, useTo, EASE_OUT3, ks, useLater };

/* ── stat orb: a colored circle that houses a research figure. Slow breathing scale, static under reduced motion. ── */
export function StatOrb({ size, color = '#E8A030', ring, children, label }: { size: number; color?: string; ring?: string; children: React.ReactNode; label?: string }) {
  const enter = useTo(1, 900, Easing.bezier(0.2, 0.7, 0.2, 1));
  return (
    <View accessible accessibilityLabel={label} style={{ width: size * 1.22, height: size * 1.22, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: hexAlpha(ring ?? color, 0.85), backgroundColor: hexAlpha(color, 0.22), paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', opacity: enter }}>
        {children}
      </Animated.View>
    </View>
  );
}

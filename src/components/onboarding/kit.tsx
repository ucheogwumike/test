import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Keyboard,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { optionColor, selectedOptionColors } from './optionColors';
import { tactileSurface } from '../TactilePressable';

/* Source tokens (claude-onboarding-demo.html :root). RN Easing only, JS/native-driver Animated. */
export const T = {
  ink: '#FFFFFF',
  navy: '#1c3242',
  gold: '#e9ae5c',
  goldSoft: 'rgba(233,174,92,0.35)',
  glass: 'rgba(255,255,255,0.12)',
  glassLine: 'rgba(255,255,255,0.22)',
  sans: 'Figtree_400Regular',
  sansMed: 'Figtree_500Medium',
  sansSemi: 'Figtree_600SemiBold',
  sansBold: 'Figtree_700Bold',
  serifItalic: 'CormorantGaramond_500MediumItalic',
  serifItalicSemi: 'CormorantGaramond_600SemiBoldItalic',
  serifBold: 'CormorantGaramond_700Bold',
};
export const EASE_SRC = Easing.bezier(0.2, 0.7, 0.2, 1);
export const EASE_OUT3 = Easing.out(Easing.cubic);
// Animated supplies this native-only prop; SVG paths on web must not forward it to the DOM.
const WebPath = React.forwardRef<React.ComponentRef<typeof Path>, React.ComponentProps<typeof Path> & { collapsable?: boolean }>(
  function WebPath({ collapsable: _collapsable, ...props }, ref) {
    return <Path {...props} ref={ref} />;
  },
);
const AnimatedPath = Animated.createAnimatedComponent(Platform.OS === 'web' ? WebPath : Path);
export { AnimatedPath };

export function buzz(kind: 'light' | 'medium' | 'select' = 'light') {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'select') void Haptics.selectionAsync();
    else void Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  } catch { /* haptics optional */ }
}

export function useReduce(): boolean {
  return useReducedMotion();
}

/** Cancellable timers bound to the component lifetime (source `later`). Reduced motion: callers render settled state. */
export function useLater() {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current = []; }, []);
  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  }, []);
  const clearAll = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; }, []);
  return { later, clearAll };
}

/** Responsive vertical rhythm: 1 at 844pt tall, shrinks to ~0.8 on 780 / smaller phones. */
export function useFit() {
  const { height, width } = useWindowDimensions();
  const k = Math.max(0.68, Math.min(1, (height - 640) / 204));
  return { k, v: (n: number) => Math.round(n * (0.55 + 0.45 * k)), width, height };
}

/** `.in` — rise 12px + fade, 800ms, cubic-bezier(.2,.7,.2,1), per-element delay (seconds). */
export function Rise({ d = 0, style, children, testID }: { d?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode; testID?: string }) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    const a = Animated.timing(v, { toValue: 1, duration: 800, delay: d * 1000, easing: EASE_SRC, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [d, reduce, v]);
  return (
    <Animated.View testID={testID} style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Fade an element to a target opacity (source inline `transition:opacity`). */
export function FadeTo({ on, duration = 800, to = 1, from = 0, style, children, pointerEvents }: {
  on: boolean; duration?: number; to?: number; from?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode; pointerEvents?: 'auto' | 'none' | 'box-none';
}) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(on ? to : from)).current;
  useEffect(() => {
    if (reduce) { v.setValue(on ? to : from); return; }
    const a = Animated.timing(v, { toValue: on ? to : from, duration, easing: Easing.ease, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [on, to, from, duration, reduce, v]);
  return <Animated.View pointerEvents={pointerEvents ?? (on ? 'auto' : 'none')} style={[style, { opacity: v }]}>{children}</Animated.View>;
}

/** Source typewriter: 2 chars every 22ms after delay; untyped tail is present but invisible so layout never jumps. */
export function TypeText({ text, delay = 450, style, enabled = true }: { text: string; delay?: number; style?: StyleProp<TextStyle>; enabled?: boolean }) {
  const reduce = useReduce();
  const [i, setI] = useState(reduce || !enabled ? text.length : 0);
  useEffect(() => {
    if (reduce || !enabled) { setI(text.length); return; }
    setI(0);
    let n = 0;
    let t: ReturnType<typeof setTimeout>;
    const step = () => { n += 2; setI(n); if (n < text.length) t = setTimeout(step, 22); };
    t = setTimeout(step, delay);
    return () => clearTimeout(t);
  }, [text, delay, reduce, enabled]);
  return (
    <Text style={style} accessibilityLabel={text}>
      {text.slice(0, i)}
      <Text style={{ color: 'transparent' }}>{text.slice(i)}</Text>
    </Text>
  );
}

/** Readability treatment over the shared, continuously playing app background. */
export type SceneTone = 'base' | 'stat' | 'statb' | 'proof' | 'post' | 'set';
export function SceneBackground({ tone = 'base' }: { tone?: SceneTone }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, {
      backgroundColor: tone === 'stat' || tone === 'statb' ? 'rgba(10,20,27,0.22)' : 'rgba(10,20,27,0.10)',
    }]} />
  );
}

/** Text wordmark (no onboarding-specific logo asset reads well at this size on a dark glass bar). */
export function Logo({ height = 27 }: { height?: number }) {
  return (
    <Text style={{ fontFamily: T.sansBold, fontSize: height * 0.6, color: T.ink, letterSpacing: 0.4 }} accessibilityLabel="Reviel">
      Reviel
    </Text>
  );
}

/** `.bar` — back, logo, counter. */
export function Bar({ count, onBack, d = 0, center }: { count?: string; onBack?: () => void; d?: number; center?: React.ReactNode }) {
  return (
    <Rise d={d} style={s.bar}>
      <Pressable testID="onboarding-back-button" accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} hitSlop={12} style={s.backBtn} disabled={!onBack}>
        {onBack ? <Text style={s.backText}>{'←'}</Text> : null}
      </Pressable>
      {center ?? <Logo />}
      <Text style={s.count}>{count ?? ''}</Text>
    </Rise>
  );
}

/** `.bubble` — Reviel's glass line, typed. */
export function Bubble({ text, d = 0.15, type = true, typeDelay = 450, style }: { text: string; d?: number; type?: boolean; typeDelay?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Rise d={d} style={[s.bubble, style]}>
      <TypeText text={text} delay={typeDelay} enabled={type} style={s.bubbleText} />
    </Rise>
  );
}

/** `.cta` + `.skip` */
export function Cta({ label, onPress, wait, testID = 'onboarding-continue-button', variant = 'light', style }: {
  label: string; onPress: () => void; wait?: boolean; testID?: string; variant?: 'light' | 'outline' | 'dark'; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!wait }} disabled={wait}
      onPress={() => { buzz(); onPress(); }}
      style={({ pressed }) => [s.cta, variant === 'outline' && s.ctaOutline, variant === 'dark' && s.ctaDark, wait && { opacity: 0.35 }, !wait && variant === 'light' && s.ctaRaised, pressed && !wait && s.ctaPressed, style, tactileSurface(variant === 'light' ? 'raised' : 'soft', { pressed, disabled: wait }, variant === 'light' ? 'light' : 'glass')]}>
      {variant === 'light' ? <View pointerEvents="none" style={s.ctaSheen} /> : null}
      <Text style={[s.ctaText, variant !== 'light' && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}
export function Skip({ onPress, label = 'Skip' }: { onPress: () => void; label?: string }) {
  return (
    <Pressable testID="onboarding-skip-button" accessibilityRole="button" onPress={onPress} hitSlop={8}
      style={({ pressed }) => [s.skip, pressed && { backgroundColor: 'rgba(255,255,255,0.2)' }, tactileSurface('soft', { pressed })]}>
      <Text style={s.skipText}>{label}</Text>
    </Pressable>
  );
}

/** Ripple ring from the touch point (source `.ripple`, 1s ease-out to scale 2.6). */
function Ripple({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  const doneRef = useRef(onDone); doneRef.current = onDone;
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, duration: 1000, easing: Easing.out(Easing.ease), useNativeDriver: true });
    a.start(() => doneRef.current());
    return () => a.stop();
  }, [v]);
  return (
    <Animated.View pointerEvents="none" style={[s.ripple, { left: x - 30, top: y - 30, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 2.6] }) }] }]} />
  );
}
export function useRipples() {
  const reduce = useReduce();
  const [list, setList] = useState<{ id: number; x: number; y: number }[]>([]);
  const n = useRef(0);
  const add = useCallback((e?: GestureResponderEvent, fallback?: { x: number; y: number }) => {
    if (reduce) return;
    const x = e?.nativeEvent.locationX ?? fallback?.x ?? 0; const y = e?.nativeEvent.locationY ?? fallback?.y ?? 0;
    const id = ++n.current;
    setList((l) => [...l, { id, x, y }]);
  }, [reduce]);
  const node = list.map((r) => <Ripple key={r.id} x={r.x} y={r.y} onDone={() => setList((l) => l.filter((q) => q.id !== r.id))} />);
  return { add, node };
}

/** 5s ease-in-out bob (0 -> -4px -> 0) sampled with the source's negative delay of -i*.7s as a phase. */
function bobRange(index: number) {
  const phase = ((index * 0.7) % 5) / 5;
  const inputRange: number[] = []; const outputRange: number[] = [];
  for (let k = 0; k <= 20; k++) {
    const t = k / 20; const p = (t + phase) % 1;
    inputRange.push(t);
    outputRange.push(-4 * (0.5 - 0.5 * Math.cos(p * 2 * Math.PI)));
  }
  return { inputRange, outputRange };
}

/** `.chip` — bobbing glass chip; stills when selected; ripple from the finger. */
export function Chip({ label, on, onPress, index, bob = false, onLayout, compact, multiple = true }: {
  label: string; on: boolean; onPress: () => void; index: number; bob?: boolean; onLayout?: (e: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } }) => void; compact?: boolean; multiple?: boolean;
}) {
  const color = optionColor(label, multiple);
  const selectedColors = selectedOptionColors(color);
  const reduce = useReduce();
  const bobV = useRef(new Animated.Value(0)).current;
  const { add, node } = useRipples();
  useEffect(() => {
    if (!bob || reduce || on) { bobV.stopAnimation(); bobV.setValue(0); return; }
    // phase offset: animation-delay -i*.7s on a 5s ease-in-out loop
    bobV.setValue(0);
    const a = Animated.loop(Animated.timing(bobV, { toValue: 1, duration: 5000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => { a.stop(); };
  }, [bob, reduce, on, bobV]);
  const ty = bobV.interpolate(bobRange(index));
  return (
    <Animated.View onLayout={onLayout} style={{ maxWidth: '100%', transform: [{ translateY: ty }], zIndex: 2 }}>
      <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} accessibilityLabel={label}
        onPress={(e) => { Keyboard.dismiss(); add(e); buzz(); onPress(); }}
        style={({ pressed }) => [s.chip, compact && { paddingVertical: 10 }, on ? [s.chipOn, { backgroundColor: selectedColors[1], borderColor: 'rgba(255,255,255,0.95)' }] : s.chipRest, pressed && { transform: [{ scale: 0.95 }, { translateY: 1 }], opacity: 0.94 }]}>
        {on ? <LinearGradient pointerEvents="none" colors={selectedColors} locations={[0, 0.55, 1]} style={[s.selectedSurface, { borderRadius: 11 }]} /> : null}
        {on ? <View pointerEvents="none" style={s.chipMark}>
          <DrawnTick on color="#fff" size={12} />
        </View> : null}
        <Text style={[s.chipText, on && { color: T.navy }]}>{label}</Text>
        {node}
      </Pressable>
    </Animated.View>
  );
}

/** Drawn tick (source `.mk svg` stroke-dashoffset 24 -> 0, .45s .1s). */
export function DrawnTick({ on, size = 14, color = T.navy, width = 3 }: { on: boolean; size?: number; color?: string; width?: number }) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(on ? 0 : 24)).current;
  useEffect(() => {
    if (reduce) { v.setValue(on ? 0 : 24); return; }
    const a = Animated.timing(v, { toValue: on ? 0 : 24, duration: 450, delay: on ? 100 : 0, easing: Easing.ease, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [on, reduce, v]);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <AnimatedPath d="M5.5 12.5l4.2 4.2 8.8-9.4" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="24" strokeDashoffset={v} />
    </Svg>
  );
}

/** `.opt` row with circle/square mark. */
export function Opt({ label, sub, on, onPress, square, markFirst, style, testID, compact }: {
  label: string; sub?: string; on: boolean; onPress: (e: GestureResponderEvent) => void; square?: boolean; markFirst?: boolean; style?: StyleProp<ViewStyle>; testID?: string; compact?: boolean;
}) {
  const color = optionColor(label, !!square);
  const selectedColors = selectedOptionColors(color);
  const mark = (
    <View style={[s.mk, s.optionMark, markFirst && { left: 14, right: undefined }, square && { borderRadius: 6 }, on && { backgroundColor: T.navy, borderColor: T.navy }]}>
      {on ? <DrawnTick on color="#fff" /> : null}
    </View>
  );
  return (
    <Pressable testID={testID} accessibilityRole={square ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} accessibilityLabel={sub ? `${label}. ${sub}` : label}
      onPress={(e) => { Keyboard.dismiss(); buzz(); onPress(e); }}
      style={({ pressed }) => [s.opt, compact && { minHeight: 44, paddingVertical: 8 }, on ? [s.optOn, { backgroundColor: selectedColors[1], borderColor: 'rgba(255,255,255,0.95)' }] : s.optRest, pressed && { transform: [{ scale: 0.975 }, { translateY: 1 }], opacity: 0.95 }, style]}>
      {on ? <LinearGradient pointerEvents="none" colors={selectedColors} locations={[0, 0.55, 1]} style={[s.selectedSurface, { borderRadius: 13 }]} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[s.optText, on && { color: T.navy }]}>{label}</Text>
        {sub ? <Text style={[s.optSub, on && { opacity: 1, color: T.navy }]}>{sub}</Text> : null}
      </View>
      {on ? mark : null}
    </Pressable>
  );
}

/** `.area` — grows with content up to 140. */
export function Area({ value, onChangeText, placeholder, testID, label }: { value: string; onChangeText: (t: string) => void; placeholder: string; testID?: string; label: string }) {
  const [h, setH] = useState(62);
  const [focus, setFocus] = useState(false);
  return (
    <TextInput testID={testID} accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder}
      placeholderTextColor="rgba(255,255,255,0.4)" selectionColor={T.gold} multiline
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      onContentSizeChange={(e) => setH(Math.max(62, Math.min(140, e.nativeEvent.contentSize.height + 28)))}
      style={[s.input, { height: h, textAlignVertical: 'top' }, focus && s.inputFocus]} />
  );
}

export const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, minHeight: 44 },
  backBtn: { width: 56, height: 44, justifyContent: 'center' },
  backText: { color: '#fff', fontSize: 21, fontFamily: T.sans },
  count: { width: 56, textAlign: 'right', color: '#fff', opacity: 0.85, fontSize: 13, fontFamily: T.sans, fontVariant: ['tabular-nums'] },
  bubble: { marginTop: 18, marginHorizontal: 22, paddingVertical: 15, paddingHorizontal: 18, backgroundColor: T.glass, borderWidth: 1, borderColor: T.glassLine, borderRadius: 18 },
  bubbleText: { color: '#fff', fontFamily: T.sans, fontSize: 15, lineHeight: 22.5 },
  q: { marginTop: 22, marginHorizontal: 22, color: '#fff', fontFamily: T.sansSemi, fontSize: 25, lineHeight: 32 },
  hint: { marginTop: 8, marginHorizontal: 22, color: '#fff', opacity: 0.82, fontFamily: T.sans, fontSize: 13, lineHeight: 19.5 },
  label: { marginTop: 18, marginBottom: 8, marginHorizontal: 22, color: '#fff', opacity: 0.85, fontFamily: T.sans, fontSize: 13 },
  input: { marginHorizontal: 22, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', fontFamily: T.sans, fontSize: 16, paddingVertical: 14, paddingHorizontal: 16, minHeight: 52 },
  inputFocus: { borderColor: 'rgba(233,174,92,0.8)' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16, marginHorizontal: 22 },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'visible' },
  chipOn: { shadowColor: '#06121a', shadowOpacity: 0.3, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  chipText: { color: '#fff', fontFamily: T.sansMed, fontSize: 15, flexShrink: 1, textAlign: 'center' },
  chipMark: { position: 'absolute', left: 4, top: '50%', marginTop: -7, width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: T.navy },
  selectedSurface: { position: 'absolute', top: 1, bottom: 1, left: 1, right: 1 },
  ripple: { position: 'absolute', width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, borderColor: 'rgba(233,174,92,0.8)', zIndex: 1 },
  opts: { gap: 10, marginTop: 16, marginHorizontal: 22 },
  opt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 50, paddingVertical: 11, paddingHorizontal: 44, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.26)', backgroundColor: 'rgba(255,255,255,0.12)' },
  optOn: { shadowColor: '#06121a', shadowOpacity: 0.34, shadowRadius: 12, shadowOffset: { width: 0, height: 7 }, elevation: 6 },
  optRest: { shadowColor: '#06121a', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  chipRest: { shadowColor: '#06121a', shadowOpacity: 0.16, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  ctaRaised: { borderBottomWidth: 3, borderBottomColor: '#cfd9de', shadowColor: '#06121a', shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  ctaPressed: { transform: [{ translateY: 2 }, { scale: 0.985 }], borderBottomWidth: 1, shadowOpacity: 0.16, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  ctaSheen: { position: 'absolute', top: 0, left: 24, right: 24, height: 1.5, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.95)' },
  optText: { color: '#fff', fontFamily: T.sansMed, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  optSub: { color: '#fff', opacity: 0.85, fontFamily: T.sans, fontSize: 13, marginTop: 2, textAlign: 'center' },
  optionMark: { position: 'absolute', right: 14, top: '50%', marginTop: -11 },
  mk: { width: 22, height: 22, borderWidth: 1.6, borderColor: 'rgba(255,255,255,0.75)', borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  foot: { marginTop: 'auto', paddingHorizontal: 22, paddingTop: 16, alignItems: 'center', gap: 10 },
  cta: { alignSelf: 'stretch', height: 56, borderRadius: 28, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  ctaOutline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)' },
  ctaDark: { backgroundColor: '#000' },
  ctaText: { color: T.navy, fontFamily: T.sansSemi, fontSize: 17 },
  skip: { paddingVertical: 10, paddingHorizontal: 24, minHeight: 44, minWidth: 96, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  skipText: { color: '#fff', fontFamily: T.sansSemi, fontSize: 15 },
  fine: { color: '#fff', fontSize: 12.5, opacity: 0.72, textAlign: 'center', lineHeight: 18, fontFamily: T.sans },
  eyebrow: { color: '#fff', fontSize: 12, letterSpacing: 2.4, textTransform: 'uppercase', opacity: 0.8, fontFamily: T.sansMed },
  card: { marginTop: 22, marginHorizontal: 30, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  cardText: { color: '#fff', textAlign: 'center', fontFamily: T.sans, fontSize: 16, lineHeight: 24.8 },
  big: { color: '#fff', fontFamily: T.sansSemi, fontSize: 76, lineHeight: 80, textAlign: 'center', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  statT: { marginTop: 14, marginHorizontal: 34, color: '#fff', textAlign: 'center', fontFamily: T.sansMed, fontSize: 19, lineHeight: 27.5 },
  statS: { marginTop: 12, marginHorizontal: 34, color: '#fff', textAlign: 'center', opacity: 0.78, fontFamily: T.sans, fontSize: 15, lineHeight: 22.5 },
  cite: { marginTop: 16, marginHorizontal: 34, color: '#fff', textAlign: 'center', opacity: 0.68, fontFamily: T.sans, fontSize: 12, lineHeight: 18 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 26, marginHorizontal: 30 },
  ph: { marginTop: 12, marginHorizontal: 26, color: '#fff', fontFamily: T.serifBold, fontSize: 38, lineHeight: 42.5 },
  pp: { marginTop: 18, marginHorizontal: 26, color: '#fff', opacity: 0.82, fontFamily: T.sans, fontSize: 15, lineHeight: 24 },
  pcard: { marginTop: 22, marginHorizontal: 26, paddingVertical: 20, paddingHorizontal: 22, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  pcardText: { color: '#fff', fontFamily: T.sans, fontSize: 15.5, lineHeight: 25.5 },
});

/** Source `.scene` enter + leave: 550ms opacity (ease) and 26px translateX (cubic-bezier(.2,.7,.2,1)).
 *  The outgoing scene stays mounted (state intact) with touches disabled, then unmounts so its timers cancel. */
export function Scene({ leaving, dir, onGone, children }: { leaving: boolean; dir: 1 | -1; onGone: () => void; children: React.ReactNode }) {
  const reduce = useReduce();
  const enterDir = useRef(dir).current;
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const gone = useRef(onGone); gone.current = onGone;
  useEffect(() => {
    if (reduce) return;
    const a = Animated.timing(v, { toValue: 1, duration: 550, easing: EASE_SRC, useNativeDriver: true });
    a.start(); return () => a.stop();
  }, [reduce, v]);
  useEffect(() => {
    if (!leaving) return;
    if (reduce) { gone.current(); return; }
    v.stopAnimation();
    const a = Animated.timing(v, { toValue: 2, duration: 550, easing: EASE_SRC, useNativeDriver: true });
    a.start(() => gone.current()); return () => a.stop();
  }, [leaving, reduce, v]);
  return (
    <Animated.View pointerEvents={leaving ? 'none' : 'auto'} importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={leaving}
      style={[StyleSheet.absoluteFill, { zIndex: leaving ? 0 : 1, opacity: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
        transform: [{ translateX: v.interpolate({ inputRange: [0, 1, 2], outputRange: [26 * enterDir, 0, -26 * dir] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Question size that keeps custom visuals on-screen on 780pt-tall phones. */
export const qz = (k: number) => (k < 0.85 ? { fontSize: 22, lineHeight: 28 } : null);

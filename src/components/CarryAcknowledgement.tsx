import React, { useEffect, useRef } from 'react';
import { AppState, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';

/** Total automatic acknowledgement before the first onboarding question. */
export const ACK_MS = 4800;

export type AckLoad = { id: string; label: string; width: number; color: string };

/** Selected loads rise from the pile to the centre, glow warmly, and Reviel acknowledges them. No controls. */
export function CarryAcknowledgement({ loads, ink, paper, sand, reduceMotion, onDone }: {
  loads: AckLoad[]; ink: string; paper: string; sand: string; reduceMotion: boolean; onDone: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const scrim = useSharedValue(reduceMotion ? 1 : 0);
  const glow = useSharedValue(reduceMotion ? 1 : 0);
  const words = useSharedValue(reduceMotion ? 1 : 0);
  const doneRef = useRef(onDone); doneRef.current = onDone;

  useEffect(() => {
    if (reduceMotion) return;
    scrim.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) });
    glow.value = withDelay(1100, withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.sin) }));
    words.value = withDelay(1500, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [glow, reduceMotion, scrim, words]);

  // Active-time timer: pauses while backgrounded, cleared on unmount, fires once.
  useEffect(() => {
    let remaining = ACK_MS;
    let started = Date.now();
    let fired = false;
    let t: ReturnType<typeof setTimeout> | null = setTimeout(fire, remaining);
    function fire() { if (fired) return; fired = true; doneRef.current(); }
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { if (!t && !fired) { started = Date.now(); t = setTimeout(fire, remaining); } }
      else if (t) { clearTimeout(t); t = null; remaining = Math.max(400, remaining - (Date.now() - started)); }
    });
    return () => { if (t) clearTimeout(t); sub.remove(); };
  }, []);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.7 + glow.value * 0.3 }] }));
  const wordStyle = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: (1 - words.value) * 10 }] }));
  const G = Math.min(width * 1.1, 460);

  return (
    <View testID="carry-acknowledgement" style={StyleSheet.absoluteFill} accessibilityViewIsModal
      accessible accessibilityLiveRegion="polite"
      accessibilityLabel={`You don't have to hold it all at once. Reviel will help you understand what you are carrying: ${loads.map((l) => l.label).join(', ')}.`}>
      <Animated.View style={[StyleSheet.absoluteFill, a.scrim, scrimStyle]} />
      <View style={a.center}>
        <Animated.View pointerEvents="none" style={[a.glow, { width: G, height: G }, glowStyle]}>
          <Svg width={G} height={G}>
            <Defs>
              <RadialGradient id="carry-warm" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={sand} stopOpacity="0.42" />
                <Stop offset="0.5" stopColor={sand} stopOpacity="0.12" />
                <Stop offset="1" stopColor={sand} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx={G / 2} cy={G / 2} r={G / 2} fill="url(#carry-warm)" />
          </Svg>
        </Animated.View>
        <View style={a.cluster}>
          {loads.map((l, i) => (
            <RisingPill key={l.id} load={l} index={i} from={height * 0.42} ink={ink} paper={paper} reduceMotion={reduceMotion} />
          ))}
        </View>
        <Animated.View style={[a.words, wordStyle]}>
          <Text accessibilityRole="header" style={[a.title, { color: paper }]}>You don’t have to hold it all at once.</Text>
          <Text style={[a.sub, { color: paper }]}>Reviel will help you understand what you are carrying.</Text>
        </Animated.View>
      </View>
    </View>
  );
}

function RisingPill({ load, index, from, ink, paper, reduceMotion }: { load: AckLoad; index: number; from: number; ink: string; paper: string; reduceMotion: boolean }) {
  const p = useSharedValue(reduceMotion ? 1 : 0);
  const warm = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    p.value = withDelay(200 + index * 110, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
    warm.value = withDelay(1300 + index * 80, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }));
    const h = setTimeout(() => {
      if (Platform.OS !== 'web' && AppState.currentState === 'active') {
        void Haptics.selectionAsync().catch(() => undefined);
      }
    }, 1250 + index * 110);
    return () => clearTimeout(h);
  }, [index, p, reduceMotion, warm]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.4 + p.value * 0.6,
    transform: [{ translateY: (1 - p.value) * from }, { rotate: `${(1 - p.value) * (index % 2 ? 8 : -8)}deg` }],
  }));
  const halo = useAnimatedStyle(() => ({ opacity: warm.value * 0.35 }));
  return (
    <Animated.View style={[{ width: load.width }, style]}>
      <Animated.View style={[a.pillHalo, { backgroundColor: load.color }, halo]} />
      <LinearGradient colors={[mix(load.color, paper, 0.36), load.color, mix(load.color, ink, 0.24)]} locations={[0, 0.42, 1]}
        start={{ x: 0.1, y: 0 }} end={{ x: 0.85, y: 1 }} style={a.pill}>
        <Text numberOfLines={1} style={[a.pillText, { color: ink }]}>{load.label}</Text>
      </LinearGradient>
    </Animated.View>
  );
}

function mix(color: string, tint: string, amount: number) {
  const ch = (v: string) => [1, 3, 5].map((o) => parseInt(v.slice(o, o + 2), 16));
  if (!color.startsWith('#') || !tint.startsWith('#')) return color;
  const b = ch(color), t = ch(tint);
  return `rgb(${b.map((c, i) => Math.round(c + (t[i] - c) * amount)).join(', ')})`;
}

const a = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(12,32,46,0.82)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  glow: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  cluster: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, maxWidth: 360 },
  pillHalo: { position: 'absolute', left: -6, right: -6, top: -6, bottom: -6, borderRadius: 30, shadowColor: '#F2C46D', shadowOpacity: 0.7, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, opacity: 0, transform: [{ scale: 1 }] },
  pill: { height: 44, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  pillText: { fontFamily: 'Archivo_600SemiBold', fontSize: 12 },
  words: { marginTop: 34, alignItems: 'center', gap: 10 },
  title: { fontFamily: 'CanelaTextMedium', fontSize: 27, lineHeight: 34, textAlign: 'center', maxWidth: 320 },
  sub: { fontFamily: 'Archivo_400Regular', fontSize: 14, lineHeight: 20, textAlign: 'center', opacity: 0.84, maxWidth: 300 },
});

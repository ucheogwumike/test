import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, Polygon, Rect, Stop } from 'react-native-svg';
import Animated, { Extrapolation, interpolate, useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

export type Clock = SharedValue<number>;
export const INK = '#243E4F';
export const INK_SOFT = '#5C7383';
export const SAND = '#D6B363';
export const TEAL = '#5FA39A';
export const LAV = '#9C8CC4';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** 1.5px settle tap, 90ms, used for card landing and connection settle. */
export function jolt(t: number, at: number) {
  'worklet';
  return interpolate(t, [at, at + 30, at + 90], [0, 1.6, 0], Extrapolation.CLAMP);
}

/** Enter from depth: opacity, lift, tilt flattening. */
export function Rise({ clock, at, dy = 16, tilt = 14, land, style, children }: {
  clock: Clock; at: number; dy?: number; tilt?: number; land?: boolean; style?: object; children: React.ReactNode;
}) {
  const st = useAnimatedStyle(() => {
    const t = clock.value;
    const p = interpolate(t, [at, at + 560], [0, 1], Extrapolation.CLAMP);
    const e = 1 - Math.pow(1 - p, 3);
    const j = land ? jolt(t, at + 560) : 0;
    return {
      opacity: interpolate(p, [0, 0.4], [0, 1], Extrapolation.CLAMP),
      transform: [{ perspective: 700 }, { translateY: (1 - e) * dy + j }, { rotateX: `${(1 - e) * tilt}deg` }, { scale: 0.96 + 0.04 * e }],
    };
  });
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** Localized, brief shake on a haptic beat: decaying oscillation over ~320ms. */
export function shakeX(t: number, at: number, amp: number) {
  'worklet';
  if (t < at || t > at + 320) return 0;
  const k = (t - at) / 320;
  return Math.sin((t - at) / 18) * amp * (1 - k) * (1 - k);
}

export function Shake({ clock, at, amp = 5, style, children }: {
  clock: Clock; at: number; amp?: number; style?: object; children: React.ReactNode;
}) {
  const st = useAnimatedStyle(() => {
    const x = shakeX(clock.value, at, amp);
    return { transform: [{ translateX: x }, { rotateZ: `${x * 0.35}deg` }] };
  });
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** Dimensional calendar card with an evening event. */
export function Calendar3D({ clock, at }: { clock: Clock; at: number }) {
  return (
    <Rise clock={clock} at={at} dy={24} tilt={22} land style={{ alignItems: 'center' }}>
      <View style={o.calWrap}>
        <View style={[o.tileEdge, { backgroundColor: '#D3DDE4' }]} />
        <LinearGradient colors={['#FFFFFF', '#F1F5F8']} style={o.cal}>
          <View style={o.calHead}>
            <Text style={o.calDay}>WED</Text>
            <Text style={o.calNum}>14</Text>
          </View>
          <View style={o.calBody}>
            <View style={[o.ev, { backgroundColor: '#E6F1EF', borderLeftColor: TEAL }]}><View style={[o.evBar, { width: '65%' }]} /></View>
            <View style={[o.ev, { backgroundColor: '#E9EFF3', borderLeftColor: '#8EABC4' }]}><View style={[o.evBar, { width: '45%' }]} /></View>
            <View style={[o.ev, { backgroundColor: '#F7F0DF', borderLeftColor: SAND }]}><View style={[o.evBar, { width: '75%' }]} /></View>
          </View>
        </LinearGradient>
      </View>
      <ContactShadow w={104} o={0.1} />
    </Rise>
  );
}

export function ContactShadow({ w, o = 0.16 }: { w: number; o?: number }) {
  return (
    <View pointerEvents="none" style={{ width: w, height: 14, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: w, height: 10, borderRadius: w, backgroundColor: INK, opacity: o * 0.45 }} />
      <View style={{ position: 'absolute', width: w * 0.6, height: 6, borderRadius: w, backgroundColor: INK, opacity: o }} />
    </View>
  );
}

/** Generic smartwatch, extruded case + band, live tilt. */
export function Watch({ clock, at }: { clock: Clock; at: number }) {
  const st = useAnimatedStyle(() => {
    const t = clock.value;
    const p = interpolate(t, [at, at + 900], [0, 1], Extrapolation.CLAMP);
    const e = 1 - Math.pow(1 - p, 3);
    const sway = Math.sin(t / 900) * 3;
    return {
      opacity: interpolate(p, [0, 0.3], [0, 1], Extrapolation.CLAMP),
      transform: [{ perspective: 600 }, { translateY: (1 - e) * 26 + jolt(t, at + 900) }, { rotateY: `${-24 + sway + (1 - e) * -20}deg` }, { rotateX: `${10 + (1 - e) * 14}deg` }],
    };
  });
  const ring = useAnimatedProps(() => ({
    strokeDashoffset: interpolate(clock.value, [at + 700, at + 2000], [119, 30], Extrapolation.CLAMP),
  }));
  return (
    <View style={{ alignItems: 'center' }}>
      <Animated.View style={[{ alignItems: 'center' }, st]}>
        <LinearGradient colors={['#3A5566', INK]} style={o.bandTop} />
        <View style={o.caseWrap}>
          <View style={o.caseExtrude} />
          <LinearGradient colors={['#E9EEF2', '#B7C5CF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={o.caseBody}>
            <LinearGradient colors={['#1D3442', '#0F2230']} style={o.screen}>
              <Svg width={58} height={58} style={StyleSheet.absoluteFill}>
                <Circle cx={29} cy={29} r={19} stroke="rgba(255,255,255,0.12)" strokeWidth={4} fill="none" />
                {/* @ts-ignore animated props */}
                <AnimatedPath animatedProps={ring} d="M29 10 a19 19 0 1 1 -0.01 0" stroke={SAND} strokeWidth={4} strokeLinecap="round" fill="none" strokeDasharray="119 119" />
              </Svg>
              <Text style={o.screenNum}>7h</Text>
              <Text style={o.screenSub}>sleep</Text>
            </LinearGradient>
            <View style={o.crown} />
          </LinearGradient>
        </View>
        <LinearGradient colors={[INK, '#3A5566']} style={o.bandBot} />
      </Animated.View>
      <ContactShadow w={78} />
    </View>
  );
}

/** Small sensor tile with extruded edge, perspective tilt. */
export function SensorTile({ clock, at, label, value, unit, color, children }: {
  clock: Clock; at: number; label: string; value: string; unit: string; color: string; children?: React.ReactNode;
}) {
  return (
    <Rise clock={clock} at={at} dy={22} tilt={22} land style={{ alignItems: 'center' }}>
      <View style={o.tileWrap}>
        <View style={[o.tileEdge, { backgroundColor: '#D3DDE4' }]} />
        <LinearGradient colors={['#FFFFFF', '#F1F5F8']} style={o.tile}>
          <View style={o.tileHead}>
            <View style={[o.dot, { backgroundColor: color }]} />
            <Text style={o.tileLabel}>{label}</Text>
          </View>
          <Text style={o.tileValue}>{value}<Text style={o.tileUnit}> {unit}</Text></Text>
          {children}
        </LinearGradient>
      </View>
    </Rise>
  );
}

/** One extruded bar drawn in SVG, grown with scaleY from the floor. */
export function Bar3D({ clock, at, h, color, side, top, w = 20 }: { clock: Clock; at: number; h: number; color: string; side: string; top: string; w?: number }) {
  const d = 7;
  const st = useAnimatedStyle(() => {
    const p = interpolate(clock.value, [at, at + 620], [0, 1], Extrapolation.CLAMP);
    const e = 1 - Math.pow(1 - p, 3);
    return { opacity: p > 0 ? 1 : 0, transform: [{ translateY: (h + d) * (1 - e) / 2 }, { scaleY: Math.max(0.001, e) }] };
  });
  return (
    <Animated.View style={[{ width: w + d, height: h + d }, st]}>
      <Svg width={w + d} height={h + d}>
        <Defs>
          <SvgGrad id={`g${at}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity="1" />
            <Stop offset="1" stopColor={color} stopOpacity="0.72" />
          </SvgGrad>
        </Defs>
        <Polygon points={`0,${d} ${d},0 ${w + d},0 ${w},${d}`} fill={top} />
        <Polygon points={`${w},${d} ${w + d},0 ${w + d},${h} ${w},${h + d}`} fill={side} />
        <Rect x={0} y={d} width={w} height={h} fill={`url(#g${at})`} />
      </Svg>
    </Animated.View>
  );
}

/** Line trace with dash reveal. */
export function Trace({ clock, range, d, len, color, width, height }: { clock: Clock; range: [number, number]; d: string; len: number; color: string; width: number; height: number }) {
  const ap = useAnimatedProps(() => ({ strokeDashoffset: interpolate(clock.value, range, [len, 0], Extrapolation.CLAMP) }));
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* @ts-ignore animated props */}
      <AnimatedPath animatedProps={ap} d={d} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={`${len} ${len}`} />
    </Svg>
  );
}

const o = StyleSheet.create({
  bandTop: { width: 52, height: 34, borderTopLeftRadius: 16, borderTopRightRadius: 16, marginBottom: -6 },
  bandBot: { width: 52, height: 34, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, marginTop: -6 },
  caseWrap: { width: 84, height: 92 },
  caseExtrude: { position: 'absolute', left: 5, top: 5, width: 80, height: 88, borderRadius: 24, backgroundColor: '#8DA0AD' },
  caseBody: { width: 80, height: 88, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  screen: { width: 66, height: 74, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  screenNum: { fontFamily: 'Archivo_600SemiBold', fontSize: 14, color: '#FAFAFA', marginTop: -2 },
  screenSub: { fontFamily: 'Archivo_500Medium', fontSize: 7, letterSpacing: 1, color: 'rgba(250,250,250,0.6)', textTransform: 'uppercase' },
  crown: { position: 'absolute', right: -4, top: 30, width: 6, height: 16, borderRadius: 3, backgroundColor: '#9EB0BC' },
  calWrap: { width: 128, height: 150 },
  cal: { flex: 1, borderRadius: 18, borderWidth: 1, borderColor: '#E3EAEF', overflow: 'hidden' },
  calHead: { flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6, borderBottomWidth: 1, borderColor: '#E8EEF2' },
  calDay: { fontFamily: 'Archivo_600SemiBold', fontSize: 10, letterSpacing: 1.2, color: '#8A6F2E' },
  calNum: { fontFamily: 'CanelaTextMedium', fontSize: 20, color: INK },
  calBody: { padding: 8, gap: 5 },
  ev: { borderLeftWidth: 3, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 5 },
  evBar: { height: 4, borderRadius: 2, backgroundColor: INK, opacity: 0.2 },
  tileWrap: { width: 132, height: 92 },
  tileEdge: { position: 'absolute', left: 0, right: 0, top: 6, bottom: -6, borderRadius: 18 },
  tile: { flex: 1, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: '#E3EAEF', gap: 4 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tileLabel: { fontFamily: 'Archivo_600SemiBold', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: INK_SOFT },
  tileValue: { fontFamily: 'CanelaTextMedium', fontSize: 24, color: INK },
  tileUnit: { fontFamily: 'Archivo_500Medium', fontSize: 11, color: INK_SOFT },
});

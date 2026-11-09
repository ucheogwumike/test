import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, { Extrapolation, interpolate, useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import { INK, type Clock } from './IntroObjects';

/** Illustrative demo only. Never touches the connection store or permissions. Oura is intentionally absent (coming soon). */
export type IntroSourceKey = 'fitbit' | 'healthkit' | 'calendar' | 'screentime' | 'music';
export const INTRO_SOURCES: ReadonlyArray<{ key: IntroSourceKey; name: string }> = [
  { key: 'fitbit', name: 'Fitbit' },
  { key: 'healthkit', name: 'Apple Health' },
  { key: 'calendar', name: 'Calendar' },
  { key: 'screentime', name: 'Screen Time' },
  { key: 'music', name: 'Music' },
];
/** Story-clock times (0..16000 domain). */
export const CONNECT_START = 1900;
export const CONNECT_STAGGER = 360;
export const CONNECT_PENDING = 520;
/** Tile i: appears at rowAt(i), tick disc lands at rowAt(i)+PENDING, stroke done +300. */
export const rowAt = (i: number) => CONNECT_START + i * CONNECT_STAGGER;
export const CONNECT_DONE = rowAt(INTRO_SOURCES.length - 1) + CONNECT_PENDING + 300;
export const GREEN = '#287C54';

const AnimatedPath = Animated.createAnimatedComponent(Path);

function Mark({ k }: { k: IntroSourceKey }) {
  if (k === 'fitbit') {
    const dots: [number, number, number][] = [[7, 13, 1.4], [11, 9, 1.8], [11, 13, 2], [11, 17, 1.8], [15, 5, 1.8], [15, 9, 2.2], [15, 13, 2.4], [15, 17, 2.2], [15, 21, 1.8], [19, 13, 2.2]];
    return <View style={[m.tile, { backgroundColor: '#E3F2F3' }]}><Svg width={26} height={26}>{dots.map(([x, y, r], i) => <Circle key={i} cx={x + 1} cy={y} r={r} fill="#00A3AD" />)}</Svg></View>;
  }
  if (k === 'healthkit') {
    return <View style={[m.tile, m.light]}><Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M12 21s-7.5-4.6-9.3-9.2C1.4 8.4 3.6 5 7 5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8C19.5 16.4 12 21 12 21z" fill="#F2456B" /></Svg></View>;
  }
  if (k === 'calendar') {
    return <View style={[m.tile, m.light, { overflow: 'hidden' }]}><View style={m.calTop} /><Text style={m.calNum}>14</Text></View>;
  }
  if (k === 'screentime') {
    return <View style={[m.tile, { backgroundColor: '#5B4FC9' }]}><Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" fill="none" /></Svg></View>;
  }
  return <View style={[m.tile, { backgroundColor: '#1DB954' }]}><Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M9 18V6l11-2v12" stroke="#FFFFFF" strokeWidth={2.2} strokeLinejoin="round" fill="none" /><Circle cx={6.5} cy={18} r={2.8} fill="#FFFFFF" /><Circle cx={17.5} cy={16} r={2.8} fill="#FFFFFF" /></Svg></View>;
}

function Item({ clock, i }: { clock: Clock; i: number }) {
  const s = INTRO_SOURCES[i];
  const a = rowAt(i);
  const c = a + CONNECT_PENDING;
  const enter = useAnimatedStyle(() => {
    const p = interpolate(clock.value, [a, a + 420], [0, 1], Extrapolation.CLAMP);
    const e = 1 - Math.pow(1 - p, 3);
    return { opacity: p, transform: [{ translateY: (1 - e) * 12 }, { scale: 0.94 + 0.06 * e }] };
  });
  const disc = useAnimatedStyle(() => {
    const p = interpolate(clock.value, [c, c + 220], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ scale: 0.5 + 0.5 * (1 - Math.pow(1 - p, 3)) }] };
  });
  const tick = useAnimatedProps(() => ({ strokeDashoffset: interpolate(clock.value, [c + 80, c + 300], [16, 0], Extrapolation.CLAMP) }));
  return (
    <Animated.View style={[m.item, enter]} testID={`intro-source-${s.key}`}>
      <View>
        <Mark k={s.key} />
        <View style={m.checkBox}>
          <Animated.View style={[m.disc, disc]} />
          <Svg width={20} height={20} viewBox="0 0 22 22" style={StyleSheet.absoluteFill}>
            {/* @ts-ignore animated props */}
            <AnimatedPath animatedProps={tick} d="M6.5 11.5l3 3 6-6.5" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray="16 16" />
          </Svg>
        </View>
      </View>
      <Text style={m.name} numberOfLines={2}>{s.name}</Text>
    </Animated.View>
  );
}

export default function IntroConnections({ clock }: { clock: Clock }) {
  return (
    <View style={m.grid}>
      {INTRO_SOURCES.map((s, i) => <Item key={s.key} clock={clock} i={i} />)}
    </View>
  );
}

const m = StyleSheet.create({
  grid: { width: 330, maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 18, columnGap: 10 },
  item: { width: 96, alignItems: 'center', gap: 8 },
  tile: { width: 54, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', shadowColor: INK, shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  light: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6EBEF' },
  calTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 13, backgroundColor: '#E8574A' },
  calNum: { fontFamily: 'Archivo_600SemiBold', fontSize: 18, color: INK, marginTop: 10 },
  name: { fontFamily: 'Archivo_600SemiBold', fontSize: 12, lineHeight: 15, color: INK, textAlign: 'center' },
  checkBox: { position: 'absolute', right: -7, bottom: -7, width: 20, height: 20 },
  disc: { position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: GREEN, borderWidth: 2, borderColor: '#FCFDFD' },
});

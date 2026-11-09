import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Rect } from 'react-native-svg';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { INK, Rise, SAND, type Clock } from './IntroObjects';
import { Moon } from './IntroPhoneNight';

/** Two short steps, one per signal: meetings -> rest + water, late phone use -> phone away. */
export const SUGGESTIONS = [
  { key: 'water', kicker: 'Between meetings', text: 'Take 5 minutes. Drink water.', at: 15500 },
  { key: 'phone', kicker: 'Tonight', text: 'Put your phone away before bed.', at: 16300 },
] as const;

const ease = Easing.inOut(Easing.cubic);

/** Glass that fills with water. */
function Glass({ clock, at }: { clock: Clock; at: number }) {
  const fill = useAnimatedStyle(() => {
    const p = ease(interpolate(clock.value, [at + 400, at + 1300], [0, 1], Extrapolation.CLAMP));
    return { transform: [{ translateY: (1 - p) * 22 }] };
  });
  return (
    <View style={s.glassWrap}>
      <View style={s.glassClip}>
        <Animated.View style={[s.water, fill]} />
      </View>
      <Svg width={30} height={34} style={StyleSheet.absoluteFill}>
        <Path d="M3 3h24l-3 28H6Z" stroke={INK} strokeWidth={2} strokeLinejoin="round" fill="none" />
      </Svg>
    </View>
  );
}

/** Phone whose screen dims to night, moon appears. */
function PhoneDown({ clock, at }: { clock: Clock; at: number }) {
  const dim = useAnimatedStyle(() => ({ opacity: ease(interpolate(clock.value, [at + 400, at + 1300], [0, 1], Extrapolation.CLAMP)) }));
  const tilt = useAnimatedStyle(() => {
    const p = ease(interpolate(clock.value, [at + 400, at + 1300], [0, 1], Extrapolation.CLAMP));
    return { transform: [{ perspective: 300 }, { rotateZ: `${-14 * p}deg` }, { translateY: 2 * p }] };
  });
  return (
    <Animated.View style={[s.phone, tilt]}>
      <View style={s.screen}>
        <View style={s.screenLit} />
        <Animated.View style={[StyleSheet.absoluteFill, s.screenNight, dim]}>
          <Moon size={13} color={SAND} />
        </Animated.View>
      </View>
      <Svg width={8} height={2} style={{ marginTop: 2 }}><Rect width={8} height={2} rx={1} fill="#8DA0AD" /></Svg>
    </Animated.View>
  );
}

function Row({ clock, i }: { clock: Clock; i: number }) {
  const sg = SUGGESTIONS[i];
  return (
    <Rise clock={clock} at={sg.at} dy={26} tilt={20} land style={s.rowWrap}>
      <View style={s.rowEdge} />
      <LinearGradient colors={['#FFFFFF', '#F3F6F9']} style={s.row}>
        <View style={[s.icon, { backgroundColor: i === 0 ? '#E6F1EF' : '#1D3442' }]}>
          {i === 0 ? <Glass clock={clock} at={sg.at} /> : <PhoneDown clock={clock} at={sg.at} />}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.kicker}>{sg.kicker}</Text>
          <Text style={s.text}>{sg.text}</Text>
        </View>
      </LinearGradient>
    </Rise>
  );
}

export default function IntroSuggestions({ clock, width }: { clock: Clock; width: number }) {
  return (
    <View testID="intro-suggestions" style={{ width, gap: 18 }}>
      {SUGGESTIONS.map((sg, i) => <Row key={sg.key} clock={clock} i={i} />)}
    </View>
  );
}

const s = StyleSheet.create({
  rowWrap: { alignSelf: 'stretch' },
  rowEdge: { position: 'absolute', left: 0, right: 0, top: 6, bottom: -6, borderRadius: 22, backgroundColor: '#D3DDE4' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 22, borderWidth: 1, borderColor: '#E3EAEF', shadowColor: INK, shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  icon: { width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: 'Archivo_600SemiBold', fontSize: 11, letterSpacing: 0.4, color: '#8A6F2E' },
  text: { fontFamily: 'CanelaTextMedium', fontSize: 19, lineHeight: 24, color: INK },
  glassWrap: { width: 30, height: 34 },
  glassClip: { position: 'absolute', left: 6, right: 6, top: 9, bottom: 3, overflow: 'hidden', borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  water: { flex: 1, backgroundColor: '#5FA39A', opacity: 0.85 },
  phone: { alignItems: 'center', padding: 3, paddingBottom: 2, borderRadius: 7, backgroundColor: '#DCE4EA' },
  screen: { width: 22, height: 34, borderRadius: 4, overflow: 'hidden' },
  screenLit: { flex: 1, backgroundColor: '#C3D4E2' },
  screenNight: { backgroundColor: '#0F2230', alignItems: 'center', justifyContent: 'center' },
});

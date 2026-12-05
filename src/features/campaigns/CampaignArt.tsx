import React, { useEffect, useId, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import colors from '../../constants/colors';
import { hexAlpha } from '../../constants/accentColors';
import { CAMP } from './CampaignTheme';
import { isNewCampaignKind, type Campaign } from '../../lib/campaigns';

/**
 * The original campaign sculptures (ported from the Replit export's
 * CampaignArt.tsx, now that the assets have been supplied — see
 * assets/campaigns/). Decorative only.
 */
const ART = {
  evening: require('../../../assets/campaigns/campaign-evening-sculpture.webp'),
  people: require('../../../assets/campaigns/campaign-people-sculpture.webp'),
  voice: require('../../../assets/campaigns/campaign-voice-sculpture.webp'),
  movement: require('../../../assets/campaigns/campaign-movement-sculpture.webp'),
  meetings: require('../../../assets/campaigns/campaign-calendar-sculpture.webp'),
  rhythm: require('../../../assets/campaigns/campaign-rhythm-sculpture.webp'),
  morning: require('../../../assets/campaigns/campaign-morning-sculpture.webp'),
  reset: require('../../../assets/campaigns/campaign-reset-sculpture.webp'),
  growth: require('../../../assets/campaigns/campaign-growth-sculpture.webp'),
};
export type ArtKind = keyof typeof ART;

/** Orb tones, taken straight from this app's palette. */
export const ORB = { gold: colors.sand, mist: colors.cloud, deep: colors.sea, ring: colors.sand } as const;
export const TONE = { gold: ORB.ring, mist: ORB.mist, deep: ORB.deep, night: colors.seaDeep, pearl: colors.paper, sand: colors.sand, shade: colors.frostHistory } as const;

const native = Platform.OS !== 'web';

/** Decorative loops run only while focused, foregrounded, active and motion is welcome. */
function useLiveMotion(active = true) {
  const reduce = useReducedMotion();
  const [focused, setFocused] = useState(true);
  const [fg, setFg] = useState(AppState.currentState === 'active');
  useFocusEffect(React.useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', n => setFg(n === 'active'));
    return () => sub.remove();
  }, []);
  return { live: active && !reduce && focused && fg, reduce };
}

/** Narrow screens or large text: art stacks instead of reserving width beside real content. */
export function useRoomy() {
  const { width, fontScale } = useWindowDimensions();
  return width >= 360 && fontScale <= 1.2;
}

/**
 * A sculpture hovering over its own cast shadow. Halo, shadow and object are separate planes
 * moving at different rates. `emphasis` (0 to 1) brightens the halo and lifts the piece when
 * the person makes a choice, so the art answers them without moving any option.
 */
export function FloatingArt({ kind, size = 120, style, delay = 0, enter = true, float = true, active = true, emphasis }: {
  kind: ArtKind; size?: number; style?: ViewStyle; delay?: number; enter?: boolean; float?: boolean; active?: boolean; emphasis?: number;
}) {
  const { live, reduce } = useLiveMotion(active && float);
  const shadowId = `campaign-cast-${useId().replace(/:/g, '')}`;
  const drift = useRef(new Animated.Value(0)).current;
  const intro = useRef(new Animated.Value(reduce || !enter ? 1 : 0)).current;
  const glow = useRef(new Animated.Value(emphasis ?? 0.5)).current;

  useEffect(() => {
    if (reduce || !enter || !active) { intro.setValue(1); return; }
    const a = Animated.sequence([Animated.delay(delay), Animated.spring(intro, { toValue: 1, friction: 7, tension: 60, useNativeDriver: native })]);
    a.start(); return () => a.stop();
  }, [reduce, enter, active, delay, intro]);

  useEffect(() => {
    if (!live) { drift.stopAnimation(); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(drift, { toValue: 0, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    loop.start(); return () => loop.stop();
  }, [live, drift]);

  useEffect(() => {
    const to = emphasis ?? 0.5;
    if (reduce || !active) { glow.setValue(to); return; }
    const a = Animated.spring(glow, { toValue: to, friction: 6, tension: 90, useNativeDriver: native });
    a.start(); return () => a.stop();
  }, [emphasis, reduce, active, glow]);

  const lift = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.06] });
  const tilt = drift.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] });
  const shadowScale = drift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.82] });
  const shadowOpacity = drift.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.32] });
  const haloScale = Animated.add(drift.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.0] }), glow.interpolate({ inputRange: [0, 1], outputRange: [-0.08, 0.1] }));
  const haloOpacity = Animated.multiply(intro, glow.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }));
  const pieceScale = Animated.multiply(intro.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }), glow.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] }));
  const halo = kind === 'people' ? ORB.mist : ORB.gold;

  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={[{ width: size, height: size * 1.12 }, style]}>
      <Animated.View style={[a.layer, { width: size * 0.92, height: size * 0.92, borderRadius: size, left: size * 0.04, top: size * 0.02,
        backgroundColor: hexAlpha(halo, 0.2), opacity: haloOpacity, transform: [{ scale: haloScale }] }]} />
      <Animated.View style={[a.layer, { width: size * 0.62, height: size * 0.1, left: size * 0.19, top: size * 1.0, borderRadius: size,
        opacity: Animated.multiply(shadowOpacity, intro), transform: [{ scaleX: shadowScale }] }]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 20">
          <Defs>
            <RadialGradient id={shadowId} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={colors.ink} stopOpacity={0.8} />
              <Stop offset="0.5" stopColor={colors.ink} stopOpacity={0.35} />
              <Stop offset="1" stopColor={colors.ink} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={50} cy={10} rx={50} ry={10} fill={`url(#${shadowId})`} />
        </Svg>
      </Animated.View>
      <Animated.View style={{ opacity: intro, transform: [
        { translateY: Animated.add(lift, intro.interpolate({ inputRange: [0, 1], outputRange: [size * 0.25, 0] })) },
        { rotate: tilt }, { scale: pieceScale },
      ] }}>
        <Image source={ART[kind]} style={{ width: size, height: size }} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}

/** Small pearls that drift on their own rhythm: the "carried, not heavy" signature. */
export function Pearls({ count = 3, area = 120, style }: { count?: number; area?: number; style?: ViewStyle }) {
  const { live } = useLiveMotion();
  const vals = useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;
  useEffect(() => {
    if (!live) return;
    const loops = vals.map((v, i) => Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 2600 + i * 700, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 2600 + i * 700, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ])));
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [live, vals]);
  const spots = [[0.12, 0.2, 9], [0.78, 0.08, 6], [0.62, 0.72, 11], [0.3, 0.86, 5]];
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={[{ position: 'absolute', width: area, height: area }, style]}>
      {vals.map((v, i) => {
        const [x, y, d] = spots[i % spots.length];
        return (
          <Animated.View key={i} style={{ position: 'absolute', left: x * area, top: y * area, width: d, height: d, borderRadius: d,
            transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -8 - i * 2] }) }] }}>
            <LinearGradient colors={[colors.paper, colors.secondary]} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.9, y: 1 }} style={{ flex: 1, borderRadius: d }} />
          </Animated.View>
        );
      })}
    </View>
  );
}

/** A sculpted plate: deep sea gradient, lit top edge, warm corner light. Opaque, so text never floats on scenery. */
export function Plate({ children, style, warm = false, quiet = false }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[]; warm?: boolean; quiet?: boolean }) {
  return (
    <View style={[a.plate, { borderColor: hexAlpha(ORB.mist, quiet ? 0.18 : 0.3), backgroundColor: colors.seaDeep }, style]}>
      <LinearGradient colors={[ORB.deep, colors.seaDeep, colors.seaDeep]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[hexAlpha(ORB.gold, warm ? 0.3 : 0.14), hexAlpha(ORB.gold, 0)]} start={{ x: 1, y: 0 }} end={{ x: 0.4, y: 0.6 }} style={StyleSheet.absoluteFill} />
      <View style={[a.edge, { backgroundColor: hexAlpha(colors.paper, 0.22) }]} />
      {children}
    </View>
  );
}

/** Artwork follows the action, not arbitrary test stages or the campaign's title. */
export function artFor(campaign: Campaign | string | undefined): ArtKind {
  const kind = typeof campaign === 'string' ? campaign : campaign?.kind;
  if (kind && isNewCampaignKind(kind)) return kind as ArtKind;
  if (kind !== 'people') return 'evening';
  return typeof campaign !== 'string' && campaign?.peoplePath === 'voice' ? 'voice' : 'people';
}

const a = StyleSheet.create({
  layer: { position: 'absolute' },
  plate: { borderRadius: 26, borderWidth: 1, overflow: 'hidden', shadowColor: CAMP.plum, shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 8 },
  edge: { position: 'absolute', top: 0, left: 18, right: 18, height: 1 },
});

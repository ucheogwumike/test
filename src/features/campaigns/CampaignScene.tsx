import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, BackHandler, Easing, Image, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'phosphor-react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { TactilePressable } from '../../components/TactilePressable';
import { hexAlpha } from '../../constants/accentColors';
import { useCampaigns } from './useCampaigns';
import { CAMP, FONT } from './CampaignTheme';
import { goBack } from './campaignNav';

export { go, goBack } from './campaignNav';

const native = Platform.OS !== 'web';

export function useSceneInsets() {
  const insets = useSafeAreaInsets();
  return {
    top: Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top,
    bottom: Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom,
  };
}

export function ErrorLine({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[sc.error, { backgroundColor: CAMP.dangerSurface, borderColor: CAMP.danger }]}>
      <Text style={[sc.errorText, { color: CAMP.indigo }]}>{text}</Text>
    </View>
  );
}

/** The original cushioned atmosphere, colour-graded into Reviel teal. Decorative only. */
const ATMOSPHERE = require('../../../assets/campaigns/campaign-pillow-atmosphere-reviel.webp');

/**
 * The cushioned scene: deep teal sky fading into the teal pillow texture at
 * the bottom, with a restrained dark-teal veil so light text and controls
 * stay legible. Ported from the Replit export's SceneBackdrop.
 */
export function SceneBackdrop() {
  const { width, height } = useWindowDimensions();
  const size = Math.max(width, Math.min(height * 0.72, 900));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: CAMP.sky }]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Image source={ATMOSPHERE} resizeMode="cover" style={{ position: 'absolute', bottom: 0, left: (width - size) / 2, width: size, height: size }} />
      <LinearGradient colors={[CAMP.sky, hexAlpha(CAMP.sky, 0)]} style={{ position: 'absolute', left: 0, right: 0, top: height - size - 1, height: size * 0.42 }} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: hexAlpha(CAMP.sky, 0.28) }]} />
    </View>
  );
}

/** A slightly tilted label laid over a block, as on the original posters. */
export function Sticker({ label, tone = 'apricot', tilt = -3, style }: { label: string; tone?: 'apricot' | 'indigo' | 'cream'; tilt?: number; style?: ViewStyle }) {
  const bg = tone === 'apricot' ? CAMP.gold : tone === 'cream' ? CAMP.cream : CAMP.raised;
  const fg = tone === 'indigo' ? CAMP.indigo : CAMP.ink;
  return (
    <View style={[sc.sticker, { backgroundColor: bg, transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <Text style={[sc.stickerText, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Where you are in a guided flow. Position, never performance. */
export function StepRail({ step, of, label }: { step: number; of: number; label: string }) {
  return (
    <View style={sc.rail} accessible accessibilityLabel={`Step ${step} of ${of}, ${label}`}>
      <View style={sc.railBars}>
        {Array.from({ length: of }).map((_, i) => (
          <View key={i} style={[sc.railBar, { flex: i === step - 1 ? 2.4 : 1, backgroundColor: i < step - 1 ? CAMP.cream : i === step - 1 ? CAMP.gold : CAMP.lineStrong }]} />
        ))}
      </View>
      <Text style={sc.railText}><Text style={{ color: CAMP.indigo }}>{step}</Text>{` of ${of}  ·  ${label}`}</Text>
    </View>
  );
}

/** Editorial display headline: the poster voice of every campaign step. */
export function Poster({ children, size = 'l', color = CAMP.indigo, style }: { children: React.ReactNode; size?: 'xl' | 'l' | 'm'; color?: string; style?: object }) {
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const fs = size === 'xl' ? (narrow ? 38 : 46) : size === 'l' ? (narrow ? 30 : 36) : (narrow ? 24 : 27);
  return <Text accessibilityRole="header" style={[sc.poster, { color, fontSize: fs, lineHeight: Math.round(fs * 1.08) }, style]}>{children}</Text>;
}

/** The tactile dock that holds the next action, lifted off the page. */
export function Dock({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[sc.dock, style]}>{children}</View>;
}

/** Each guided step fades in once; reduced motion shows it immediately. */
export function StepEnter({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    const a = Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: native });
    a.start(); return () => a.stop();
  }, [reduce, v]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>{children}</Animated.View>;
}

export function RoundButton({ label, onPress, testID, children, disabled, hint }: { label: string; onPress: () => void; testID?: string; children: React.ReactNode; disabled?: boolean; hint?: string }) {
  return (
    <TactilePressable depth="press" accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} hitSlop={6} testID={testID}
      disabled={disabled} accessibilityState={{ disabled: !!disabled }} onPress={onPress} style={sc.round}>
      <View style={sc.roundSurface}>{children}</View>
    </TactilePressable>
  );
}

/** Campaign screen frame on brand paper. The header is static chrome, so inputs below never remount. */
export function SceneFrame({ title, children, testID, scroll = true, onBack, rightAction }: {
  title: string; children: React.ReactNode; testID?: string; scroll?: boolean; onBack?: () => void; rightAction?: React.ReactNode;
}) {
  const { error } = useCampaigns();
  const { top, bottom } = useSceneInsets();
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android' || !onBack) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]));
  const content = { paddingTop: top + 64, paddingBottom: bottom + 32, paddingHorizontal: 20 };
  return (
    <View style={sc.screen} testID={testID}>
      <StatusBar style="light" />
      <SceneBackdrop />
      {scroll ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={sc.column}><ErrorLine text={error} />{children}</View>
        </ScrollView>
      ) : <View style={[{ flex: 1 }, content]}><View style={[sc.column, { flex: 1 }]}><ErrorLine text={error} />{children}</View></View>}
      <View style={[sc.header, { paddingTop: top + 6 }]} pointerEvents="box-none">
        <RoundButton label={`Go back from ${title}`} testID={`${testID ?? 'campaign'}-back`} onPress={onBack ?? (() => goBack(true))}>
          <ArrowLeft size={16} color={CAMP.indigo} weight="bold" />
        </RoundButton>
        <Text numberOfLines={1} style={sc.headerTitle}>{title}</Text>
        <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{rightAction}</View>
      </View>
    </View>
  );
}

export const sc = StyleSheet.create({
  screen: { flex: 1, backgroundColor: CAMP.sky, overflow: 'hidden' },
  column: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  header: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 8, gap: 6, backgroundColor: hexAlpha(CAMP.sky, 0.94), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: CAMP.line },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: FONT.semi, fontSize: 13, lineHeight: 18, letterSpacing: 1.2, color: CAMP.indigo },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  roundSurface: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: CAMP.cushion, borderWidth: 1, borderColor: CAMP.line, shadowColor: CAMP.plum, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  error: { marginTop: 12, borderWidth: 1, borderRadius: 12, padding: 12 },
  errorText: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 19 },
  sticker: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  stickerText: { fontFamily: FONT.bold, fontSize: 12, lineHeight: 15, letterSpacing: 0.6 },
  rail: { gap: 8, marginBottom: 22 },
  railBars: { flexDirection: 'row', gap: 5, maxWidth: 220 },
  railBar: { height: 5, borderRadius: 3 },
  railText: { fontFamily: FONT.semi, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: CAMP.muted },
  poster: { fontFamily: FONT.display, letterSpacing: -0.8 },
  dock: { backgroundColor: CAMP.raised, borderRadius: 30, padding: 14, borderWidth: 1, borderColor: CAMP.lineStrong, shadowColor: CAMP.plum, shadowOpacity: 0.45, shadowRadius: 26, shadowOffset: { width: 0, height: 14 }, elevation: 8 },
});

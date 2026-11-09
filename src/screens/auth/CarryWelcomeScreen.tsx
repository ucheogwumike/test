import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeInDown,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import HowRevielWorks, { INTRO_DARK } from '../../components/welcome/HowRevielWorks';
import colors from '../../constants/colors';
import { useCarryPhysics, type CarryPhysics } from '../../hooks/useCarryPhysics';
import { CarryAcknowledgement, type AckLoad } from '../../components/CarryAcknowledgement';
import { setOnboardingWizardData } from '../../store/onboardingWizardData';
import { capture, markOnboardingStarted } from '../../lib/analytics/posthog';
import { tactileSurface } from '../../components/TactilePressable';
import type { CarryWelcomeScreenProps } from '../../types/navigation';

// Ported from Replit's app root screen (CarryWelcomeScreen.tsx) — the pre-auth
// "what are you carrying" teaser, with its physics-based pill placement
// (matter-js, via useCarryPhysics) and the 3-phase animated intro
// (HowRevielWorks). Inserted into test-v2's existing signup-gated funnel
// right after WelcomeScreen's "Begin" button (not before it, since this app
// still requires an account before onboarding) — its CTA continues to
// SignUpChoice rather than Replit's unauthenticated /onboarding route.

const wordmark = require('../../../assets/images/reviel-logo-white.png');
const groupPhoto = require('../../../assets/images/welcome-inclusive-group.jpg');
const NEUTRAL_PILL = '#AEB6BC';
// Fresh visit only: once finished or skipped, the intro never replays on focus return or remount this session.
let introSeen = false;

const LOADS = [
  { id: 'work', label: 'Work', colorKey: 'carryWork', width: 64 },
  { id: 'money', label: 'Money', colorKey: 'carryMoney', width: 74 },
  { id: 'family', label: 'Family', colorKey: 'carryFamily', width: 74 },
  { id: 'sleep', label: 'Sleep', colorKey: 'carrySleep', width: 66 },
  { id: 'deadlines', label: 'Deadlines', colorKey: 'carryDeadlines', width: 96 },
  { id: 'health', label: 'My health', colorKey: 'carryHealth', width: 96 },
  {
    id: 'someone-i-care-for',
    label: 'Someone I care for',
    colorKey: 'carryCare',
    width: 150,
  },
  {
    id: 'relationship',
    label: 'A relationship',
    colorKey: 'carryRelationship',
    width: 126,
  },
  {
    id: 'everything',
    label: 'Everything at once',
    colorKey: 'carryEverything',
    width: 140,
  },
  {
    id: 'being-there',
    label: 'Being there for everyone',
    colorKey: 'carryResponsibility',
    width: 180,
  },
] as const;

type LoadItem = (typeof LOADS)[number];
type DisplayLoad = Omit<LoadItem, 'width'> & { width: number };
type CarryColorKey = LoadItem['colorKey'];

const FLOATING_HEIGHT = 343;
const CARRY_GUTTER = 12;
const PILL_HEIGHT = 44;

type CarryPlacement = {
  load: DisplayLoad;
  left: number;
  top: number;
  row: number;
};

function getChoicePlacements(
  loads: DisplayLoad[],
  width: number,
): CarryPlacement[] {
  const available = Math.max(1, width - CARRY_GUTTER * 2);
  const rows: DisplayLoad[][] = [];

  loads.forEach((load) => {
    const row = rows.find((items) =>
      items.length < 3 &&
      items.reduce((sum, item) => sum + item.width, 0) +
        items.length * 9 + load.width <= available,
    );
    if (row) row.push(load);
    else rows.push([load]);
  });

  return rows.flatMap((items, rowIndex) => {
    const usedWidth =
      items.reduce((sum, item) => sum + Math.min(item.width, available), 0) +
      Math.max(0, items.length - 1) * 9;
    let left = Math.max(CARRY_GUTTER, (width - usedWidth) / 2);
    return items.map((load) => {
      const placement = {
        load,
        left,
        top: 8 + rowIndex * (PILL_HEIGHT + 12),
        row: rowIndex,
      };
      left += Math.min(load.width, available) + 9;
      return placement;
    });
  });
}

export default function CarryWelcomeScreen({ navigation }: CarryWelcomeScreenProps) {
  // The true first screen of the funnel now (WelcomeScreen's "Begin" leads
  // straight here) — see markOnboardingStartedIfNeeded()'s doc comment for
  // the one path that skips this screen entirely.
  useEffect(() => { markOnboardingStarted(); }, []);

  const reduceMotion = useReducedMotion();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [carryHeight, setCarryHeight] = useState(126);
  const contentWidth = Math.max(1, Math.min(windowWidth - 48, 390));
  const displayLoads = useMemo(
    () => LOADS.map((load) => ({
      ...load,
      // Keep the same comfortable inset as labels grow from 12pt to 15pt.
      width: Math.min((load.width - 24) * 1.25 + 24, contentWidth - 24),
    })),
    [contentWidth],
  );
  const selectedLoads = useMemo(
    () => selectedIds.flatMap((id) => {
      const load = displayLoads.find((item) => item.id === id);
      return load ? [load] : [];
    }),
    [displayLoads, selectedIds],
  );
  const initialPlacements = useMemo(
    () => getChoicePlacements(displayLoads, contentWidth),
    [contentWidth, displayLoads],
  );
  // Larger labels can need another row on narrow phones. Keep the floor below
  // every initial choice, rather than allowing pills to overlap the cradle.
  const carryBottom = Math.max(
    FLOATING_HEIGHT,
    ...initialPlacements.map(({ top }) => top + PILL_HEIGHT + 12),
  ) + 126;
  const boardHeight = carryBottom + 14;
  const choicePlacements = useMemo(
    () => getChoicePlacements(
      displayLoads.filter((load) => !selectedIds.includes(load.id)),
      contentWidth,
    ),
    [contentWidth, displayLoads, selectedIds],
  );
  const [intro, setIntro] = useState<'playing' | 'leaving' | 'done'>(introSeen ? 'done' : 'playing');
  const introFade = useSharedValue(1);
  const introCurtain = useSharedValue(0);
  const introStyle = useAnimatedStyle(() => ({ opacity: introFade.value }));
  const curtainStyle = useAnimatedStyle(() => ({ opacity: introCurtain.value }));
  const endIntro = useCallback((skipped: boolean) => {
    introSeen = true;
    capture('onboarding_intro_viewed', { skipped });
    setIntro((current) => (current === 'playing' ? 'leaving' : current));
  }, []);
  useEffect(() => {
    if (intro !== 'leaving') return;
    if (reduceMotion) { setIntro('done'); return; }
    // Skip from a white scene also passes through navy before revealing the
    // carrying question. Keep the question mounted underneath for a clean reveal.
    introCurtain.value = withTiming(1, { duration: 240, easing: Easing.inOut(Easing.cubic) });
    introFade.value = withDelay(260, withTiming(0, { duration: 450, easing: Easing.inOut(Easing.cubic) }));
    const timer = setTimeout(() => setIntro('done'), 740);
    return () => { clearTimeout(timer); cancelAnimation(introFade); cancelAnimation(introCurtain); };
  }, [intro, introFade, introCurtain, reduceMotion]);
  const physics = useCarryPhysics(contentWidth, carryBottom, reduceMotion, setCarryHeight);

  const toggleLoad = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
    const isSelected = selectedIds.includes(id);
    if (isSelected) {
      void Haptics.selectionAsync().catch(() => undefined);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() =>
        Haptics.selectionAsync().catch(() => undefined),
      );
      if (windowHeight < 780) {
        requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
      }
    }
  };

  // Automatic acknowledgement: no button, no confirmation. One start per visit; reset when the screen is refocused.
  const [ack, setAck] = useState<AckLoad[] | null>(null);
  const startedRef = useRef(false);
  useFocusEffect(useCallback(() => {
    startedRef.current = false;
    setAck(null);
  }, []));
  const start = () => {
    if (startedRef.current || selectedLoads.length === 0) return;
    startedRef.current = true;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    capture('onboarding_carry_loads_selected', { loads: selectedLoads.map((load) => load.id), count: selectedLoads.length });
    setAck(selectedLoads.map((load) => ({
      id: load.id, label: load.label, width: load.width, color: colors[load.colorKey as CarryColorKey],
    })));
  };
  const finishAck = useCallback(() => {
    setOnboardingWizardData({ carryLoads: (ack ?? []).map((load) => load.id) });
    capture('onboarding_carry_completed', {});
    // Matches Replit's actual flow: straight into onboarding, no account yet.
    // Account creation happens later (or not at all, for now) — see the
    // commented-out API calls in OnboardingLoadingScreen/PostOnboardingChatScreen/
    // PostOnboardingWowScreen/PostOnboardingWizardScreen, which assumed a signed-up
    // user and are disabled until the backend has an anonymous-start contract.
    navigation.navigate('OnboardingChat');
  }, [ack, navigation]);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#10273A' }]} pointerEvents="none">
        {/* Full-screen photograph. The upper edge stays brighter; reading areas stay dark. */}
        <View style={StyleSheet.absoluteFill} testID="carry-photo-background">
          <Image
            source={groupPhoto}
            resizeMode="cover"
            style={{ width: windowWidth, height: windowHeight }}
            accessibilityIgnoresInvertColors
            accessible={false}
          />
          <LinearGradient
            colors={['rgba(12,30,44,0.36)', 'rgba(12,30,44,0.72)', 'rgba(12,30,44,0.82)', 'rgba(12,30,44,0.86)']}
            locations={[0, 0.14, 0.3, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>
      </View>
      {intro !== 'playing' ? (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Animated.Image
              entering={reduceMotion ? undefined : FadeInDown.duration(650).springify()}
              source={wordmark}
              resizeMode="contain"
              accessibilityLabel="Reviel"
              style={styles.logo}
            />
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.main}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <Animated.View
              entering={
                reduceMotion ? undefined : FadeInDown.delay(120).duration(750).springify()
              }
              style={styles.intro}
            >
              <Text style={[styles.eyebrow, { color: colors.sand }]}>A softer start</Text>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.paper }]}>
                What are you carrying this week?
              </Text>
              <Text style={[styles.subtitle, { color: colors.paper }]}>
                Tap anything that’s been weighing on you.
              </Text>
            </Animated.View>

            <CarryField
              width={contentWidth}
              height={boardHeight}
              carryHeight={carryHeight}
              loads={displayLoads}
              selectedLoads={selectedLoads}
              initialPlacements={initialPlacements}
              choicePlacements={choicePlacements}
              physics={physics}
              palette={colors}
              reduceMotion={reduceMotion}
              onToggle={toggleLoad}
            />
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              testID="begin-button"
              accessibilityRole="button"
              accessibilityState={{ disabled: selectedLoads.length === 0 || !!ack }}
              disabled={selectedLoads.length === 0 || !!ack}
              onPress={start}
              style={({ pressed }) => [
                styles.primaryButton,
                { backgroundColor: colors.paper },
                selectedLoads.length === 0 && { opacity: 0.45 },
                pressed && styles.primaryButtonPressed,
                tactileSurface('raised', { pressed, disabled: selectedLoads.length === 0 || !!ack }, 'light'),
              ]}
            >
              <Text style={[styles.primaryLabel, { color: colors.ink }]}>
                Let Reviel help carry it
              </Text>
            </Pressable>
            <Text style={[styles.noSignup, { color: colors.paper }]}>
              No sign-up needed to take this first step
            </Text>
            <View style={styles.accountRow}>
              <Text style={[styles.accountPrompt, { color: colors.paper }]}>
                Have an account?
              </Text>
              <Pressable
                testID="landing-sign-in"
                accessibilityRole="link"
                accessibilityLabel="Sign in to your account"
                onPress={() => navigation.navigate('SignIn')}
                style={({ pressed }) => [
                  styles.signInLink,
                  pressed && { opacity: 0.65 },
                ]}
              >
                <Text style={[styles.signInLabel, { color: colors.sand }]}>Sign in</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </SafeAreaView>
      ) : null}
      {intro !== 'done' ? (
        <Animated.View style={[StyleSheet.absoluteFill, introStyle]} pointerEvents="auto">
          <HowRevielWorks reduceMotion={reduceMotion} onDone={endIntro} />
          <Animated.View pointerEvents="none" testID="intro-exit-curtain"
            style={[StyleSheet.absoluteFill, { backgroundColor: INTRO_DARK }, curtainStyle]} />
        </Animated.View>
      ) : null}
      {ack ? (
        <CarryAcknowledgement
          loads={ack}
          ink={colors.ink}
          paper={colors.paper}
          sand={colors.sand}
          reduceMotion={reduceMotion}
          onDone={finishAck}
        />
      ) : null}
    </View>
  );
}

function CarryField({
  width,
  height,
  carryHeight,
  loads,
  selectedLoads,
  initialPlacements,
  choicePlacements,
  physics,
  palette,
  reduceMotion,
  onToggle,
}: {
  width: number;
  height: number;
  carryHeight: number;
  loads: DisplayLoad[];
  selectedLoads: DisplayLoad[];
  initialPlacements: CarryPlacement[];
  choicePlacements: CarryPlacement[];
  physics: CarryPhysics;
  palette: typeof colors;
  reduceMotion: boolean;
  onToggle: (id: string) => void;
}) {
  const initialById = new Map(initialPlacements.map((placement) => [placement.load.id, placement]));
  const choiceById = new Map(choicePlacements.map((placement) => [placement.load.id, placement]));
  const selectedSet = new Set(selectedLoads.map((load) => load.id));

  return (
    <View
      testID="carry-field"
      style={[styles.field, { width, height }]}
      accessibilityLabel="Choose what feels heavy"
    >
      <CarryCradle
        loads={selectedLoads}
        palette={palette}
        width={width}
        height={carryHeight}
      />
      {loads.map((load, index) => {
        const initial = initialById.get(load.id)!;
        const choice = choiceById.get(load.id);
        return (
          <CarryPill
            key={load.id}
            load={load}
            index={index}
            originX={initial.left}
            originY={initial.top}
            targetX={choice?.left ?? initial.left}
            targetY={choice?.top ?? initial.top}
            physics={physics}
            selected={selectedSet.has(load.id)}
            color={palette[load.colorKey as CarryColorKey]}
            textColor={palette.ink}
            paperColor={palette.paper}
            reduceMotion={reduceMotion}
            onPress={() => onToggle(load.id)}
          />
        );
      })}
    </View>
  );
}

function CarryPill({
  load,
  index,
  originX,
  originY,
  targetX,
  targetY,
  physics,
  selected,
  color,
  textColor,
  paperColor,
  reduceMotion,
  onPress,
}: {
  load: DisplayLoad;
  index: number;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  physics: CarryPhysics;
  selected: boolean;
  color: string;
  textColor: string;
  paperColor: string;
  reduceMotion: boolean;
  onPress: () => void;
}) {
  const shiftX = useSharedValue(0);
  const shiftY = useSharedValue(0);
  const rotation = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!selected) return;
    cancelAnimation(shiftX);
    cancelAnimation(shiftY);
    cancelAnimation(rotation);
    let active = true;
    physics.add(
      load.id,
      load.width,
      originX + shiftX.value,
      originY + shiftY.value,
      (left, top, angle) => {
        if (!active) return;
        shiftX.value = left - originX;
        shiftY.value = top - originY;
        rotation.value = angle;
      },
    );
    return () => {
      active = false;
      physics.remove(load.id);
    };
  }, [load.id, load.width, originX, originY, physics, rotation, selected, shiftX, shiftY]);

  useEffect(() => {
    if (selected) return;
    const nextX = targetX - originX;
    const nextY = targetY - originY;

    if (reduceMotion) {
      shiftX.value = nextX;
      shiftY.value = nextY;
      rotation.value = 0;
      return;
    }
    shiftX.value = withTiming(nextX, { duration: 360, easing: Easing.out(Easing.cubic) });
    shiftY.value = withTiming(nextY, { duration: 360, easing: Easing.out(Easing.cubic) });
    rotation.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) });
  }, [originX, originY, reduceMotion, rotation, selected, shiftX, shiftY, targetX, targetY]);

  const animatedStyle = useAnimatedStyle(() => ({
    zIndex: selected ? 3 : 4,
    transform: [
      { translateX: shiftX.value },
      { translateY: shiftY.value },
      { rotate: `${rotation.value}deg` },
      { scale: scale.value },
    ],
  }));

  const handlePress = () => {
    if (!reduceMotion) scale.value = withSequence(
      withTiming(0.965, { duration: 90 }),
      withSpring(1, { damping: 12, stiffness: 230 }),
    );
    onPress();
  };

  const tint = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    tint.value = reduceMotion ? (selected ? 1 : 0) : withTiming(selected ? 1 : 0, { duration: selected ? 520 : 260, easing: Easing.out(Easing.cubic) });
  }, [reduceMotion, selected, tint]);
  const tintStyle = useAnimatedStyle(() => ({ opacity: tint.value }));
  const highlightStart = colorWithAlpha(paperColor, 0.42);
  const highlightEnd = colorWithAlpha(paperColor, 0.03);

  return (
    <Animated.View
      style={[styles.pillPosition, { left: originX, top: originY, width: load.width }, animatedStyle]}
    >
      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(240 + index * 48).duration(560).springify().damping(17)
        }
        style={{ width: load.width, height: PILL_HEIGHT }}
      >
      <Pressable
        testID={`carry-pill-${load.id}`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        aria-checked={selected}
        accessibilityLabel={load.label}
        accessibilityHint={
          selected ? 'Tap to return this to the choices' : 'Tap to let Reviel hold this with you'
        }
        onPressIn={() => {
          if (!reduceMotion) scale.value = withTiming(0.975, { duration: 90 });
        }}
        onPressOut={() => {
          if (!reduceMotion) scale.value = withSpring(1, { damping: 12, stiffness: 230 });
        }}
        onPress={handlePress}
        style={[styles.pillShell, { width: load.width }]}
      >
        <LinearGradient
          colors={[mixColor(NEUTRAL_PILL, paperColor, 0.36), NEUTRAL_PILL, mixColor(NEUTRAL_PILL, textColor, 0.24)]}
          locations={[0, 0.42, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={[
            styles.pillSurface,
            {
              borderColor: colorWithAlpha(paperColor, 0.62),
              paddingHorizontal: 12,
            },
          ]}
        >
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, tintStyle]}>
            <LinearGradient
              colors={[mixColor(color, paperColor, 0.36), color, mixColor(color, textColor, 0.24)]}
              locations={[0, 0.42, 1]}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <LinearGradient
            colors={[highlightStart, highlightEnd]}
            start={{ x: 0.4, y: 0 }}
            end={{ x: 0.55, y: 1 }}
            style={styles.pillGlint}
          />
          <View style={styles.pillInnerEdge} />
          <Text
            numberOfLines={1}
            style={[styles.pillLabel, { color: textColor }]}
          >
            {load.label}
          </Text>
        </LinearGradient>
      </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

function CarryCradle({
  loads,
  palette,
  width,
  height,
}: {
  loads: DisplayLoad[];
  palette: typeof colors;
  width: number;
  height: number;
}) {
  return (
    <View
      testID="carry-holder"
      style={[
        styles.cradle,
        {
          bottom: 14,
          width,
          height,
          borderColor: colorWithAlpha(palette.paper, 0.19),
        },
      ]}
      accessibilityLabel={
        loads.length
          ? `${loads.length} ${loads.length === 1 ? 'thing' : 'things'} being carried with you`
          : 'A place for the things you choose to set down'
      }
    >
      <LinearGradient
        colors={[
          colorWithAlpha(palette.paper, 0.16),
          colorWithAlpha(palette.sea, 0.19),
          colorWithAlpha(palette.seaDeep, 0.08),
        ]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={StyleSheet.absoluteFill}
        aria-hidden={true}
      >
        <Path
          d={`M1 34 C${width * 0.24} 2 ${width * 0.76} 2 ${width - 1} 34`}
          fill="none"
          stroke={colorWithAlpha(palette.paper, 0.16)}
          strokeWidth={1}
        />
        <Path
          d={`M8 ${height - 10} C${width * 0.3} ${height + 2} ${width * 0.72} ${height + 2} ${width - 8} ${height - 10}`}
          fill="none"
          stroke={colorWithAlpha(palette.sand, 0.2)}
          strokeWidth={1}
        />
      </Svg>
      <View style={styles.cradleHeader}>
        <View style={[styles.carryMark, { backgroundColor: palette.sand }]} />
        <Text style={[styles.cradleTitle, { color: palette.paper }]}>
          {loads.length ? 'With you, not on you' : 'A place to set it down'}
        </Text>
        <Text style={[styles.cradleCount, { color: palette.paper }]}>
          {String(loads.length)}
        </Text>
      </View>
      {!loads.length ? (
        <Text style={[styles.emptyCarryHint, { color: palette.paper }]}>
          Choose a capsule above. You can always bring it back.
        </Text>
      ) : null}
    </View>
  );
}

function mixColor(color: string, tint: string, amount: number) {
  const channels = (value: string) => [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ];
  const base = channels(color);
  const target = channels(tint);
  return `rgb(${base.map((channel, index) => Math.round(channel + (target[index] - channel) * amount)).join(', ')})`;
}

function colorWithAlpha(color: string, alpha: number) {
  if (color.startsWith('rgba')) return color;
  const value = color.replace('#', '');
  const hex = value.length === 3
    ? value.split('').map((part) => part + part).join('')
    : value.slice(0, 6);
  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  header: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 96,
    height: 36,
  },
  scroll: {
    flex: 1,
  },
  main: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 9,
    paddingBottom: 18,
    gap: 20,
  },
  intro: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  eyebrow: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 12,
    lineHeight: 17,
    letterSpacing: 2.1,
    textTransform: 'uppercase',
  },
  title: {
    maxWidth: 340,
    fontFamily: 'CanelaTextMedium',
    fontSize: 31,
    lineHeight: 38,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    maxWidth: 310,
    fontFamily: 'Archivo_400Regular',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    opacity: 0.82,
  },
  field: {
    position: 'relative',
  },
  pillPosition: {
    position: 'absolute',
    height: PILL_HEIGHT,
    shadowColor: '#061C2B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 11,
    elevation: 7,
  },
  pillShell: {
    height: PILL_HEIGHT,
    borderRadius: 24,
    padding: 1,
  },
  pillSurface: {
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 23,
    borderWidth: 1,
  },
  pillGlint: {
    position: 'absolute',
    top: 1,
    left: 8,
    right: 8,
    height: 12,
    borderRadius: 10,
  },
  pillInnerEdge: {
    position: 'absolute',
    top: 2,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.38)',
  },
  pillLabel: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: 0.05,
    textAlign: 'center',
  },
  cradle: {
    position: 'absolute',
    left: 0,
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 27,
    backgroundColor: 'rgba(15,49,69,0.3)',
    shadowColor: '#061C2B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.13,
    shadowRadius: 15,
  },
  cradleHeader: {
    position: 'absolute',
    top: 15,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  carryMark: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  cradleTitle: {
    flex: 1,
    fontFamily: 'Archivo_500Medium',
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.35,
  },
  cradleCount: {
    fontFamily: 'Archivo_500Medium',
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.55,
  },
  emptyCarryHint: {
    position: 'absolute',
    top: 54,
    left: 16,
    right: 16,
    fontFamily: 'Archivo_400Regular',
    fontSize: 14,
    lineHeight: 20,
    opacity: 0.72,
  },
  footer: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    paddingBottom: 4,
  },
  primaryButton: {
    width: '100%',
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 16,
    borderRadius: 28,
  },
  primaryButtonPressed: {
    transform: [{ scale: 0.985 }],
    opacity: 0.92,
  },
  primaryLabel: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 16,
    letterSpacing: 0.1,
  },
  noSignup: {
    fontFamily: 'Archivo_400Regular',
    fontSize: 14,
    lineHeight: 20,
    opacity: 0.76,
    textAlign: 'center',
    marginTop: 4,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  accountPrompt: {
    fontFamily: 'Archivo_400Regular',
    fontSize: 14,
    lineHeight: 20,
    opacity: 0.8,
  },
  signInLink: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  signInLabel: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    textDecorationLine: 'underline',
  },
});

import React, { useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useDerivedValue,
  Extrapolation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useIntroHaptics } from './useIntroHaptics';
import IntroConnections, { INTRO_SOURCES } from './IntroConnections';
import { Calendar3D, Clock, ContactShadow, INK, INK_SOFT, Rise, Shake, Watch } from './IntroObjects';
import IntroMeetingStory, { MEETING_INSIGHT } from './IntroMeetingStory';
import IntroPhoneNight, { PHONE_INSIGHT } from './IntroPhoneNight';
import IntroSuggestions, { SUGGESTIONS } from './IntroSuggestions';

import IntroConversation from './IntroConversation';
import IntroChatInsight from './IntroChatInsight';
import {
  ACKNOWLEDGEMENT, ANSWER, BUILDING_NOTES, CHAT_STATUS_LABELS, CHAT_TIMESTAMP, DARK_HOLD, DARK_IN_END, DARK_OUT_END,
  DARK_OUT_START, HAPTIC_TIMES, INTRO_TOTAL, MIDDLE_IN, MIDDLE_OUT, MIDDLE_START,
  QUESTION, REPLY_PROMPT, STORY_TOTAL, storyAt,
} from './introTimeline';

/*
 * Real clock rt runs 0..INTRO_TOTAL ms (see introTimeline.ts): dark -> connections ->
 * centred conversation -> insight charts -> suggestions -> dark.
 * Story scenes use story = storyAt(rt) (0..20000, unchanged beats, holding during chat).
 */
export { DARK_HOLD, DARK_IN_END, DARK_OUT_END, DARK_OUT_START, HAPTIC_TIMES, INTRO_TOTAL, MIDDLE_START, STORY_TOTAL };
const P1: [number, number] = [0, 6300];
const P2: [number, number] = [6300, 15000];
const P3: [number, number] = [15000, STORY_TOTAL];
export const INTRO_DARK = '#0C1E2C';
const NAVY = INTRO_DARK;
export const INTRO_PHASES = { connect: P1, insight: P2, suggest: P3, middleIn: MIDDLE_IN, middleOut: MIDDLE_OUT, darkIn: [0, DARK_IN_END], darkOut: [DARK_OUT_START, DARK_OUT_END] } as const;
export const PAIR_SLIDE: [number, number] = [10000, 10800];
export const PHONE_ENTER: [number, number] = [10200, 11000];
const pairEase = Easing.inOut(Easing.cubic);
const VEIL_IN = [0, DARK_HOLD, DARK_IN_END, DARK_OUT_START, DARK_OUT_END, INTRO_TOTAL];
const VEIL_OUT = [1, 1, 0, 0, 1, 1];
const veilEase = Easing.inOut(Easing.quad);

const wordmark = require('../../../assets/images/reviel-logo-white.png');

function usePhase(clock: Clock, [a, b]: [number, number], last = false) {
  return useAnimatedStyle(() => {
    const t = clock.value;
    const op = last
      ? interpolate(t, [a, a + 400], [0, 1], Extrapolation.CLAMP)
      : interpolate(t, [a, a + 400, b - 380, b], [a === 0 ? 1 : 0, 1, 1, 0], Extrapolation.CLAMP);
    const out = last ? 0 : interpolate(t, [b - 380, b], [0, -14], Extrapolation.CLAMP);
    return { opacity: op, transform: [{ translateY: out }] };
  });
}

function Segment({ clock, range }: { clock: Clock; range: [number, number] }) {
  const st = useAnimatedStyle(() => ({ transform: [{ scaleX: interpolate(clock.value, range, [0, 1], Extrapolation.CLAMP) }] }));
  return (
    <View style={styles.seg}>
      <Animated.View style={[styles.segFill, { transformOrigin: 'left' }, st]} />
    </View>
  );
}

const STEPS = [
  { k: 'Connect', t: 'Connect your apps.', d: 'Optional. Only with your permission.' },
  { k: 'Notice', t: 'See what drains you.', d: MEETING_INSIGHT + ' Last night: ' + PHONE_INSIGHT },
  { k: 'Try', t: 'Take steps before burnout.', d: SUGGESTIONS.map((x) => x.text).join(' ') },
] as const;

export default function HowRevielWorks({ reduceMotion, onDone }: { reduceMotion: boolean; onDone: (skipped: boolean) => void }) {
  const { height, width: winW } = useWindowDimensions();
  const compact = height < 780;
  const rt = useSharedValue(0);
  const clock = useDerivedValue(() => storyAt(rt.value)) as unknown as Clock;
  const [startedAt] = useState(() => Date.now());
  // Haptic cues are real-ms (HAPTIC_TIMES); introHaptics.ts must list them unscaled.
  const cancelHaptics = useIntroHaptics(!reduceMotion, 1);
  const cancelRef = useRef(cancelHaptics);
  cancelRef.current = cancelHaptics;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finished = useRef(false);
  const finish = (skipped = false) => {
    if (finished.current) return;
    finished.current = true;
    cancelRef.current?.();
    cancelAnimation(rt);
    doneRef.current(skipped);
  };

  useEffect(() => {
    if (reduceMotion) return;
    rt.value = withTiming(INTRO_TOTAL, { duration: INTRO_TOTAL, easing: Easing.linear });
    const timer = setTimeout(() => finish(false), INTRO_TOTAL);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') { clearTimeout(timer); finish(true); }
    });
    return () => { clearTimeout(timer); cancelAnimation(rt); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  const s1 = usePhase(clock, P1);
  const s2 = usePhase(clock, P2);
  const s3 = usePhase(clock, P3, true);
  const veil = useAnimatedStyle(() => {
    const v = interpolate(rt.value, VEIL_IN, VEIL_OUT, Extrapolation.CLAMP);
    return { opacity: veilEase(v) };
  });
  const middle = useAnimatedStyle(() => ({
    opacity: interpolate(rt.value, [MIDDLE_IN[0], MIDDLE_IN[1], MIDDLE_OUT[0], MIDDLE_OUT[1]], [0, 1, 1, 0], Extrapolation.CLAMP),
  }));
  const skipOnDark = useAnimatedStyle(() => {
    const v = interpolate(rt.value, VEIL_IN, VEIL_OUT, Extrapolation.CLAMP);
    return { opacity: veilEase(v) };
  });

  // Two cards side by side, each laid out natively for its column width.
  const avail = Math.min(340, winW - 44);
  const PAIR_GAP = 10;
  const colW = Math.floor((avail - PAIR_GAP) / 2);
  const initialCalendarWidth = Math.min(300, avail);
  const calSlide = useAnimatedStyle(() => {
    const p = pairEase(interpolate(clock.value, PAIR_SLIDE, [0, 1], Extrapolation.CLAMP));
    return {
      width: initialCalendarWidth + (colW - initialCalendarWidth) * p,
      transform: [{ translateX: (avail - initialCalendarWidth) / 2 * (1 - p) }],
    };
  });
  const phoneIn = useAnimatedStyle(() => {
    const p = pairEase(interpolate(clock.value, PHONE_ENTER, [0, 1], Extrapolation.CLAMP));
    return { opacity: interpolate(p, [0, 0.35], [0, 1], Extrapolation.CLAMP), transform: [{ perspective: 700 }, { translateX: (1 - p) * 90 }, { rotateY: `${(1 - p) * -18}deg` }] };
  });

  // Scale the stage down on short screens (540 tall and similar).
  const k = Math.max(0.72, Math.min(1, (height - 190) / 560));
  // Keep the two charts' labels full size on ordinary compact phones.
  const fit = { transform: [{ scale: Math.max(0.72, Math.min(1, (height - 160) / 400)) }] };

  const bg = (
    <LinearGradient colors={['#FCFDFD', '#F4F7F9', '#EEF3F6']} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
  );
  const logo = <Image source={wordmark} resizeMode="contain" accessibilityLabel="Reviel" style={[styles.logo, { tintColor: INK }]} />;

  if (reduceMotion) {
    return (
      <View style={StyleSheet.absoluteFill} testID="how-reviel-works-static">
        {bg}
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={[styles.top, { justifyContent: 'center' }]}>{logo}</View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.staticBody}>
            {/* 1 Connect */}
            <View style={styles.staticRow}>
              <Text style={styles.staticNum}>1</Text>
              <View style={{ flex: 1, gap: 4 }}>
                <Text accessibilityRole="header" style={styles.staticTitle}>{STEPS[0].t}</Text>
                <Text style={styles.body}>{INTRO_SOURCES.map((source) => source.name).join(' · ')}</Text>
                <Text style={styles.body}>{STEPS[0].d}</Text>
              </View>
            </View>
            {/* Conversation */}
            <View style={[styles.staticRow, { flexDirection: 'column', gap: 10 }]}>
              <Text style={[styles.body, { fontSize: 11, textAlign: 'center' }]}>{CHAT_TIMESTAMP}</Text>
              <View style={[styles.bubbleUser]}><Text style={styles.bubbleUserText}>{QUESTION}</Text></View>
              <View style={{ gap: 4 }}>
                {CHAT_STATUS_LABELS.map((label) => <Text key={label} style={styles.body}>{label}</Text>)}
              </View>
              <View style={styles.bubble}>
                <Text style={styles.from}>Reviel</Text>
                <Text style={styles.bubbleText}>{ANSWER}</Text>
              </View>
              <IntroChatInsight />
              <View style={styles.bubble}>
                <Text style={styles.from}>Reviel</Text>
                <Text style={styles.bubbleText}>{REPLY_PROMPT}</Text>
              </View>
              <View style={[styles.bubbleUser]}><Text style={styles.bubbleUserText}>{ACKNOWLEDGEMENT}</Text></View>
            </View>
            {/* 2 Notice */}
            <View style={styles.staticRow}>
              <Text style={styles.staticNum}>2</Text>
              <View style={{ flex: 1, gap: 8 }}>
                <Text accessibilityRole="header" style={styles.staticTitle}>{STEPS[1].t}</Text>
                <Text style={styles.body}>{STEPS[1].d}</Text>
              </View>
            </View>
            {/* 3 Try */}
            <View style={styles.staticRow}>
              <Text style={styles.staticNum}>3</Text>
              <View style={{ flex: 1, gap: 4 }}>
                <Text accessibilityRole="header" style={styles.staticTitle}>{STEPS[2].t}</Text>
                <Text style={styles.body}>{STEPS[2].d}</Text>
              </View>
            </View>
          </ScrollView>
          <View style={styles.footer}>
            <Pressable testID="intro-continue" accessibilityRole="button" onPress={() => finish(false)}
              style={({ pressed }) => [styles.cta, pressed && { opacity: 0.88 }]}>
              <Text style={styles.ctaLabel}>Continue</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} testID="how-reviel-works">
      {bg}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <View style={{ width: 76 }} />
          {logo}
          <View style={{ width: 76 }} />
        </View>
        <Animated.View style={[styles.progress, middle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Segment clock={clock} range={P1} />
          <Segment clock={clock} range={P2} />
          <Segment clock={clock} range={P3} />
        </Animated.View>

        <View style={styles.stage} accessible
          accessibilityLabel={[
            'How Reviel works.', STEPS[0].t,
            'For example ' + INTRO_SOURCES.map((x) => x.name).join(', ') + '. Optional and only with your permission.',
            'Someone asks: ' + QUESTION,
            CHAT_STATUS_LABELS.join('. ') + '.',
            'Reviel answers: ' + ANSWER,
            'An example weekly pattern with Sunday standing out.',
            BUILDING_NOTES.join(' '), REPLY_PROMPT,
            'They reply: ' + ACKNOWLEDGEMENT,
            STEPS[1].t,
            'In this example, Monday has four one-hour meetings in a row, 9am to 1pm, with no break.',
            'Last night, the phone was in use for 2 hours after 11pm: 40 minutes at 11pm, 55 at midnight and 25 at 1am.',
            STEPS[2].t,
            'Two small steps. Between meetings: take 5 minutes and drink water. Tonight: put your phone away before bed.',
          ].join(' ')}>
          <IntroConversation rt={rt} startedAt={startedAt} />
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, middle]}>

          {/* 1 Connect */}
          <Animated.View style={[styles.phase, s1, { gap: compact ? 10 : 18 }]}>
            <Text style={styles.title}>{STEPS[0].t}</Text>
            <View style={[styles.sourceMini, compact && { height: 74, transform: [{ scale: 0.46 }] }]}>
              <Shake clock={clock} at={1400} amp={3}>
                <Watch clock={clock} at={500} />
              </Shake>
              <Calendar3D clock={clock} at={900} />
            </View>
            <View style={compact ? { transform: [{ scale: Math.min(1, k + 0.1) }] } : undefined}>
              <IntroConnections clock={clock} />
            </View>
            <Rise clock={clock} at={4300} dy={6} tilt={0} style={styles.permRow}>
              <View style={styles.lock} />
              <Text style={styles.permText}>{STEPS[0].d}</Text>
            </Rise>
          </Animated.View>

          {/* 2 Pattern */}
          <Animated.View style={[styles.phase, s2, { gap: 18 }]}>
            <Text style={styles.title}>{STEPS[1].t}</Text>
            <View style={[styles.visual, fit]}>
              <View style={[styles.pair, { width: avail, gap: PAIR_GAP }]}>
                <Animated.View style={calSlide}>
                  <Rise clock={clock} at={6400} dy={24} tilt={18}>
                    <IntroMeetingStory clock={clock} />
                  </Rise>
                </Animated.View>
                <Animated.View style={[{ position: 'absolute', right: 0 }, phoneIn]}>
                  <IntroPhoneNight clock={clock} width={colW} />
                </Animated.View>
              </View>
            </View>
          </Animated.View>

          {/* 3 Step */}
          <Animated.View style={[styles.phase, s3, { gap: 18 }]}>
            <Text style={styles.title}>{STEPS[2].t}</Text>
            <View style={[styles.visual, fit]}>
              <Shake clock={clock} at={18500} amp={3}>
                <IntroSuggestions clock={clock} width={avail} />
              </Shake>
              <ContactShadow w={240} o={0.08} />
            </View>
          </Animated.View>

          </Animated.View>
        </View>

      </SafeAreaView>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: NAVY }, veil]}>
        <LinearGradient colors={['rgba(28,50,66,0.55)', 'rgba(12,30,44,0)']} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {/* Keep the full-screen tap target behind the visible Skip control. */}
      <Pressable
        testID="intro-tap-skip"
        accessible={false}
        onPress={() => finish(true)}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.safe]} edges={['top']}>
        <View pointerEvents="box-none" style={[styles.top, { justifyContent: 'flex-end' }]}>
          <Pressable testID="intro-skip" accessibilityRole="button" accessibilityLabel="Skip introduction" onPress={() => finish(true)} hitSlop={6}
            style={({ pressed }) => [styles.skip, pressed && { opacity: 0.8 }]}>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.skipDark, skipOnDark]} />
            <Text style={styles.skipLabel}>Skip</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, paddingHorizontal: 22 },
  top: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { width: 92, height: 32 },
  skip: { minHeight: 44, minWidth: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(36,62,79,0.16)', backgroundColor: 'rgba(255,255,255,0.7)' },
  skipDark: { borderRadius: 22, backgroundColor: '#F4F7F9' },
  skipLabel: { fontFamily: 'Archivo_600SemiBold', fontSize: 13, color: INK },
  progress: { flexDirection: 'row', gap: 6, marginTop: 4 },
  seg: { flex: 1, height: 2, borderRadius: 1, overflow: 'hidden', backgroundColor: 'rgba(36,62,79,0.1)' },
  segFill: { flex: 1, backgroundColor: INK },
  stage: { flex: 1 },
  phase: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', gap: 10 },
  pair: { flexDirection: 'row', alignItems: 'flex-start' },
  visual: { alignItems: 'center', gap: 10, marginTop: 6 },
  title: { maxWidth: 330, fontFamily: 'CanelaTextMedium', fontSize: 25, lineHeight: 31, letterSpacing: -0.3, textAlign: 'center', color: INK },
  lock: { width: 7, height: 8, borderRadius: 2, backgroundColor: '#8A6F2E' },
  sourceMini: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 100, transform: [{ scale: 0.6 }], marginVertical: -6 },
  permRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: '#F7F0DF' },
  permText: { fontFamily: 'Archivo_500Medium', fontSize: 11, lineHeight: 15, color: INK },
  staticBody: { flexGrow: 1, justifyContent: 'center', gap: 18, paddingVertical: 16 },
  staticRow: { flexDirection: 'row', gap: 14, paddingTop: 16, borderTopWidth: 1, borderColor: '#E1E8ED' },
  staticNum: { fontFamily: 'CanelaTextMedium', fontSize: 22, width: 18, color: '#8A6F2E' },
  staticTitle: { fontFamily: 'CanelaTextMedium', fontSize: 21, lineHeight: 27, color: INK },
  body: { fontFamily: 'Archivo_400Regular', fontSize: 14, lineHeight: 20, color: INK_SOFT },
  from: { fontFamily: 'Archivo_600SemiBold', fontSize: 10.5, letterSpacing: 1.1, textTransform: 'uppercase', color: '#8A6F2E', marginBottom: 3 },
  bubble: { alignSelf: 'flex-start', maxWidth: '94%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderTopLeftRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3EAEF', shadowColor: INK, shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  bubbleText: { fontFamily: 'Archivo_400Regular', fontSize: 15.5, lineHeight: 22, color: INK },
  bubbleUser: { alignSelf: 'flex-end', maxWidth: '84%', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 18, borderTopRightRadius: 6, backgroundColor: INK },
  bubbleUserText: { fontFamily: 'Archivo_500Medium', fontSize: 15.5, lineHeight: 22, color: '#F6F8F9' },
  footer: { paddingBottom: 4 },
  cta: { minHeight: 54, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: INK },
  ctaLabel: { fontFamily: 'Archivo_600SemiBold', fontSize: 14, color: '#FAFAFA' },
});

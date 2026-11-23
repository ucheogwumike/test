import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, KeyboardAvoidingView, LayoutChangeEvent, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ConfirmModal from '../../components/ConfirmModal';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { logout } from '../../store/slices/authSlice';
import { markFromOnboarding, markOnboardingSignupInProgress, markPartOneJustFinished, setOnboardingWizardData } from '../../store/onboardingWizardData';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import { capture, markOnboardingStartedIfNeeded } from '../../lib/analytics/posthog';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import colors from '../../constants/colors';
import { BreathingPause } from '../../components/onboarding/BreathingPause';
import { ReadingStory } from '../../components/onboarding/ReadingStory';
import { SHOW_UP_CHOICES } from '../../components/onboarding/storyData';
import { isQuestionAnswered } from '../../components/onboarding/answerGates';
import { toInsightsAnswers } from '../../components/onboarding/insightsAnswers';
import { intelligenceApi } from '../../api/intelligence';
import {
  Area, Bubble, buzz, Chip, Cta, EASE_SRC, FadeTo, Logo, Opt, Rise, s as k, SceneBackground, SceneTone, Skip, T, TypeText, useFit, useLater, useReduce, Scene, qz,
} from '../../components/onboarding/kit';
import { CountUp, DayCircle, DotGrid, Ring, StatOrb, StressWave, Threads, Track } from '../../components/onboarding/visuals';
import { QuestionnaireAtmosphere } from '../../components/onboarding/QuestionnaireAtmosphere';
import type { OnboardingChatScreenProps } from '../../types/navigation';
import type { OnboardingInsightCard, OnboardingReflection } from '../../types/api';

/* Part One — ported from the Replit "reviel" onboarding (questions, order, copy,
 * visuals and animations adopted as-is). Content/flow and the animation kit live
 * in src/components/onboarding/{kit,visuals,...}. This screen keeps the app's own
 * React Navigation + auth wiring: it does not call any backend API — answers are
 * kept in memory. Runs fully unauthenticated, start to finish (through
 * reading) — account creation happens afterward, at SignUpScreen (see
 * finish() below), not mid-questionnaire. There's no testimonial screen
 * before signup anymore: both testimonial pairs (Maya/Daniel, then
 * optionally Emily/Priya) now show together at the end of Part Two, after
 * the account already exists — see PostOnboardingChatScreen.tsx's proof-two. */

export type A = {
  name: string; cope: string[]; copeTxt: string; trig: string[]; trigTxt: string; wish: string[]; show: string[];
  notice: string; noticeTxt: string; become: string;
};
const EMPTY: A = {
  name: '', cope: [], copeTxt: '', trig: [], trigTxt: '', wish: [], show: [], notice: '', noticeTxt: '', become: '',
};

// 'corner' (who to reach out to) was dropped — Part Two's reachOutContact
// step already lets people add a real contact via the device picker, so
// asking again here with a manual name/phone form was redundant.
//
// 'stat-ai'/'stat-46'/'stat-3' are no longer their own forced steps — all
// three (plus the AI stat) now live behind Stat76's optional "See more
// metrics" modal below, so curious users can see them without everyone
// having to sit through all four research interludes back to back.
const STEP_IDS = ['name', 'cope', 'trigger', 'stat-76', 'wish', 'show-up', 'notice', 'become', 'breathing', 'reading'] as const;
type StepId = typeof STEP_IDS[number];
const TONE: Partial<Record<StepId, SceneTone>> = { 'stat-76': 'stat' };

/** What each step actually shows, for PostHog's step_label — the engineering
 * step_name/step_index above stay the stable identifiers; this just makes a
 * dashboard readable without a lookup table. */
const STEP_LABELS: Record<StepId, string> = {
  name: "What should I call you?",
  cope: 'When life gets too much, what do you usually do?',
  trigger: 'What usually gets you here?',
  'stat-76': 'Research stat: 76% had a physical symptom of stress in the past month',
  wish: "When you're stressed, what do you wish someone would do for you?",
  'show-up': 'How do you want me to show up for you?',
  notice: "How good are you at noticing when you're not okay?",
  become: "Who do you become when you're overwhelmed?",
  breathing: 'Breathing pause',
  reading: 'Your Reviel profile reading',
};

const COPE = ['Talk to someone', 'Disappear for a while', 'Keep myself busy', 'Sleep it off', "Pretend I'm fine", 'Something else'];
const TRIG = ['Work or school', 'Relationships', 'Money', 'Family', 'Loneliness', 'Uncertainty about my future', "Honestly, I don't know"];
const WISH = ['Listen without judging me', 'Help me settle', 'Give me space', 'Distract me', 'Just check on me', 'Help me figure things out'];
const SAY: Record<string, string> = {
  'Listen without judging me': 'Listen first. No judgement. Noted.', 'Help me settle': 'Help you settle, before anything else. Noted.',
  'Give me space': 'Give you room, and wait until you come back. Noted.', 'Distract me': 'Take your mind somewhere else for a while. Noted.',
  'Just check on me': 'Check on you, without making a thing of it. Noted.', 'Help me figure things out': 'Think it through with you, step by step. Noted.',
};
const SHOW = [...SHOW_UP_CHOICES, 'All of these'];
const NOTICE = ['I notice immediately', "Usually, but sometimes it's too late", "I don't notice until I crash", "I'm honestly not sure"];
const BECOME = ['I shut everyone out', 'I overthink everything', 'I get irritated easily', "I keep pretending I'm okay", 'I need constant reassurance', "I don't know, I just feel different"];

const q = (t: string) => `“${t}”`;

/** Three reading sentences from actual answers — same matching as the source. */
export function readingLines(a: A): string[] {
  const has = (arr: string[], v: string) => arr.includes(v);
  const s1 = a.become === 'I shut everyone out' || a.become === "I keep pretending I'm okay" || has(a.cope, 'Disappear for a while') || has(a.cope, "Pretend I'm fine")
    ? 'It sounds like you often keep things to yourself.'
    : has(a.cope, 'Talk to someone') ? 'It sounds like talking things through with someone matters to you.'
      : a.become === 'I overthink everything' ? 'Your mind may keep going when things pile up.'
        : a.become === 'I get irritated easily' ? 'Stress may come out as a shorter fuse sometimes.'
          : a.become === 'I need constant reassurance' ? 'Reassurance may matter more when things get heavy.'
            : "How stress shows up in you is still taking shape, and that's okay.";
  const s2 = has(a.cope, 'Keep myself busy') || has(a.cope, "Pretend I'm fine") || a.notice === "I don't notice until I crash"
    ? 'You may push through before letting yourself slow down.'
    : has(a.cope, 'Sleep it off') ? 'Sleep seems to be where you go when it gets to be too much.'
      : a.notice === 'I notice immediately' ? "You seem to notice fairly early when you're not okay."
        : a.notice === "Usually, but sometimes it's too late" ? 'You often notice, though sometimes later than you would like.'
          : "It may not always be easy to see it coming.";
  const connect = has(a.show, 'Keep me connected to people I care about') || has(a.show, 'All of these') || has(a.wish, 'Just check on me') || has(a.wish, 'Listen without judging me');
  const s3 = connect
    ? (has(a.cope, 'Talk to someone') ? 'Connection seems to help, and you already reach for it.' : "Connection may help, even when reaching out feels hard.")
    : has(a.wish, 'Give me space') ? 'Space may help, as long as someone is still there after.'
      : has(a.wish, 'Help me settle') ? 'Settling first may help before anything else.'
        : has(a.wish, 'Help me figure things out') ? 'Thinking it through, step by step, may help most.'
          : has(a.wish, 'Distract me') ? 'A change of focus may help more than talking about it.'
            : "What helps you most is something we'll find together.";
  return [s1, s2, s3];
}

function buildPlaceholderReflection(): OnboardingReflection {
  return {
    headline: 'You may be noticing the weight only after it has built.',
    reflection:
      'Your answers suggest that pressure has been present for a while, but its early signals can be ' +
      'easy to miss. Your body and behavior may be speaking before you consciously name what is ' +
      'happening — showing up as tightness, racing thoughts, or a quiet you pull back into. Right now, ' +
      'what may help most is discovering what kind of support actually feels right, and letting the ' +
      'people around you in on that before you need them to already know.',
  };
}

/** Readable "field: value; field: value…" summary for PostOnboardingWowScreen's free-text request. */
function buildReflectiveAnswersSummary(a: A): string {
  const parts: string[] = [];
  if (a.name.trim()) parts.push(`preferred_name: ${a.name.trim()}`);
  if (a.cope.length || a.copeTxt.trim()) parts.push(`cope: [${a.cope.join(', ')}]${a.copeTxt.trim() ? ` (${a.copeTxt.trim()})` : ''}`);
  if (a.trig.length || a.trigTxt.trim()) parts.push(`trigger: [${a.trig.join(', ')}]${a.trigTxt.trim() ? ` (${a.trigTxt.trim()})` : ''}`);
  if (a.wish.length) parts.push(`wish: [${a.wish.join(', ')}]`);
  if (a.show.length) parts.push(`show_up: [${a.show.join(', ')}]`);
  if (a.notice || a.noticeTxt.trim()) parts.push(`notice: ${a.notice}${a.noticeTxt.trim() ? ` (${a.noticeTxt.trim()})` : ''}`);
  if (a.become) parts.push(`become: ${a.become}`);
  return parts.join('; ');
}

/* multi-toggle helper */
const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/* ── scene shell ───────────────────────────────────────────────────────── */
type Ctx = {
  stepId: StepId; a: A; set: <K extends keyof A>(key: K, v: A[K]) => void; setA: React.Dispatch<React.SetStateAction<A>>;
  next: () => void; skip: () => void; back: () => void; goNeedHelp: () => void; goQuit: () => void; fit: ReturnType<typeof useFit>; busy: boolean;
  scrollTo?: (y: number) => void;
  readTouched?: boolean;
  onReadDone?: () => void;
  insightCards?: OnboardingInsightCard[] | null;
};

function TopBar({ count, back, onSkip, busy, skipLabel = 'Skip', skipAccessibilityLabel }: {
  count?: string; back?: () => void; onSkip?: () => void; busy?: boolean; skipLabel?: string; skipAccessibilityLabel?: string;
}) {
  return (
    <Rise d={0} style={k.bar}>
      <View style={st.barSide}>
        <Pressable testID="onboarding-back-button" accessibilityRole="button" accessibilityLabel="Go back" onPress={back} hitSlop={12} style={k.backBtn} disabled={!back}>
          {back ? <Text style={k.backText}>{'←'}</Text> : null}
        </Pressable>
      </View>
      <View style={st.barCenter}><Logo /></View>
      <View style={[st.barSide, { alignItems: 'flex-end' }]}>
        {onSkip ? (
          <Pressable testID="onboarding-header-skip" accessibilityRole="button" accessibilityLabel={skipAccessibilityLabel ?? (skipLabel === 'Cancel' ? 'Cancel viewing more metrics' : 'Skip this screen')}
            disabled={busy} accessibilityState={{ disabled: !!busy }} onPress={onSkip}
            style={({ pressed }) => [st.headerSkip, { opacity: busy ? 0.4 : pressed ? 0.65 : 1 }]}>
            <Text style={st.headerSkipText}>{skipLabel}</Text>
          </Pressable>
        ) : (
          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} accessibilityLabel={count ? `Question ${count}` : undefined} style={st.count}>{count ?? ''}</Text>
        )}
      </View>
    </Rise>
  );
}
function Foot({ c, label = 'Continue', skip = true, d = 0.6, wait }: { c: Ctx; label?: string; skip?: boolean; d?: number; wait?: boolean }) {
  return (
    <Rise d={d} style={[k.foot, { paddingTop: c.fit.v(16) }]}>
      <Cta label={label} onPress={c.next} wait={wait || c.busy || !isQuestionAnswered(c.stepId, c.a as unknown as Parameters<typeof isQuestionAnswered>[1])} />
      {skip ? <Skip onPress={c.skip} /> : null}
      <NeedHelpButton onPress={c.goNeedHelp} />
      <Pressable testID="onboarding-quit-button" accessibilityRole="button" accessibilityLabel="Exit onboarding" hitSlop={8} onPress={c.goQuit} style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', opacity: 0.5, fontFamily: T.sans, fontSize: 13, textDecorationLine: 'underline' }}>Exit onboarding</Text>
      </Pressable>
    </Rise>
  );
}

/* ── 01 name ───────────────────────────────────────────────────────────── */
function NameStep({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const { later } = useLater();
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const v = c.a.name.trim();
  const w = useRef(new Animated.Value(Math.min(318, v.length * 22))).current;
  useEffect(() => { later(() => ref.current?.focus(), reduce ? 0 : 900); }, [later, reduce]);
  useEffect(() => {
    const to = Math.min(318, v.length * 22);
    if (reduce) { w.setValue(to); return; }
    Animated.timing(w, { toValue: to, duration: 350, easing: EASE_SRC, useNativeDriver: false }).start();
  }, [v.length, reduce, w]);
  return (
    <>
      <TopBar count="1 of 7" back={c.back} />
      <Bubble text={q('I’ll speak to you like a person, by name, not like an app. Let’s start there.')} />
      <Rise d={0.35}><Text accessibilityRole="header" style={[k.q, qz(c.fit.k), { marginTop: 8 }]}>What should I call you?</Text></Rise>
      <Rise d={0.45}><Text style={k.label}>Your name</Text></Rise>
      <Rise d={0.45}>
        <TextInput ref={ref} testID="onboarding-name-input" accessibilityLabel="Your name" value={c.a.name} autoComplete="given-name" textContentType="givenName"
          onChangeText={(t) => { c.set('name', t); buzz('select'); }} placeholder="Your name" placeholderTextColor="rgba(255,255,255,0.4)"
          selectionColor={T.gold} autoCapitalize="words" returnKeyType="done" onSubmitEditing={() => v && c.next()} style={k.input} />
        <Animated.View pointerEvents="none" testID="onboarding-name-underline" style={{ position: 'absolute', left: 36, bottom: -1, height: 2, borderRadius: 1, backgroundColor: T.gold, width: w }} />
      </Rise>
      <Rise d={0.5}><Text style={[k.hint, { marginTop: 12 }]}>This is the name I'll use when it's just us.</Text></Rise>
      <FadeTo on={!!v} duration={500} style={{ marginTop: c.fit.v(44), marginHorizontal: 22, minHeight: 56 }}>
        <Text testID="onboarding-name-greeting" accessibilityLiveRegion="polite" style={st.hello}>{v ? `Hello, ${v}.` : ''}</Text>
      </FadeTo>
      <Foot c={c} skip={false} wait={!v} />
    </>
  );
}

/* ── 02 cope ───────────────────────────────────────────────────────────── */
function CopeStep({ c }: { c: Ctx }) {
  return (
    <>
      <TopBar count="2 of 7" back={c.back} />
      <Bubble text={q('Hey. Before we get started, I want to understand you. Not just your stress level. So let’s go.')} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, qz(c.fit.k), { marginTop: c.fit.v(22) }]}>When life gets too much, what do you usually do?</Text></Rise>
      <Rise d={0.35}><Text style={k.hint}>In your own words, or pick what fits.</Text></Rise>
      <Rise d={0.45} style={[k.chips, { marginTop: c.fit.v(16) }]}>
        {COPE.map((o, i) => <Chip key={o} label={o} index={i} bob on={c.a.cope.includes(o)} compact={c.fit.k < 0.9} onPress={() => c.setA((x) => ({ ...x, cope: toggle(x.cope, o) }))} />)}
      </Rise>
      <Rise d={0.55}><Text style={[k.label, { marginTop: c.fit.v(18) }]}>In your own words</Text></Rise>
      <Rise d={0.55}><Area testID="onboarding-cope-text" label="In your own words" value={c.a.copeTxt} onChangeText={(t) => c.set('copeTxt', t)} placeholder="Whatever comes to mind is enough" /></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── 03 trigger ────────────────────────────────────────────────────────── */
const TRIG_ROWS: string[][] = [['Work or school', 'Relationships'], ['Money', 'Family', 'Loneliness'], ['Uncertainty about my future'], ["Honestly, I don't know"]];
type Box = { x: number; y: number; width: number; height: number };
function TriggerStep({ c }: { c: Ctx }) {
  const [chipLay, setChipLay] = useState<Record<string, Box>>({});
  const [rowLay, setRowLay] = useState<Record<number, Box>>({});
  const [box, setBox] = useState({ w: 0, h: 0 });
  const on = c.a.trig;
  const rowOf = (o: string) => TRIG_ROWS.findIndex((r) => r.includes(o));
  const pts = on.map((o) => {
    const l = chipLay[o]; const r = rowLay[rowOf(o)];
    return l && r ? [r.x + l.x + l.width / 2, r.y + l.y + l.height / 2] as [number, number] : null;
  }).filter((p): p is [number, number] => !!p);
  let idx = 0;
  return (
    <>
      <TopBar count="3 of 7" back={c.back} />
      <Rise d={0.2}><Text accessibilityRole="header" style={[k.q, qz(c.fit.k), { marginTop: c.fit.v(22) }]}>What usually gets you here?</Text></Rise>
      <Rise d={0.25}><Text style={k.hint}>Choose anything that fits.</Text></Rise>
      <Rise d={0.35} style={{ marginTop: c.fit.v(20), marginHorizontal: 22 }}>
        <View onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ gap: 10 }}>
          <Threads points={pts} w={box.w} h={box.h} />
          {TRIG_ROWS.map((row, ri) => (
            <View key={ri} onLayout={(e: LayoutChangeEvent) => { const l = e.nativeEvent.layout; setRowLay((m) => ({ ...m, [ri]: l })); }}
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, zIndex: 2 }}>
              {row.map((o) => {
                const i = idx++;
                return (
                  <Chip key={o} label={o} index={i} on={on.includes(o)} compact={c.fit.k < 0.9}
                    onLayout={(e) => { const l = e.nativeEvent.layout; setChipLay((m) => ({ ...m, [o]: l })); }}
                    onPress={() => c.setA((x) => ({ ...x, trig: toggle(x.trig, o) }))} />
                );
              })}
            </View>
          ))}
        </View>
      </Rise>
      <FadeTo on={on.length > 1} duration={500} style={{ marginTop: 14, minHeight: 20, marginHorizontal: 22 }}>
        <Text accessibilityLiveRegion="polite" style={{ color: T.gold, fontFamily: T.sans, fontSize: 13 }}>{on.length > 1 ? `${on.length} things. They often feed each other.` : ''}</Text>
      </FadeTo>
      <Rise d={0.45}><Text style={k.label}>Your feeling</Text></Rise>
      <Rise d={0.45}><Area testID="onboarding-trigger-text" label="Your feeling" value={c.a.trigTxt} onChangeText={(t) => c.set('trigTxt', t)} placeholder="You can also describe how you're feeling in your own words" /></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── 04 stat 76 ────────────────────────────────────────────────────────── */
function Stat76({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const { later } = useLater();
  const [run, setRun] = useState(0);
  const [showMoreMetrics, setShowMoreMetrics] = useState(false);
  const [metricPage, setMetricPage] = useState(0);
  useEffect(() => { if (!reduce) later(() => setRun(1), 700); }, [later, reduce]);
  return (
    <>
      <TopBar back={c.back} onSkip={c.skip} />
      <Rise d={0.2} style={st.statEb}><Text style={[k.eyebrow, { opacity: 1, color: T.gold }]}>What the research says</Text></Rise>
      <Rise d={0.35} style={{ marginTop: c.fit.v(14) }}><StatOrb size={Math.round(150 * Math.max(0.72, c.fit.k))} label="76 percent"><CountUp key={run} to={76} ms={1500} start={run > 0 || reduce} style={[st.orbNum, { fontSize: 46 * Math.max(0.75, c.fit.k) }]} /></StatOrb></Rise>
      <Rise d={0.5}><Text style={k.statT}>of U.S. adults had at least one physical symptom of stress in the past month.</Text></Rise>
      <Rise d={0.7}><Text style={k.statS}>The most common were headache, fatigue, and changes in how they slept.</Text></Rise>
      <Rise d={1.6} style={[k.card, { marginTop: c.fit.v(22), backgroundColor: 'rgba(233,174,92,0.08)', borderColor: 'rgba(233,174,92,0.35)' }]}><Text style={k.cardText}>Stress arrives in the body first. Usually before anyone names it.</Text></Rise>
      <Rise d={1.8}><Text style={k.cite}>American Psychological Association, <Text style={{ fontStyle: 'italic' }}>Stress in America</Text>, 2022. 3,192 U.S. adults.</Text></Rise>
      <Pressable
        testID="onboarding-see-more-metrics"
        accessibilityRole="button"
        accessibilityLabel="See more metrics"
        accessibilityHint="Opens the other research interludes in a full-screen view"
        onPress={() => { setMetricPage(0); setShowMoreMetrics(true); }}
        style={({ pressed }) => [{ alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, marginTop: 12, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(233,174,92,0.7)', backgroundColor: 'rgba(233,174,92,0.12)' }, pressed && { opacity: 0.8 }]}
      >
        <Text style={{ color: T.gold, fontFamily: T.sansSemi, fontSize: 15 }}>See more metrics</Text>
      </Pressable>
      <MoreMetricsModal c={c} visible={showMoreMetrics} page={metricPage} onPage={setMetricPage} onClose={() => setShowMoreMetrics(false)} />
      <Foot c={c} skip={false} d={1.9} />
    </>
  );
}

/** An optional detour: closing it never advances onboarding or changes answers. */
function MoreMetricsModal({ c, visible, page, onPage, onClose }: {
  c: Ctx; visible: boolean; page: number; onPage: (page: number) => void; onClose: () => void;
}) {
  const reduce = useReduce();
  const insets = useSafeAreaInsets();
  const Metric = [StatAI, Stat46, Stat3][page];
  return (
    <Modal visible={visible} animationType={reduce ? 'none' : 'slide'} presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}>
      {/* <Modal> renders in its own native layer, never over AppBackground —
          unlike every other scene here, so it needs its own solid backdrop
          instead of relying on SceneBackground's tint-only overlay. */}
      <View testID="onboarding-more-metrics-modal" accessibilityViewIsModal style={[st.screen, { backgroundColor: colors.seaDeep }]}>
        <SceneBackground tone="stat" />
        <StatusBar style="light" />
        <View style={{ paddingTop: Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + c.fit.v(8) }}>
          <TopBar back={() => (page > 0 ? onPage(page - 1) : onClose())} onSkip={onClose} skipLabel="Cancel" />
        </View>
        <Rise key={page} d={0} style={{ flex: 1, minHeight: 0 }}>
          <ScrollView testID="onboarding-more-metrics-page" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingBottom: 16 }}>
            <Metric c={c} />
          </ScrollView>
        </Rise>
        <View style={[k.foot, { marginTop: 0, paddingTop: 10, paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 12) }]}>
          <Text accessibilityLiveRegion="polite" style={[k.fine, { marginBottom: 10 }]}>Metric {page + 1} of 3</Text>
          <Cta testID="onboarding-more-metrics-next" label={page === 2 ? 'Done' : 'Next'} onPress={() => (page === 2 ? onClose() : onPage(page + 1))} />
        </View>
      </View>
    </Modal>
  );
}

/* ── 05 wish ───────────────────────────────────────────────────────────── */
function WishStep({ c }: { c: Ctx }) {
  const [last, setLast] = useState<string>(c.a.wish[c.a.wish.length - 1] ?? '');
  const show = c.a.wish.length > 0 && !!last;
  return (
    <>
      <TopBar count="4 of 7" back={c.back} />
      <Rise d={0.2}><Text accessibilityRole="header" style={[k.q, qz(c.fit.k), { marginTop: c.fit.v(22) }]}>When you're stressed, what do you wish someone would do for you?</Text></Rise>
      <Rise d={0.35} style={[k.chips, { marginTop: c.fit.v(20), rowGap: 16, columnGap: 14 }]}>
        {WISH.map((o, i) => <Chip key={o} label={o} index={i} on={c.a.wish.includes(o)} onPress={() => {
          const nextArr = toggle(c.a.wish, o);
          c.set('wish', nextArr);
          setLast(nextArr.includes(o) ? o : nextArr[nextArr.length - 1] ?? '');
        }} />)}
      </Rise>
      <Rise d={0.45}><Text style={[k.hint, { marginTop: c.fit.v(22), fontSize: 14 }]}>There's no right answer here. I'm asking so I don't do the wrong thing later.</Text></Rise>
      <FadeTo on={show} duration={500} style={[k.bubble, { marginTop: c.fit.v(22) }]}>
        {show ? <TypeText key={last} text={q(SAY[last])} delay={0} style={k.bubbleText} /> : <Text style={k.bubbleText}> </Text>}
      </FadeTo>
      <Foot c={c} />
    </>
  );
}

/* ── 06 show up (All of these cascades 90ms) ───────────────────────────── */
function ShowUpStep({ c }: { c: Ctx }) {
  const { later } = useLater();
  const press = (o: string) => {
    const on = !c.a.show.includes(o);
    if (o === 'All of these' && on) {
      SHOW.forEach((x, i) => later(() => { c.setA((p) => ({ ...p, show: p.show.includes(x) ? p.show : [...p.show, x] })); buzz('select'); }, i * 90));
      return;
    }
    c.setA((p) => ({ ...p, show: toggle(p.show.filter((x) => o === 'All of these' || x !== 'All of these'), o) }));
  };
  return (
    <>
      <TopBar count="5 of 7" back={c.back} />
      <Bubble text={q('I’m starting to get a sense of you.')} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, qz(c.fit.k), { marginTop: c.fit.v(22) }]}>How do you want me to show up for you?</Text></Rise>
      <Rise d={0.4} style={[k.opts, { marginTop: c.fit.v(16), gap: c.fit.v(10) }]}>
        {SHOW.map((o) => <Opt key={o} label={o} square on={c.a.show.includes(o)} compact={c.fit.k < 0.9} onPress={() => press(o)} />)}
      </Rise>
      <Foot c={c} />
    </>
  );
}

/* ── stat AI (modal page 1) ───────────────────────────────────────────── */
function StatAI({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const { later } = useLater();
  const [s1, setS1] = useState(reduce); const [s2, setS2] = useState(reduce);
  useEffect(() => { later(() => setS1(true), 600); later(() => setS2(true), 1500); }, [later]);
  const sz = Math.max(0.8, c.fit.k);
  return (
    <>
      <Rise d={0.25} style={{ marginTop: c.fit.v(20) }}><StatOrb size={Math.round(132 * Math.max(0.72, c.fit.k))} label="27 percent"><CountUp to={27} start={s1} style={[st.orbNum, { fontSize: 42 * sz }]} /></StatOrb></Rise>
      <Rise d={0.4}><Text style={k.statT}>of people who use AI have already brought something about their mental health to it.</Text></Rise>
      <Rise d={0.5}><Track pct={27} color={T.gold} start={s1} /></Rise>
      <Rise d={0.6}><View style={[k.divider, { marginTop: c.fit.v(26) }]} /></Rise>
      <Rise d={1.2} style={{ marginTop: c.fit.v(16) }}><StatOrb size={Math.round(112 * Math.max(0.72, c.fit.k))} color="#d8e6ec" label="40 percent"><CountUp to={40} start={s2} style={[st.orbNum, { fontSize: 36 * sz }]} /></StatOrb></Rise>
      <Rise d={1.3}><Text style={k.statT}>would, but haven't yet.</Text></Rise>
      <Rise d={1.3}><Track pct={40} color="rgba(255,255,255,0.7)" start={s2} /></Rise>
      <Rise d={2.2} style={[k.card, { marginTop: c.fit.v(22) }]}><TypeText text="Most of that happens in a blank chat that starts over every time. You've been telling me who you are. I don't start over." delay={2500} style={k.cardText} /></Rise>
      <Rise d={2.3}><Text style={k.cite}>Bodner, Lim, Siddals, Goldberg & Torous, <Text style={{ fontStyle: 'italic' }}>npj Digital Public Health</Text>, 2026. Estimate across 19 surveys of AI users.</Text></Rise>
    </>
  );
}

/* ── stat 46 (modal page 2) ───────────────────────────────────────────── */
function Stat46({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const { later } = useLater();
  const [a1, setA1] = useState(reduce); const [a2, setA2] = useState(reduce); const [days, setDays] = useState(reduce ? 5 : 0);
  useEffect(() => {
    if (reduce) return;
    later(() => setA1(true), 500); later(() => setA2(true), 1400);
    for (let i = 0; i < 5; i++) later(() => { setDays(i + 1); buzz('select'); }, 1700 + i * 150);
  }, [later, reduce]);
  return (
    <>
      <Rise d={0.2} style={{ marginTop: c.fit.v(18) }}><StatOrb size={Math.round(150 * Math.max(0.72, c.fit.k))} color="#2f5b73" ring={T.gold} label="46 percent"><Ring pct={0.46} start={a1} size={Math.round(136 * Math.max(0.72, c.fit.k))} /></StatOrb></Rise>
      <Rise d={0.4}><Text style={k.statT}>of Americans now own a health wearable.</Text></Rise>
      <Rise d={0.5}><View style={[k.divider, { marginTop: c.fit.v(26) }]} /></Rise>
      <Rise d={1.1} style={{ marginTop: c.fit.v(14) }}><StatOrb size={Math.round(112 * Math.max(0.72, c.fit.k))} label="83 percent"><CountUp to={83} start={a2} style={[st.orbNum, { fontSize: 36 * Math.max(0.75, c.fit.k) }]} /></StatOrb></Rise>
      <Rise d={1.2}><Text style={k.statT}>wear it five or more days a week.</Text></Rise>
      <Rise d={1.3} style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 16 }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <DayCircle key={i} label={d} on={days > i} />)}
      </Rise>
      <Rise d={2.3} style={[k.card, { marginTop: c.fit.v(22) }]}><Text style={k.cardText}>A number can tell you what changed. It can't tell you what changed it.</Text></Rise>
      <Rise d={2.4}><Text style={k.cite}>Rock Health, <Text style={{ fontStyle: 'italic' }}>Consumer Adoption of Digital Health</Text>, 2025 survey. About 8,000 respondents.</Text></Rise>
    </>
  );
}

/* ── stat 3.3 (modal page 3) ──────────────────────────────────────────── */
function Stat3({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const { later } = useLater();
  const order = useMemo(() => { const keep = new Set([7, 48, 83]); return Array.from({ length: 100 }, (_, i) => i).filter((i) => !keep.has(i)).sort(() => Math.random() - 0.5); }, []);
  const [day, setDay] = useState(reduce ? 30 : 0);
  const [z, setZ] = useState(reduce);
  useEffect(() => {
    if (reduce) return;
    for (let d = 1; d <= 30; d++) later(() => setDay(d), 600 + d * 70);
    later(() => setZ(true), 3000);
  }, [later, reduce]);
  const upto = day ? Math.round(97 * (1 - Math.pow(1 - day / 30, 2.2))) : 0;
  const gone = useMemo(() => new Set(order.slice(0, upto)), [order, upto]);
  const dots = useMemo(() => Array.from({ length: 100 }, (_, i) => (gone.has(i) ? 'gone' : 'lit') as 'gone' | 'lit'), [gone]);
  const sz = Math.max(0.8, c.fit.k);
  return (
    <>
      <Rise d={0.25} style={{ marginTop: c.fit.v(14) }}><StatOrb size={Math.round(140 * Math.max(0.72, c.fit.k))} label="3.3 percent"><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={[st.orbNum, { fontSize: 38 * sz }]}>{day === 30 ? '3.3%' : `${100 - upto}%`}</Text></StatOrb></Rise>
      <Rise d={0.35}><Text style={[k.statT, { fontSize: 18 }]}>of people are still opening a mental health app 30 days after they installed it.</Text></Rise>
      <Rise d={0.45}><DotGrid state={dots} /></Rise>
      <Rise d={0.45}><Text style={{ textAlign: 'center', color: '#fff', fontSize: 12, letterSpacing: 1.5, opacity: 0.7, marginTop: 8, fontFamily: T.sans, fontVariant: ['tabular-nums'] }}>DAY {Math.max(1, day)}</Text></Rise>
      <Rise d={0.5}><View style={[k.divider, { marginTop: c.fit.v(18) }]} /></Rise>
      <FadeTo on={z} duration={900} pointerEvents="none">
        <View style={{ marginTop: c.fit.v(12) }}><StatOrb size={Math.round(100 * Math.max(0.72, c.fit.k))} color="#d8e6ec" label="0 percent"><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={[st.orbNum, { fontSize: 34 * sz }]}>0%</Text></StatOrb></View>
        <Text style={[k.statT, { fontSize: 18, marginTop: 8 }]}>is the median for breathing-exercise apps.</Text>
      </FadeTo>
      <Rise d={3.4} style={[k.card, { marginTop: c.fit.v(22) }]}><Text style={[k.cardText, { fontSize: 15 }]}>Not because people stopped caring. Because something you have to remember to open can't notice anything on its own.</Text></Rise>
      <Rise d={3.5}><Text style={k.cite}>Baumel, Muench, Edan & Kane, <Text style={{ fontStyle: 'italic' }}>Journal of Medical Internet Research</Text>, 2019. Median 30-day retention across mental health apps.</Text></Rise>
    </>
  );
}

/* ── 08 notice ─────────────────────────────────────────────────────────── */
function NoticeStep({ c }: { c: Ctx }) {
  const waveW = Math.min(c.fit.width - 44, 346 * (0.55 + 0.45 * c.fit.k));
  return (
    <>
      <TopBar count="6 of 7" back={c.back} />
      <Rise d={0.2}><Text accessibilityRole="header" style={[k.q, qz(c.fit.k), { marginTop: c.fit.v(22) }]}>How good are you at noticing when you're not okay?</Text></Rise>
      <Rise d={0.35} style={[k.opts, { marginTop: c.fit.v(16), gap: c.fit.v(10) }]}>
        {NOTICE.map((o) => <Opt key={o} label={o} on={c.a.notice === o} compact={c.fit.k < 0.9} onPress={() => c.set('notice', c.a.notice === o ? '' : o)} />)}
      </Rise>
      <Rise d={0.45}><Text style={[k.label, { marginTop: c.fit.v(18) }]}>Describe it if you can</Text></Rise>
      <Rise d={0.45}><Area label="Describe it if you can" value={c.a.noticeTxt} onChangeText={(t) => c.set('noticeTxt', t)} placeholder="Whatever comes to mind is enough" /></Rise>
      <Rise d={0.6} style={{ marginTop: c.fit.v(18), alignItems: 'center' }}><StressWave value={c.a.notice} width={waveW} /></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── 09 become ─────────────────────────────────────────────────────────── */
function BecomeStep({ c }: { c: Ctx }) {
  return (
    <>
      <TopBar count="7 of 7" back={c.back} />
      <Rise d={0.2}><Text accessibilityRole="header" style={[k.q, qz(c.fit.k), { marginTop: c.fit.v(22) }]}>Who do you become when you're overwhelmed?</Text></Rise>
      <Rise d={0.35} style={[k.opts, { marginTop: c.fit.v(16), gap: c.fit.v(10) }]}>
        {BECOME.map((o) => <Opt key={o} label={o} on={c.a.become === o} compact={c.fit.k < 0.9} onPress={() => c.set('become', c.a.become === o ? '' : o)} />)}
      </Rise>
      <Rise d={0.45}><Text style={[k.hint, { marginTop: c.fit.v(16), fontSize: 14 }]}>That's the last one for now — I'll bring your reflection together.</Text></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── 11 breathing (optional, unnumbered) ──────────────────────────────── */
function BreathingStep({ c, active }: { c: Ctx; active: boolean }) {
  const size = Math.round(Math.min(c.fit.width * 0.56, 230) * (0.78 + 0.22 * c.fit.k));
  return (
    <>
      <TopBar back={c.back} />
      <BreathingPause active={active} size={size} onDone={c.next} />
    </>
  );
}

/* ── 12 reading ────────────────────────────────────────────────────────── */
function ReadingStep({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const lines = useMemo(() => readingLines(c.a), [c.a]);
  const name = c.a.name.trim();
  const storyY = useRef(0);
  return (
    <>
      <Rise d={0.15}><Text style={[k.eyebrow, { marginTop: c.fit.v(26), marginHorizontal: 26, color: T.gold, opacity: 1 }]}>Your Reviel profile</Text></Rise>
      <Rise d={0.3}>
        <Text accessibilityRole="header" style={[st.readHead, c.fit.k < 0.85 && { fontSize: 32, lineHeight: 37 }]}>
          {name ? `${name}, here’s what I’ve understood.` : 'Here’s what I’ve understood.'}
        </Text>
      </Rise>
      <Rise d={0.45}><Text style={[st.readNote, { marginTop: 10, marginHorizontal: 26 }]}>Three glimpses of what matters to you. Tap See more whenever you'd like a closer look.</Text></Rise>
      <View onLayout={(e) => { storyY.current = e.nativeEvent.layout.y; }}>
        <Rise d={0.55}><ReadingStory answers={c.a} lines={lines} interrupted={!!c.readTouched} onComplete={() => c.onReadDone?.()} insights={c.insightCards}
          onFocus={(y) => c.scrollTo?.(y === 'top' ? 0 : storyY.current + y - c.fit.v(32))} /></Rise>
      </View>
      <Text style={[st.readNote, { marginTop: c.fit.v(16), marginHorizontal: 26, opacity: reduce ? 0.72 : 0.6 }]}>This comes only from what you've told me so far. It is not a diagnosis, and it gets more specific once I can see your week.</Text>
    </>
  );
}

/* ── screen ────────────────────────────────────────────────────────────── */
export default function OnboardingChatScreen({ navigation }: OnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  // Part One now runs unauthenticated first (straight from CarryWelcomeScreen,
  // no token yet) — dispatch(logout()) alone only forces RootNavigator to swap
  // back to AuthNavigator when a token actually exists (the returning
  // incomplete-setup path, via SetupNavigator). With no token, we're already
  // on AuthNavigator and nothing would change, so the button would silently
  // do nothing — see the explicit navigation.reset() below for that case.
  const token = useAppSelector((s) => s.auth.token);
  const readingScroll = useRef<ScrollView>(null);
  const fit = useFit();
  const reduce = useReduce();

  const [idx, setIdx] = useState(0);
  const [a, setA] = useState<A>(EMPTY);
  const [scenes, setScenes] = useState<{ idx: number; dir: 1 | -1; leaving: boolean }[]>([{ idx: 0, dir: 1, leaving: false }]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [readTouched, setReadTouched] = useState(false);
  const [readDone, setReadDone] = useState(false);
  const [quitModalVisible, setQuitModalVisible] = useState(false);
  const [insightCards, setInsightCards] = useState<OnboardingInsightCard[] | null>(null);
  const id = STEP_IDS[idx];

  const trackingLabel = `Q${idx + 1}: ${STEP_LABELS[id]}`;
  const { stepCompleted, backPressed, stepSkipped } = useOnboardingStepTracking('part_one', id, idx, STEP_IDS.length, trackingLabel, navigation);

  // Usually reached via CarryWelcomeScreen, which already marked the funnel
  // started — this is a no-op then. Only actually fires onboarding_started
  // for the YoureInScreen fallback path (a returning incomplete-setup
  // account), which skips CarryWelcome entirely.
  useEffect(() => { markOnboardingStartedIfNeeded(); }, []);

  const goNeedHelp = useCallback(() => navigation.navigate('Help'), [navigation]);
  const goQuit = useCallback(() => setQuitModalVisible(true), []);
  const confirmQuit = useCallback(() => {
    capture('onboarding_quit', { flow: 'part_one', step_name: id, step_index: idx });
    void dispatch(logout());
    if (!token) navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  }, [dispatch, id, idx, navigation, token]);

  const go = (n: number, d: 1 | -1) => {
    Keyboard.dismiss();
    setScenes((list) => [...list.filter((x) => !x.leaving && x.idx !== n).map((x) => ({ ...x, leaving: true, dir: d })), { idx: n, dir: d, leaving: false }]);
    if (STEP_IDS[n] === 'reading') { setReadTouched(false); setReadDone(false); }
    setIdx(n);
  };

  // End of Part One: stash answers so SignUpScreen can show the "Keep your
  // reading" write-up and so later screens (PostOnboardingWowScreen) can read
  // them, then hand off to account creation — the one hard gate in this funnel.
  const finish = useCallback(() => {
    setOnboardingWizardData({
      preferredName: a.name.trim(),
      reflectiveAnswersSummary: buildReflectiveAnswersSummary(a),
      cope: a.cope, copeTxt: a.copeTxt, trig: a.trig, trigTxt: a.trigTxt, wish: a.wish, show: a.show,
      notice: a.notice, noticeTxt: a.noticeTxt, become: a.become,
    });
    markFromOnboarding();
    markPartOneJustFinished();
    markOnboardingSignupInProgress();
    navigation.navigate('SignUpChoice');
  }, [a, navigation]);

  const next = () => {
    if (busyRef.current || !isQuestionAnswered(id, a as unknown as Parameters<typeof isQuestionAnswered>[1])) return;
    stepCompleted();
    if (idx === STEP_IDS.length - 1) { finish(); return; }
    // Fetch the reading screen's 3 insight cards right as we leave the last
    // question, so they're ready before ReadingStep renders. No AI call
    // behind this endpoint (instant), but still await it rather than racing
    // the scene transition — a failure just leaves insightCards null, and
    // ReadingStory falls back to its fully local copy.
    if (id === 'become') {
      busyRef.current = true; setBusy(true);
      intelligenceApi.getOnboardingInsights(toInsightsAnswers({
        preferredName: a.name, cope: a.cope, copeTxt: a.copeTxt, trig: a.trig, trigTxt: a.trigTxt,
        wish: a.wish, show: a.show, notice: a.notice, noticeTxt: a.noticeTxt, become: a.become,
      }))
        .then(({ data }) => { if (data.success && data.data) setInsightCards(data.data.insights); })
        .catch((err) => console.warn('[OnboardingChat] insights request failed:', err))
        .finally(() => { busyRef.current = false; setBusy(false); go(idx + 1, 1); });
      return;
    }
    go(idx + 1, 1);
  };
  const SKIP_CLEAR: Partial<Record<StepId, Partial<A>>> = {
    cope: { cope: [], copeTxt: '' }, trigger: { trig: [], trigTxt: '' }, wish: { wish: [] }, 'show-up': { show: [] }, notice: { notice: '', noticeTxt: '' }, become: { become: '' },
  };
  const skip = () => { stepSkipped(); setA((x) => ({ ...x, ...(SKIP_CLEAR[id] ?? {}) })); go(idx + 1, 1); };
  const back = () => {
    backPressed();
    // The breathing pause is transient loading, never a back destination: it returns to the last question.
    if (id === 'reading' || id === 'breathing') { go(STEP_IDS.indexOf('become'), -1); return; }
    if (idx > 0) { go(idx - 1, -1); return; }
    navigation.goBack();
  };

  const backRef = useRef(back); backRef.current = back;
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (busyRef.current) return true; backRef.current(); return true; });
    return () => sub.remove();
  }, []);

  const set = <K extends keyof A>(key: K, v: A[K]) => setA((x) => ({ ...x, [key]: v }));
  const c: Ctx = { stepId: id, a, set, setA, next, skip, back, goNeedHelp, goQuit, fit, busy, readTouched, insightCards, onReadDone: () => setReadDone(true), scrollTo: (y) => readingScroll.current?.scrollTo({ y: Math.max(0, y), animated: !reduce }) };

  const render = (sid: StepId, leaving: boolean) => {
    switch (sid) {
      case 'name': return <NameStep c={c} />;
      case 'cope': return <CopeStep c={c} />;
      case 'trigger': return <TriggerStep c={c} />;
      case 'stat-76': return <Stat76 c={c} />;
      case 'wish': return <WishStep c={c} />;
      case 'show-up': return <ShowUpStep c={c} />;
      case 'notice': return <NoticeStep c={c} />;
      case 'become': return <BecomeStep c={c} />;
      case 'breathing': return <BreathingStep c={c} active={!leaving && id === 'breathing'} />;
      case 'reading': return <ReadingStep c={c} />;
    }
  };

  return (
    <View style={st.screen}>
      <QuestionnaireAtmosphere step={STEP_IDS[idx]} />
      <StatusBar style="light" />
      {scenes.map((sc) => (
        <Scene key={sc.idx} leaving={sc.leaving} dir={sc.dir} onGone={() => setScenes((l) => l.filter((x) => x !== sc && !(x.idx === sc.idx && x.leaving)))}>
          <View testID={sc.leaving ? undefined : 'onboarding-step'} style={{ flex: 1 }}>
            <SceneBackground tone={TONE[STEP_IDS[sc.idx]] ?? 'base'} />
            {STEP_IDS[sc.idx] === 'reading' ? <View style={{ paddingTop: insets.top + fit.v(8) }}><TopBar back={c.back} busy={busy} /></View> : null}
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <ScrollView ref={STEP_IDS[sc.idx] === 'reading' && !sc.leaving ? readingScroll : undefined} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
                onTouchStart={STEP_IDS[sc.idx] === 'reading' && !sc.leaving && !readTouched ? () => setReadTouched(true) : undefined}
                onScrollBeginDrag={STEP_IDS[sc.idx] === 'reading' && !sc.leaving && !readTouched ? () => setReadTouched(true) : undefined}
                contentContainerStyle={{ flexGrow: 1, paddingTop: STEP_IDS[sc.idx] === 'reading' ? fit.v(8) : insets.top + fit.v(8), paddingBottom: Math.max(insets.bottom, 12) + fit.v(14) }}>
                {render(STEP_IDS[sc.idx], sc.leaving)}
              </ScrollView>
            </KeyboardAvoidingView>
            {STEP_IDS[sc.idx] === 'reading' && !sc.leaving ? (
              <FadeTo on={readDone} duration={250} pointerEvents={readDone ? 'auto' : 'none'}
                style={[st.sticky, { paddingBottom: Math.max(insets.bottom, 12) + 6, display: readDone ? 'flex' : 'none' }]}>
                <View testID="onboarding-profile-sticky-cta">
                  <Text testID="onboarding-profile-bridge" style={[k.fine, { fontFamily: T.sansSemi, fontSize: 17, lineHeight: 23, opacity: 1, marginBottom: 10 }]}>Let's learn about your week.</Text>
                  <Cta label="Keep going" onPress={c.next} wait={busy || !readDone} />
                </View>
              </FadeTo>
            ) : null}
          </View>
        </Scene>
      ))}
      <ConfirmModal
        visible={quitModalVisible}
        title="Exit onboarding?"
        message="What you've answered so far won't be saved."
        buttons={[
          { label: 'Keep going', variant: 'cancel' },
          { label: 'Exit', variant: 'destructive', onPress: confirmQuit },
        ]}
        onRequestClose={() => setQuitModalVisible(false)}
      />
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1 },
  barSide: { width: 76, justifyContent: 'center' },
  barCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  count: { color: '#fff', opacity: 0.85, fontSize: 13, fontFamily: T.sans, fontVariant: ['tabular-nums'], textAlign: 'right' },
  headerSkip: { minHeight: 44, minWidth: 68, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  headerSkipText: { color: T.ink, fontFamily: T.sansSemi, fontSize: 15 },
  orbNum: { color: '#fff', fontFamily: T.sansSemi, textAlign: 'center', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  readHead: { marginTop: 10, marginHorizontal: 26, color: '#fff', fontFamily: T.serifBold, fontSize: 36, lineHeight: 41 },
  readNote: { color: '#fff', opacity: 0.72, fontFamily: T.sans, fontSize: 14, lineHeight: 21 },
  hello: { textAlign: 'center', fontFamily: T.serifItalic, fontSize: 44, lineHeight: 54, color: T.gold },
  statEb: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'center', marginTop: 40 },
  sticky: { paddingTop: 12, paddingHorizontal: 16, backgroundColor: 'rgba(13,23,30,0.46)', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.28)' },
});

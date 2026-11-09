import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountApi } from '../../api/account';
// TODO(backend): re-enable along with the commented-out calls below, once
// there's an anonymous-start API contract.
// import { useAppSelector } from '../../hooks/useAppSelector';
// import { intelligenceApi } from '../../api/intelligence';
import ContactPicker from '../../components/ContactPicker';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import { setOnboardingWizardData } from '../../store/onboardingWizardData';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import { isQuestionAnswered } from '../../components/onboarding/answerGates';
import {
  Area, Bubble, buzz, Chip, Cta, EASE_SRC, FadeTo, Logo, Opt, Rise, s as k, SceneBackground, SceneTone, Skip, T, Scene, useFit, useLater, useReduce,
} from '../../components/onboarding/kit';
import {
  CountUp, DayCircle, dayTimeFor, DotGrid, Ring, StatOrb, Tank, tankWords, TimeSky, WatchIcon,
} from '../../components/onboarding/visuals';
import { Member, MemberPhotoStory, TestimonialBackdrop } from '../../components/onboarding/MemberPhotoStory';
import { preloadTestimonialPortraits, testimonialsReady, TESTIMONIAL_PHOTOS } from '../../components/onboarding/testimonialPortraits';
import { QuestionnaireAtmosphere } from '../../components/onboarding/QuestionnaireAtmosphere';
import type { ReachOutContact } from '../../types/api';
import type { PostOnboardingChatScreenProps } from '../../types/navigation';

/* Part Two — ported from the Replit "reviel" onboarding's remaining steps
 * (work/tank/sleep/heaviest/hardest + their research interludes and closing
 * ritual). "corner" (the support contact) now lives in Part One, so the old
 * standalone "supportCircle" step is superseded by it. "reachOutContact" has
 * no Replit equivalent — it's this app's device-contact picker for the
 * separate "Reach Out" SOS feature, kept as its own step since dropping it
 * would remove real functionality nothing else replaces. ConnectSourcesScreen
 * used to ask this same question again at the end of the funnel — removed
 * from there as a duplicate; this step is now the only place it's asked and
 * saved (see pickReachOutContact below).
 *
 * TODO(backend): meta_data.user_registration_stat's payload below uses the
 * new field names (work/tank/sleep/heaviest/hardest) — needs confirming
 * against the actual API contract. */

type A = { work: string; energy: number; energyTouched: boolean; sleep: string; heavy: string[]; heavyTxt: string; hardest: string };
const EMPTY: A = { work: '', energy: 50, energyTouched: false, sleep: '', heavy: [], heavyTxt: '', hardest: '' };

const STEP_IDS = ['work', 'tank', 'sleep', 'heaviest', 'stat-46', 'hardest', 'stat-3', 'reachOutContact', 'commit', 'proof-two'] as const;
type StepId = typeof STEP_IDS[number];
const TONE: Partial<Record<StepId, SceneTone>> = { 'stat-46': 'statb', 'stat-3': 'statb', 'proof-two': 'proof' };

/** What each step actually shows, for PostHog's step_label — see the same
 * map in OnboardingChatScreen.tsx for why this exists. */
const STEP_LABELS: Record<StepId, string> = {
  work: 'What do you spend your days doing?',
  tank: 'Right now, how full is your tank?',
  sleep: 'How did you sleep last night?',
  heaviest: "What's sitting heaviest on you right now?",
  'stat-46': 'Research stat: 46% own a health wearable',
  hardest: 'When are your days usually hardest?',
  'stat-3': 'Research stat: 3.3% still open a mental health app after 30 days',
  reachOutContact: 'Who should I help you reach when it gets heavy?',
  commit: "Here's what I'll be watching for",
  'proof-two': 'Testimonial proof',
};

const WORK = ['Night shift nurse', 'Software engineer', 'Family caregiver', 'Retired', 'Shift work', 'Studying'];
const SLEEP: [string, string][] = [['Well', 'Rested'], ['Okay', "Short, but I'll manage"], ['Poorly', 'Broken, restless'], ['Barely', 'Hardly at all']];
const HEAVY = ['Work', 'Caregiving', 'Health', 'A relationship', 'Money', "Something I can't name yet"];
const HARD: [string, string][] = [['Early morning', 'Before 9am'], ['Midday', '9am to 2pm'], ['Evening', 'After 6pm'], ['Overnight', 'When everyone else is asleep'], ['It Varies', 'Different from day to day']];

/* Part-two reflections: each bubble says back the previous answer. */
const q = (t: string) => `“${t}”`;
function tankBubble(a: A) {
  const w = a.work.trim();
  if (!w) return q("You passed on that one, so I won't guess at your days. I'll learn them as we go.");
  if (/shift/i.test(w)) return q(`${w}. So there isn't really an off switch in your week. There's just a quieter day.`);
  return q(`${w}. I'll keep that in mind. I won't guess how many days or hours that adds up to.`);
}
function sleepBubble(a: A) {
  if (!a.energyTouched) return q("You skipped the tank, and that's fine. I'll learn it from your week instead.");
  const e = a.energy;
  if (e > 40 && e <= 60) return q('Halfway. Not empty, but nothing spare either. That’s a level people run at for years without ever calling it anything.');
  if (e <= 20) return q('Running on empty. Thank you for saying it plainly. I’ll go gently.');
  if (e <= 40) return q('Low, and you can feel it. I’ll watch how that moves across your week.');
  if (e <= 80) return q('Enough for today. Good to know what a steadier level looks like for you.');
  return q('Full, for now. Good. I’ll learn what keeps it there.');
}
function heavyBubble(a: A) {
  switch (a.sleep) {
    case 'Well': return q('You slept well. Good to know what a steadier night looks like for you.');
    case 'Okay': return q("Short, but you'll manage. I'll watch how sleep moves with the rest of your week.");
    case 'Poorly': return q('Broken sleep. That’s usually the first thing to go and the last thing people mention. I’ll watch how it moves with the rest of your week.');
    case 'Barely': return q('Barely any sleep. That tends to touch everything else. I’ll watch how it moves with the rest of your week.');
    default: return q("You skipped sleep, and that's fine. I'll pick it up from your week instead.");
  }
}
function hardBubble(a: A) {
  const h = a.heavy[0];
  if (!h && a.heavyTxt.trim()) return q(`“${a.heavyTxt.trim()}”. I'll keep that close.`);
  if (!h) return q("You left that open, and that's fine. Some weight takes a while to name.");
  if (h === 'Work') return q('Work, then. I won’t assume that means the job itself. Sometimes it’s the people, sometimes it’s what the job costs everything else.');
  if (h === "Something I can't name yet") return q("Something you can't name yet. That's allowed. We can find the words later.");
  return q(`${h}${a.heavy.length > 1 ? ', and more besides' : ''}. I won’t assume I know what that means for you yet.`);
}

const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/* ── scene shell ───────────────────────────────────────────────────────── */
type Ctx = {
  stepId: StepId; a: A; set: <K extends keyof A>(key: K, v: A[K]) => void; setA: React.Dispatch<React.SetStateAction<A>>;
  next: () => void; skip: () => void; back: () => void; goNeedHelp: () => void; fit: ReturnType<typeof useFit>; busy: boolean;
};

function TopBar({ count, back }: { count?: string; back?: () => void }) {
  return (
    <Rise d={0} style={k.bar}>
      <View style={st.barSide}>
        <Pressable testID="onboarding-back-button" accessibilityRole="button" accessibilityLabel="Go back" onPress={back} hitSlop={12} style={k.backBtn} disabled={!back}>
          {back ? <Text style={k.backText}>{'←'}</Text> : null}
        </Pressable>
      </View>
      <View style={st.barCenter}><Logo /></View>
      <View style={[st.barSide, { alignItems: 'flex-end' }]}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.4} accessibilityLabel={count ? `Question ${count}` : undefined} style={st.count}>{count ?? ''}</Text>
      </View>
    </Rise>
  );
}
function Foot({ c, label = 'Continue', skip = true, d = 0.6, wait }: { c: Ctx; label?: string; skip?: boolean; d?: number; wait?: boolean }) {
  const answered = ['work', 'tank', 'sleep', 'heaviest', 'hardest'].includes(c.stepId)
    ? isQuestionAnswered(c.stepId, { ...c.a, name: '', cope: [], copeTxt: '', trig: [], trigTxt: '', wish: [], show: [], notice: '', noticeTxt: '', become: '', corner: [], contactName: '', contactPhone: '' })
    : true;
  return (
    <Rise d={d} style={[k.foot, { paddingTop: c.fit.v(16) }]}>
      <Cta label={label} onPress={c.next} wait={wait || c.busy || !answered} />
      {skip ? <Skip onPress={c.skip} /> : null}
      <NeedHelpButton onPress={c.goNeedHelp} />
    </Rise>
  );
}

/* ── work: tapping an example types it ──────────────────────────────────── */
function WorkStep({ c }: { c: Ctx }) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const picked = WORK.includes(c.a.work) ? c.a.work : '';
  const pick = (v: string) => { c.set('work', picked === v ? '' : v); ref.current?.blur(); Keyboard.dismiss(); };
  return (
    <>
      <TopBar count="1 of 6" back={c.back} />
      <Bubble text={q('I learn how your work looks, so my check-ins land at the right times and stay quiet at the wrong ones. It’s the only thing I use this for.')} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { marginTop: c.fit.v(22) }]}>What do you spend your days doing?</Text></Rise>
      <Rise d={0.4}><Text style={k.label}>In your own words</Text></Rise>
      <Rise d={0.4}><TextInput ref={ref} testID="onboarding-work-input" accessibilityLabel="Describe what you spend your days doing" value={c.a.work}
        onChangeText={(t) => c.set('work', t)} placeholder="Night shift nurse" placeholderTextColor="rgba(255,255,255,0.4)" selectionColor={T.gold} style={k.input} returnKeyType="done" /></Rise>
      <Rise d={0.5}><Text style={[k.label, { marginTop: c.fit.v(18) }]}>For example</Text></Rise>
      <Rise d={0.5} style={[k.chips, { marginTop: 0 }]}>
        {WORK.map((o, i) => <Chip key={o} label={o} index={i} multiple={false} on={picked === o} onPress={() => pick(o)} />)}
      </Rise>
      <Foot c={c} />
    </>
  );
}

/* ── tank ──────────────────────────────────────────────────────────────── */
function TankStep({ c }: { c: Ctx }) {
  const h = Math.round(234 * (0.68 + 0.32 * c.fit.k));
  return (
    <>
      <TopBar count="2 of 6" back={c.back} />
      <Bubble text={tankBubble(c.a)} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { marginTop: c.fit.v(22) }]}>Right now, how full is your tank?</Text></Rise>
      <Rise d={0.45} style={{ alignItems: 'center', marginTop: c.fit.v(18) }}>
        <Tank height={h} value={c.a.energy} onChange={(v) => c.setA((x) => ({ ...x, energy: v, energyTouched: true }))} />
        <Text accessibilityLiveRegion="polite" style={{ marginTop: 12, color: '#fff', fontFamily: T.sansMed, fontSize: 16 }}>{tankWords(c.a.energy)}</Text>
      </Rise>
      <Rise d={0.6}><Text style={[k.hint, { textAlign: 'center', fontSize: 14, marginTop: 14 }]}>Slide to wherever feels honest right now. No right answer.</Text></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── sleep ─────────────────────────────────────────────────────────────── */
function SleepStep({ c }: { c: Ctx }) {
  return (
    <>
      <TopBar count="3 of 6" back={c.back} />
      <Bubble text={sleepBubble(c.a)} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { marginTop: c.fit.v(22) }]}>How did you sleep last night?</Text></Rise>
      <Rise d={0.4} style={[k.opts, { marginTop: c.fit.v(16), gap: c.fit.v(10) }]}>
        {SLEEP.map(([t, sub]) => <Opt key={t} label={t} sub={sub} on={c.a.sleep === t} compact={c.fit.k < 0.9} onPress={() => c.set('sleep', c.a.sleep === t ? '' : t)} />)}
      </Rise>
      <Foot c={c} />
    </>
  );
}

/* ── heaviest ──────────────────────────────────────────────────────────── */
function HeavyStep({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const sink = useRef(new Animated.Value(c.a.heavy.length * 2)).current;
  useEffect(() => {
    if (reduce) { sink.setValue(c.a.heavy.length * 2); return; }
    Animated.timing(sink, { toValue: c.a.heavy.length * 2, duration: 500, easing: EASE_SRC, useNativeDriver: true }).start();
  }, [c.a.heavy.length, reduce, sink]);
  return (
    <>
      <TopBar count="4 of 6" back={c.back} />
      <Bubble text={heavyBubble(c.a)} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { marginTop: c.fit.v(22) }]}>What's sitting heaviest on you right now?</Text></Rise>
      <Rise d={0.35}><Text style={k.hint}>Choose anything that fits.</Text></Rise>
      <Rise d={0.4}>
        <Animated.View style={[k.opts, { marginTop: c.fit.v(16), gap: c.fit.v(10), transform: [{ translateY: sink }] }]}>
          {HEAVY.map((o) => {
            const on = c.a.heavy.includes(o);
            return <Opt key={o} label={o} square on={on} compact={c.fit.k < 0.92}
              style={on ? { transform: [{ translateY: 3 }] } : undefined}
              onPress={() => { const nv = toggle(c.a.heavy, o); c.set('heavy', nv); buzz(nv.length > 2 ? 'medium' : 'light'); }} />;
          })}
        </Animated.View>
      </Rise>
      <Rise d={0.5}><Text style={[k.label, { marginTop: c.fit.v(14) }]}>What weighs most</Text></Rise>
      <Rise d={0.5}><Area label="What weighs most" value={c.a.heavyTxt} onChangeText={(t) => c.set('heavyTxt', t)} placeholder="Say it in your own words, if you want to" /></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── stat 46 ───────────────────────────────────────────────────────────── */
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
      <TopBar back={c.back} />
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
      <Foot c={c} skip={false} d={2.5} />
    </>
  );
}

/* ── hardest ───────────────────────────────────────────────────────────── */
function HardStep({ c }: { c: Ctx }) {
  return (
    <>
      <TopBar count="5 of 6" back={c.back} />
      <Bubble text={hardBubble(c.a)} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { marginTop: c.fit.v(22) }]}>When are your days usually hardest?</Text></Rise>
      <Rise d={0.4} style={[k.opts, { marginTop: c.fit.v(16), gap: c.fit.v(10) }]}>
        {HARD.map(([t, sub]) => <Opt key={t} label={t} sub={sub} on={c.a.hardest === t} compact={c.fit.k < 0.9} onPress={() => c.set('hardest', c.a.hardest === t ? '' : t)} />)}
      </Rise>
      <Rise d={0.55}><TimeSky value={dayTimeFor(c.a.hardest)} height={Math.round(112 * (0.7 + 0.3 * c.fit.k))} /></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── stat 3.3 ──────────────────────────────────────────────────────────── */
function Stat3({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const { later } = useLater();
  const order = React.useMemo(() => { const keep = new Set([7, 48, 83]); return Array.from({ length: 100 }, (_, i) => i).filter((i) => !keep.has(i)).sort(() => Math.random() - 0.5); }, []);
  const [day, setDay] = useState(reduce ? 30 : 0);
  const [z, setZ] = useState(reduce);
  useEffect(() => {
    if (reduce) return;
    for (let d = 1; d <= 30; d++) later(() => setDay(d), 600 + d * 70);
    later(() => setZ(true), 3000);
  }, [later, reduce]);
  const upto = day ? Math.round(97 * (1 - Math.pow(1 - day / 30, 2.2))) : 0;
  const gone = React.useMemo(() => new Set(order.slice(0, upto)), [order, upto]);
  const dots = React.useMemo(() => Array.from({ length: 100 }, (_, i) => (gone.has(i) ? 'gone' : 'lit') as 'gone' | 'lit'), [gone]);
  const sz = Math.max(0.8, c.fit.k);
  return (
    <>
      <TopBar back={c.back} />
      <Rise d={0.25} style={{ marginTop: c.fit.v(14) }}><StatOrb size={Math.round(140 * Math.max(0.72, c.fit.k))} label="3.3 percent"><Text style={[st.orbNum, { fontSize: 38 * sz }]}>{day === 30 ? '3.3%' : `${100 - upto}%`}</Text></StatOrb></Rise>
      <Rise d={0.35}><Text style={[k.statT, { fontSize: 18 }]}>of people are still opening a mental health app 30 days after they installed it.</Text></Rise>
      <Rise d={0.45}><DotGrid state={dots} /></Rise>
      <Rise d={0.45}><Text style={{ textAlign: 'center', color: '#fff', fontSize: 12, letterSpacing: 1.5, opacity: 0.7, marginTop: 8, fontFamily: T.sans, fontVariant: ['tabular-nums'] }}>DAY {Math.max(1, day)}</Text></Rise>
      <Rise d={0.5}><View style={[k.divider, { marginTop: c.fit.v(18) }]} /></Rise>
      <FadeTo on={z} duration={900} pointerEvents="none">
        <View style={{ marginTop: c.fit.v(12) }}><StatOrb size={Math.round(100 * Math.max(0.72, c.fit.k))} color="#d8e6ec" label="0 percent"><Text style={[st.orbNum, { fontSize: 34 * sz }]}>0%</Text></StatOrb></View>
        <Text style={[k.statT, { fontSize: 18, marginTop: 8 }]}>is the median for breathing-exercise apps.</Text>
      </FadeTo>
      <Rise d={3.4} style={[k.card, { marginTop: c.fit.v(22) }]}><Text style={[k.cardText, { fontSize: 15 }]}>Not because people stopped caring. Because something you have to remember to open can't notice anything on its own.</Text></Rise>
      <Rise d={3.5}><Text style={k.cite}>Baumel, Muench, Edan & Kane, <Text style={{ fontStyle: 'italic' }}>Journal of Medical Internet Research</Text>, 2019. Median 30-day retention across mental health apps.</Text></Rise>
      <Foot c={c} skip={false} d={3.6} />
    </>
  );
}

/* ── reachOutContact (test-v2-specific: device contact picker for Reach Out) ── */
function ReachOutStep({ c, contact, onPick, onClear }: { c: Ctx; contact: ReachOutContact | null; onPick: () => void; onClear: () => void }) {
  return (
    <>
      <TopBar count="6 of 6" back={c.back} />
      <Bubble text={q("Here's something I want you to know from the start: I'm not trying to keep you here. When I'm not enough — and sometimes I won't be — I'll help you reach a real person who loves you.")} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { marginTop: c.fit.v(22) }]}>Who should I help you reach when it gets heavy?</Text></Rise>
      <Rise d={0.4} style={{ marginTop: c.fit.v(16), marginHorizontal: 22 }}>
        <Pressable accessibilityRole="button" onPress={onPick} style={({ pressed }) => [st.contactBtn, pressed && { opacity: 0.85 }]}>
          <Text style={[st.contactBtnText, contact && { color: '#fff', fontFamily: T.sansSemi }]}>{contact ? contact.name : 'Pick from contacts'}</Text>
          {!!contact?.phone && <Text style={st.contactBtnPhone}>{contact.phone}</Text>}
        </Pressable>
        {contact ? (
          <Pressable onPress={onClear} hitSlop={8}><Text style={st.contactClear}>Remove</Text></Pressable>
        ) : null}
      </Rise>
      <Rise d={0.5}><Text style={[k.hint, { marginTop: 14 }]}>Only you can see this. You can change it any time from Reach Out.</Text></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── commit ────────────────────────────────────────────────────────────── */
const WATCH: ['clock' | 'pulse' | 'reach', string, string][] = [
  ['clock', 'Your hardest hours', 'And the ones where you come back.'],
  ['pulse', 'Weeks that build', 'Before you notice them building.'],
  ['reach', 'When you go quiet', 'So I can reach out first.'],
];
function WatchRow({ kind, lead, text, on }: { kind: 'clock' | 'pulse' | 'reach'; lead: string; text: string; on: boolean }) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (reduce) { v.setValue(on ? 1 : 0); return; } Animated.timing(v, { toValue: on ? 1 : 0, duration: 800, easing: EASE_SRC, useNativeDriver: true }).start(); }, [on, reduce, v]);
  return (
    <Animated.View accessible accessibilityLabel={`${lead}. ${text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.07)', borderLeftWidth: 2, borderLeftColor: T.gold, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      <WatchIcon kind={kind} on={on} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#fff', fontFamily: T.sansSemi, fontSize: 18, lineHeight: 23 }}>{lead}</Text>
        <Text style={{ marginTop: 2, color: '#fff', opacity: 0.72, fontFamily: T.sans, fontSize: 14.5, lineHeight: 20 }}>{text}</Text>
      </View>
    </Animated.View>
  );
}
function CommitStep({ c }: { c: Ctx }) {
  const reduce = useReduce();
  const { later } = useLater();
  const [n, setN] = useState(reduce ? 3 : 0);
  const [lastOn, setLastOn] = useState(reduce);
  useEffect(() => {
    if (reduce) return;
    [0, 1, 2].forEach((i) => later(() => { setN(i + 1); buzz('select'); }, 900 + i * 700));
    later(() => setLastOn(true), 3200);
  }, [later, reduce]);
  return (
    <>
      <TopBar back={c.back} />
      <Bubble text={q('I have what I need to begin.')} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { fontSize: 28, lineHeight: 35, marginTop: c.fit.v(22) }]}>Here's what I'll be watching for.</Text></Rise>
      <View style={{ marginTop: c.fit.v(22), marginHorizontal: 22, gap: c.fit.v(10) }}>
        {WATCH.map(([kind, lead, t], i) => <WatchRow key={kind} kind={kind} lead={lead} text={t} on={n > i} />)}
      </View>
      <Rise d={0.4} style={[k.card, { marginTop: c.fit.v(24), marginHorizontal: 22 }]}>
        <Text style={[k.cardText, { textAlign: 'left', fontSize: 15 }]}>I won't have all of it at once. Patterns take a few weeks to show themselves.</Text>
        <FadeTo on={lastOn} duration={1000} pointerEvents="none"><Text style={[k.cardText, { textAlign: 'left', fontSize: 15, marginTop: 12 }]}>But I'll start today.</Text></FadeTo>
      </Rise>
      <Foot c={c} skip={false} d={1} />
    </>
  );
}

/* ── proof-two ─────────────────────────────────────────────────────────── */
const DANIEL: Member = { key: 'daniel', name: 'Daniel', age: 41, role: 'Shift supervisor', photo: TESTIMONIAL_PHOTOS.daniel,
  quote: "It asked how the handover had gone. I never told it about the handover. It had worked out that Tuesdays were where my week broke." };
const PRIYA: Member = { key: 'priya', name: 'Priya', age: 29, photo: TESTIMONIAL_PHOTOS.priya,
  quote: "I'd stopped being the person anyone checks on. Reviel noticed before I did." };
function ProofTwo({ c }: { c: Ctx }) {
  const fs = c.fit.k < 0.85 ? 32 : 38;
  return (
    <>
      <TopBar back={c.back} />
      <View style={{ marginTop: c.fit.v(10), marginBottom: c.fit.v(16), paddingHorizontal: 24 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[st.proofH, { fontSize: fs, lineHeight: fs * 1.06 }]}>
          Noticed before{'\n'}<Text style={st.proofHi}>you said it out loud</Text>
        </Text>
      </View>
      <MemberPhotoStory members={[DANIEL, PRIYA]} width={c.fit.width} />
    </>
  );
}

/* ── screen ────────────────────────────────────────────────────────────── */

export default function PostOnboardingChatScreen({ navigation }: PostOnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();
  const fit = useFit();

  // TODO(backend): re-enable (and the accountApi.setup/runCadenceAnalysis
  // calls below) once there's an anonymous-start API contract.
  // const authState = useAppSelector(s => s.auth);
  // const userId = authState.pendingAuth?.user?.user_id ?? authState.user?.user_id ?? '';

  const [idx, setIdx] = useState(0);
  const [a, setA] = useState<A>(EMPTY);
  const [scenes, setScenes] = useState<{ idx: number; dir: 1 | -1; leaving: boolean }[]>([{ idx: 0, dir: 1, leaving: false }]);
  const [busy, setBusy] = useState(false);
  const [portraitsReady, setPortraitsReady] = useState(testimonialsReady);
  const [portraitError, setPortraitError] = useState(false);
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [reachOutContact, setReachOutContact] = useState<ReachOutContact | null>(null);
  useEffect(() => {
    let active = true;
    void preloadTestimonialPortraits().then(() => { if (active) setPortraitsReady(true); }).catch(() => { if (active) setPortraitError(true); });
    return () => { active = false; };
  }, []);
  const busyRef = useRef(false);
  const id = STEP_IDS[idx];

  const trackingLabel = `Q${idx + 1}: ${STEP_LABELS[id]}`;
  const { stepCompleted, backPressed, stepSkipped } = useOnboardingStepTracking('part_two', id, idx, STEP_IDS.length, trackingLabel, navigation);

  const goNeedHelp = useCallback(() => navigation.navigate('Help'), [navigation]);

  // By this point SignUp + VerifyEmail have already run (see AuthNavigator),
  // so verifyCode's setAuthHeader(...) has already attached a real bearer
  // token to the shared API client — this can call the API directly, the
  // same way ConnectSourcesScreen's old (now-removed) contact picker did,
  // rather than through authSlice's saveReachOutContact thunk (that thunk
  // merges against state.auth.user, which is still null pre-confirmAuth).
  const pickReachOutContact = useCallback((contact: ReachOutContact | null) => {
    setReachOutContact(contact);
    setShowContactPicker(false);
    accountApi.setup({ meta_data: { reach_out_contact: contact } }).catch(() => {});
  }, []);

  const go = (n: number, d: 1 | -1) => {
    if (STEP_IDS[n] === 'proof-two' && !testimonialsReady()) {
      busyRef.current = true; setBusy(true);
      void preloadTestimonialPortraits().then(() => { setPortraitsReady(true); go(n, d); })
        .catch(() => {}).finally(() => { busyRef.current = false; setBusy(false); });
      return;
    }
    Keyboard.dismiss();
    setScenes((list) => [...list.filter((x) => !x.leaving && x.idx !== n).map((x) => ({ ...x, leaving: true, dir: d })), { idx: n, dir: d, leaving: false }]);
    setIdx(n);
  };

  const finish = useCallback(() => {
    const hardestLabel = a.hardest;

    // TODO(backend): re-enable once meta_data.user_registration_stat's
    // contract is confirmed against these new field names (work/tank/sleep/
    // heaviest/hardest superseded profession/state/energy/sleep/hardestHours/
    // supportCircle). userId is available the same way pickReachOutContact's
    // call above is (SignUp + VerifyEmail already ran by this screen).
    // if (userId) {
    //   accountApi.setup({
    //     meta_data: {
    //       user_registration_stat: {
    //         user_profession: a.work.trim(),
    //         user_current_state: '',
    //         user_energy_level: a.energy,
    //         user_sleep_state: a.sleep,
    //         user_heaviest: a.heavy,
    //         user_heaviest_note: a.heavyTxt.trim(),
    //         user_hardest_hours: hardestLabel,
    //       },
    //     },
    //   }).catch(() => {});
    // }

    // Stashed regardless of the request above — PostOnboardingWowScreen needs
    // the answers, not the submission outcome, to build its /v2/reviel/wow call.
    setOnboardingWizardData({
      profession: a.work.trim(),
      currentState: '',
      energyLevel: a.energy,
      sleepState: a.sleep,
      heaviestOn: a.heavy,
      heaviestNote: a.heavyTxt.trim(),
      hardestHours: hardestLabel,
      reachOutContact,
    });

    navigation.navigate('ReferralCode');
  }, [a, reachOutContact, navigation]);

  const next = () => {
    if (busyRef.current) return;
    // TODO(backend): re-enable once there's an anonymous-start API contract.
    // if (id === 'work') {
    //   const trimmed = a.work.trim();
    //   if (trimmed && userId) intelligenceApi.runCadenceAnalysis(userId, trimmed).catch(() => {});
    // }
    stepCompleted();
    if (idx === STEP_IDS.length - 1) { finish(); return; }
    go(idx + 1, 1);
  };
  const SKIP_CLEAR: Partial<Record<StepId, Partial<A>>> = {
    work: { work: '' }, tank: { energy: 50, energyTouched: false }, sleep: { sleep: '' }, heaviest: { heavy: [], heavyTxt: '' }, hardest: { hardest: '' },
  };
  const skip = () => { stepSkipped(); setA((x) => ({ ...x, ...(SKIP_CLEAR[id] ?? {}) })); go(idx + 1, 1); };
  const back = () => {
    backPressed();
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
  const c: Ctx = { stepId: id, a, set, setA, next, skip, back, goNeedHelp, fit, busy };

  const render = (sid: StepId) => {
    switch (sid) {
      case 'work': return <WorkStep c={c} />;
      case 'tank': return <TankStep c={c} />;
      case 'sleep': return <SleepStep c={c} />;
      case 'heaviest': return <HeavyStep c={c} />;
      case 'stat-46': return <Stat46 c={c} />;
      case 'hardest': return <HardStep c={c} />;
      case 'stat-3': return <Stat3 c={c} />;
      case 'reachOutContact': return <ReachOutStep c={c} contact={reachOutContact} onPick={() => setShowContactPicker(true)} onClear={() => pickReachOutContact(null)} />;
      case 'commit': return <CommitStep c={c} />;
      case 'proof-two': return <ProofTwo c={c} />;
    }
  };

  if (showContactPicker) {
    return (
      <View style={st.screen}>
        <View style={{ flex: 1, paddingTop: insets.top + 10 }}>
          <ContactPicker
            title="Your person"
            onCancel={() => setShowContactPicker(false)}
            onSelect={pickReachOutContact}
          />
        </View>
      </View>
    );
  }

  if (id === 'proof-two' && !portraitsReady) {
    return (
      <View style={[st.screen, { alignItems: 'center', justifyContent: 'center', gap: 18 }]}>
        <Text style={k.cardText}>{portraitError ? 'The portraits could not load.' : 'Preparing your stories…'}</Text>
      </View>
    );
  }

  return (
    <View style={st.screen}>
      <QuestionnaireAtmosphere step={STEP_IDS[idx]} />
      <StatusBar style="light" />
      {scenes.map((sc) => (
        <Scene key={sc.idx} leaving={sc.leaving} dir={sc.dir} onGone={() => setScenes((l) => l.filter((x) => x !== sc && !(x.idx === sc.idx && x.leaving)))}>
          <View testID={sc.leaving ? undefined : 'onboarding-step'} style={{ flex: 1 }}>
            <SceneBackground tone={TONE[STEP_IDS[sc.idx]] ?? 'base'} />
            {STEP_IDS[sc.idx] === 'proof-two' ? <TestimonialBackdrop /> : null}
            {STEP_IDS[sc.idx] === 'proof-two' ? (
              <>
                <View style={{ flex: 1, minHeight: 0, paddingTop: insets.top + fit.v(8) }}>{render(STEP_IDS[sc.idx])}</View>
                <View style={[st.sticky, { overflow: 'hidden', paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
                  <BlurView pointerEvents="none" intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
                  <Cta label="Continue" onPress={c.next} wait={c.busy} />
                </View>
              </>
            ) : (
              <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + fit.v(8), paddingBottom: Math.max(insets.bottom, 12) + fit.v(14) }}>
                  {render(STEP_IDS[sc.idx])}
                </ScrollView>
              </KeyboardAvoidingView>
            )}
          </View>
        </Scene>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1 },
  barSide: { width: 76, justifyContent: 'center' },
  barCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  count: { color: '#fff', opacity: 0.85, fontSize: 13, fontFamily: T.sans, fontVariant: ['tabular-nums'], textAlign: 'right' },
  orbNum: { color: '#fff', fontFamily: T.sansSemi, textAlign: 'center', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  proofH: { color: '#fff', fontFamily: T.serifBold, textAlign: 'center' },
  proofHi: { fontFamily: T.serifItalicSemi, color: T.gold },
  sticky: { paddingTop: 12, paddingHorizontal: 16, backgroundColor: 'rgba(13,23,30,0.46)', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.28)' },
  contactBtn: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.26)', backgroundColor: 'rgba(255,255,255,0.12)' },
  contactBtnText: { color: 'rgba(255,255,255,0.7)', fontFamily: T.sans, fontSize: 15 },
  contactBtnPhone: { marginTop: 2, color: 'rgba(255,255,255,0.6)', fontFamily: T.sans, fontSize: 12 },
  contactClear: { marginTop: 10, color: '#e06c5c', fontFamily: T.sans, fontSize: 13 },
});

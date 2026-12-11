import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountApi } from '../../api/account';
import { intelligenceApi } from '../../api/intelligence';
// TODO(backend): re-enable along with the commented-out calls below, once
// there's an anonymous-start API contract.
import { useAppSelector } from '../../hooks/useAppSelector';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { markPart2Complete } from '../../store/slices/authSlice';
import { seedWelcomeMessage } from '../../store/slices/intelligenceSlice';
import ContactPicker from '../../components/ContactPicker';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import { getOnboardingWizardData, setOnboardingWizardData } from '../../store/onboardingWizardData';
import { toInsightsAnswers } from '../../components/onboarding/insightsAnswers';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import { isQuestionAnswered } from '../../components/onboarding/answerGates';
import {
  Bubble, buzz, Chip, Cta, EASE_SRC, FadeTo, Logo, Opt, Rise, s as k, SceneBackground, SceneTone, Skip, T, Scene, useFit, useLater, useReduce,
} from '../../components/onboarding/kit';
import {
  dayTimeFor, Tank, tankWords, TimeSky, WatchIcon,
} from '../../components/onboarding/visuals';
import { Member, MemberPhotoStory, TestimonialBackdrop } from '../../components/onboarding/MemberPhotoStory';
import {
  additionalTestimonialsReady, preloadAdditionalTestimonialPortraits, preloadTestimonialPortraits, testimonialsReady, TESTIMONIAL_PHOTOS,
} from '../../components/onboarding/testimonialPortraits';
import { QuestionnaireAtmosphere } from '../../components/onboarding/QuestionnaireAtmosphere';
import type { ReachOutContact } from '../../types/api';
import type { PostOnboardingChatScreenProps } from '../../types/navigation';

/* Part Two — ported from the Replit "reviel" onboarding's remaining steps
 * (work/tank/hardest + their research interludes and closing ritual).
 * "corner" (the support contact) now lives in Part One, so the old
 * standalone "supportCircle" step is superseded by it. "sleep"/"heaviest"
 * were dropped as asked questions, and "stat-46"/"stat-3" moved to Part
 * One's optional "See more metrics" modal (off Stat76) — see
 * OnboardingChatScreen.tsx. "reachOutContact" has no Replit equivalent —
 * it's this app's device-contact picker for the separate "Reach Out" SOS
 * feature, kept as its own step since dropping it would remove real
 * functionality nothing else replaces. ConnectSourcesScreen used to ask this
 * same question again at the end of the funnel — removed from there as a
 * duplicate; this step is now the only place it's asked and saved (see
 * pickReachOutContact below).
 *
 * meta_data.user_registration_stat's payload below uses the new field names
 * (work/tank/hardest) via the original best-guess key names — see finish()
 * below if the backend's real contract turns out to differ. */

type A = { work: string; energy: number; energyTouched: boolean; hardest: string };
const EMPTY: A = { work: '', energy: 50, energyTouched: false, hardest: '' };

const STEP_IDS = ['work', 'tank', 'hardest', 'reachOutContact', 'commit', 'proof-two'] as const;
type StepId = typeof STEP_IDS[number];
const TONE: Partial<Record<StepId, SceneTone>> = { 'proof-two': 'proof' };

/** What each step actually shows, for PostHog's step_label — see the same
 * map in OnboardingChatScreen.tsx for why this exists. */
const STEP_LABELS: Record<StepId, string> = {
  work: 'What do you spend your days doing?',
  tank: 'Right now, how full is your tank?',
  hardest: 'When are your days usually hardest?',
  reachOutContact: 'Who should I help you reach when it gets heavy?',
  commit: "Here's what I'll be watching for",
  'proof-two': 'Testimonial proof',
};

const WORK = ['Night shift nurse', 'Software engineer', 'Family caregiver', 'Retired', 'Shift work', 'Studying'];
const HARD: [string, string][] = [['Early morning', 'Before 9am'], ['Midday', '9am to 2pm'], ['Evening', 'After 6pm'], ['Overnight', 'When everyone else is asleep'], ['It Varies', 'Different from day to day']];

/* Part-two reflections: each bubble says back the previous answer. */
const q = (t: string) => `“${t}”`;
function tankBubble(a: A) {
  const w = a.work.trim();
  if (!w) return q("You passed on that one, so I won't guess at your days. I'll learn them as we go.");
  if (/shift/i.test(w)) return q(`${w}. So there isn't really an off switch in your week. There's just a quieter day.`);
  return q(`${w}. I'll keep that in mind. I won't guess how many days or hours that adds up to.`);
}
function energyBubble(a: A) {
  if (!a.energyTouched) return q("You passed on the tank, and that's fine. I'll learn it from your week instead.");
  return q(`${tankWords(a.energy)}. I'll keep that in mind as we learn which hours feel hardest.`);
}

/* ── scene shell ───────────────────────────────────────────────────────── */
type Ctx = {
  stepId: StepId; a: A; set: <K extends keyof A>(key: K, v: A[K]) => void; setA: React.Dispatch<React.SetStateAction<A>>;
  next: () => void; skip: () => void; back: () => void; goNeedHelp: () => void; fit: ReturnType<typeof useFit>; busy: boolean;
};

function TopBar({ count, back, onSkip, busy }: { count?: string; back?: () => void; onSkip?: () => void; busy?: boolean }) {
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
          <Pressable testID="onboarding-header-skip" accessibilityRole="button" accessibilityLabel="Skip this screen"
            disabled={busy} accessibilityState={{ disabled: !!busy }} onPress={onSkip}
            style={({ pressed }) => [st.headerSkip, { opacity: busy ? 0.4 : pressed ? 0.65 : 1 }]}>
            <Text style={st.headerSkipText}>Skip</Text>
          </Pressable>
        ) : (
          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} accessibilityLabel={count ? `Question ${count}` : undefined} style={st.count}>{count ?? ''}</Text>
        )}
      </View>
    </Rise>
  );
}
function Foot({ c, label = 'Continue', skip = true, d = 0.6, wait }: { c: Ctx; label?: string; skip?: boolean; d?: number; wait?: boolean }) {
  const answered = ['work', 'tank', 'hardest'].includes(c.stepId)
    ? isQuestionAnswered(c.stepId, { ...c.a, name: '', cope: [], copeTxt: '', trig: [], trigTxt: '', wish: [], show: [], notice: '', noticeTxt: '', become: '' })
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
      <TopBar count="1 of 4" back={c.back} />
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
      <TopBar count="2 of 4" back={c.back} />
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

/* ── hardest ───────────────────────────────────────────────────────────── */
function HardStep({ c }: { c: Ctx }) {
  return (
    <>
      <TopBar count="3 of 4" back={c.back} />
      <Bubble text={energyBubble(c.a)} />
      <Rise d={0.3}><Text accessibilityRole="header" style={[k.q, { marginTop: c.fit.v(22) }]}>When are your days usually hardest?</Text></Rise>
      <Rise d={0.4} style={[k.opts, { marginTop: c.fit.v(16), gap: c.fit.v(10) }]}>
        {HARD.map(([t, sub]) => <Opt key={t} label={t} sub={sub} on={c.a.hardest === t} compact={c.fit.k < 0.9} onPress={() => c.set('hardest', c.a.hardest === t ? '' : t)} />)}
      </Rise>
      <Rise d={0.55}><TimeSky value={dayTimeFor(c.a.hardest)} height={Math.round(112 * (0.7 + 0.3 * c.fit.k))} /></Rise>
      <Foot c={c} />
    </>
  );
}

/* ── reachOutContact (test-v2-specific: device contact picker for Reach Out) ── */
function ReachOutStep({ c, contact, onPick, onClear }: { c: Ctx; contact: ReachOutContact | null; onPick: () => void; onClear: () => void }) {
  return (
    <>
      <TopBar count="4 of 4" back={c.back} />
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

/* ── proof-two: Maya/Daniel primary, Emily/Priya an optional second page ── */
const MAYA: Member = { key: 'maya', name: 'Maya', age: 34, role: 'Hospital administrator', photo: TESTIMONIAL_PHOTOS.maya,
  quote: "I thought I was tired because of work. Reviel showed me it was the two nights a week I wasn't sleeping after my late shifts. I had never put those together." };
const DANIEL: Member = { key: 'daniel', name: 'Daniel', age: 41, role: 'Shift supervisor', photo: TESTIMONIAL_PHOTOS.daniel,
  quote: 'I used to find out I was burnt out on the Friday. Now I see it coming on the Tuesday.' };
const STUDENT: Member = { key: 'student', name: 'Emily', age: 20, role: 'University sophomore', photo: TESTIMONIAL_PHOTOS.student,
  quote: 'I always said I was fine. Reviel showed me my sleep fell apart every exam week, and that I was scrolling until 2am the nights before. Seeing it laid out was weirdly a relief.' };
const PRIYA: Member = { key: 'priya', name: 'Priya', age: 29, photo: TESTIMONIAL_PHOTOS.priya,
  quote: "I'm not a journaling person. I just talk to it for a minute at night, and somehow it remembers everything and connects it." };

function ProofScene({ c, lines, members, topBar }: { c: Ctx; lines: [string, string]; members: [Member, Member]; topBar?: React.ReactNode }) {
  const fs = c.fit.k < 0.85 ? 32 : 38;
  return (
    <>
      {topBar ?? <TopBar back={c.back} />}
      <View style={{ marginTop: c.fit.v(10), marginBottom: c.fit.v(16), paddingHorizontal: 24 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[st.proofH, { fontSize: fs, lineHeight: fs * 1.06 }]}>
          {lines[0]}{'\n'}<Text style={st.proofHi}>{lines[1]}</Text>
        </Text>
      </View>
      <MemberPhotoStory members={members} width={c.fit.width} />
    </>
  );
}
function ProofTwo({ c }: { c: Ctx }) {
  return <ProofScene c={c} lines={['You don’t have to', 'carry it alone']} members={[MAYA, DANIEL]} />;
}

/** Lazily-loaded second page, reached via "See another testimonial" — closing
 * it (or it failing to load) never blocks the primary Maya/Daniel page. */
function SecondTestimonialPage({ c, active, onClose }: { c: Ctx; active: boolean; onClose: () => void }) {
  const [ready, setReady] = useState(additionalTestimonialsReady);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!active || additionalTestimonialsReady()) {
      if (active) setReady(true);
      return;
    }
    let stillActive = true;
    setLoading(true);
    setFailed(false);
    void preloadAdditionalTestimonialPortraits()
      .then(() => { if (stillActive) setReady(true); })
      .catch(() => { if (stillActive) setFailed(true); })
      .finally(() => { if (stillActive) setLoading(false); });
    return () => { stillActive = false; };
  }, [active, retry]);
  return (
    <View testID="onboarding-second-testimonial-content" style={{ flex: 1, minHeight: 0 }}>
      {active ? (ready ? (
        <ProofScene
          c={{ ...c, back: onClose }}
          lines={['Noticed before', 'you said it out loud']}
          members={[STUDENT, PRIYA]}
          topBar={<TopBar back={onClose} />}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          {loading ? <ActivityIndicator accessibilityLabel="Preparing the other testimonial" color={T.gold} /> : null}
          <Text style={k.cardText}>{failed ? 'The portraits could not load.' : 'Preparing the other story…'}</Text>
          {failed ? (
            <Pressable testID="onboarding-second-testimonial-retry" accessibilityRole="button" onPress={() => setRetry((value) => value + 1)} style={k.skip}>
              <Text style={k.skipText}>Try again</Text>
            </Pressable>
          ) : null}
        </View>
      )) : null}
    </View>
  );
}

/* ── screen ────────────────────────────────────────────────────────────── */

export default function PostOnboardingChatScreen({ navigation }: PostOnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();
  const fit = useFit();
  const dispatch = useAppDispatch();

  // True for an account whose Part 1 already happened elsewhere (e.g. the
  // web app) — see navigation/index.tsx's SetupNavigator, which opens
  // straight on this screen for that cohort. They skip the Paywall screen
  // below, going straight to PostOnboardingWow instead (see finish()).
  const needsPart2 = useAppSelector(s => s.auth.needsPart2);

  // TODO(backend): re-enable (and the accountApi.setup/runCadenceAnalysis
  // calls below) once there's an anonymous-start API contract.
  // const authState = useAppSelector(s => s.auth);
  // const userId = authState.pendingAuth?.user?.user_id ?? authState.user?.user_id ?? '';

  // Part One's insight-card answers (OnboardingChatScreen) only have a
  // user_id to save against once this screen is reached — VerifyEmail has
  // already run by this point, see the comment on pickReachOutContact below.
  // Fire-and-forget: shouldn't block anything the reading screen already
  // showed. Skipped for the needsPart2 cohort, whose Part One happened
  // elsewhere (e.g. the web app) — getOnboardingWizardData() would be empty here.
  const authStateForInsights = useAppSelector(s => s.auth);
  useEffect(() => {
    if (needsPart2) return;
    const userId = authStateForInsights.pendingAuth?.user?.user_id ?? authStateForInsights.user?.user_id ?? '';
    if (!userId) return;
    const answers = toInsightsAnswers(getOnboardingWizardData());
    intelligenceApi.saveOnboardingInsightsAnswers(userId, answers).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // AI priming message that should be waiting in the Presence chat by the
  // time this funnel reaches HomeScreen — moved here from the old Part One ->
  // Part Two bridge screen (OnboardingLoadingScreen.tsx), which can't reliably
  // count on an account existing yet. This screen always has a real,
  // authenticated user_id (see the insights effect above), so it's grabbed
  // from here instead. Fire-and-forget, same as before: it only needs to land
  // before HomeScreen, which is still several screens away (Paywall/Wow/Wizard).
  // Skipped for the needsPart2 cohort for the same reason as the insights
  // effect — getOnboardingWizardData() would be empty, with nothing to
  // reflect back.
  useEffect(() => {
    if (needsPart2) return;
    const userId = authStateForInsights.pendingAuth?.user?.user_id ?? authStateForInsights.user?.user_id ?? '';
    if (!userId) return;
    const { preferredName, reflectiveAnswersSummary } = getOnboardingWizardData();
    if (!reflectiveAnswersSummary) return;

    // "[System] " tag keeps this internal priming turn out of the user-facing
    // chat history — see HistoryTab's isSystemQuery()/SYSTEM_QUERY_PATTERN.
    const prompt =
      `[System] The user has just finished a short reflective check-in. Here's a summary of their ` +
      `answers: ${reflectiveAnswersSummary}. Write a warm, brief personalised first message from Reviel ` +
      `acknowledging this${preferredName ? `, addressing them as ${preferredName}` : ''}. Keep it to 2-3 ` +
      `sentences. Be caring and present — no lists, no headers, no sign-off.`;

    intelligenceApi.sendMessage(prompt, userId)
      .then(({ data }) => { dispatch(seedWelcomeMessage(data)); })
      .catch((err) => { console.warn('[PostOnboardingChat] AI priming request failed:', err); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reduce = useReduce();
  const [idx, setIdx] = useState(0);
  const [a, setA] = useState<A>(EMPTY);
  const [scenes, setScenes] = useState<{ idx: number; dir: 1 | -1; leaving: boolean }[]>([{ idx: 0, dir: 1, leaving: false }]);
  const [busy, setBusy] = useState(false);
  const [portraitsReady, setPortraitsReady] = useState(testimonialsReady);
  const [portraitError, setPortraitError] = useState(false);
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [reachOutContact, setReachOutContact] = useState<ReachOutContact | null>(null);
  const [testimonialPage, setTestimonialPage] = useState<0 | 1>(0);
  const testimonialX = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let active = true;
    void preloadTestimonialPortraits().then(() => { if (active) setPortraitsReady(true); }).catch(() => { if (active) setPortraitError(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const toValue = testimonialPage === 1 ? -fit.width : 0;
    testimonialX.stopAnimation();
    if (reduce) { testimonialX.setValue(toValue); return; }
    const animation = Animated.timing(testimonialX, { toValue, duration: 480, easing: EASE_SRC, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [fit.width, reduce, testimonialPage, testimonialX]);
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
    if (STEP_IDS[n] === 'proof-two') setTestimonialPage(0);
    setScenes((list) => [...list.filter((x) => !x.leaving && x.idx !== n).map((x) => ({ ...x, leaving: true, dir: d })), { idx: n, dir: d, leaving: false }]);
    setIdx(n);
  };

  const finish = useCallback(() => {
    const hardestLabel = a.hardest;

    // Marks setupComplete=true server-side (see authSlice's hasRegistrationStat) —
    // without this, checkSetup()/login() re-derive setupComplete as false on every
    // cold start, since nothing else ever persists it. Field names are the
    // original best guess (user_profession/user_current_state/user_energy_level/
    // user_hardest_hours) — update them here if the backend's real contract
    // turns out to differ. user_current_state has no corresponding question
    // anymore, so it's always sent empty.
    accountApi.setup({
      meta_data: {
        user_registration_stat: {
          user_profession: a.work.trim(),
          user_current_state: '',
          user_energy_level: a.energy,
          user_hardest_hours: hardestLabel,
        },
        // Marks Part 2 itself as done — see authSlice's needsOnboardingPart2,
        // which reads this back to stop asking a web-onboarded account to
        // redo this screen on a later login.
        onboarding_stage: 'part_2',
      },
    }).catch(() => {});
    dispatch(markPart2Complete());

    // Stashed regardless of the request above — PostOnboardingWowScreen needs
    // the answers, not the submission outcome, to build its /v2/reviel/wow call.
    setOnboardingWizardData({
      profession: a.work.trim(),
      currentState: '',
      energyLevel: a.energy,
      hardestHours: hardestLabel,
      reachOutContact,
    });

    // Web-onboarded accounts (Part 1 done elsewhere) only came here to catch
    // up on Part 2 — they skip the Paywall screen and go straight on to the
    // post-onboarding wizard.
    navigation.navigate(needsPart2 ? 'PostOnboardingWow' : 'Paywall');
  }, [a, reachOutContact, navigation, needsPart2, dispatch]);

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
    work: { work: '' }, tank: { energy: 50, energyTouched: false }, hardest: { hardest: '' },
  };
  const skip = () => { stepSkipped(); setA((x) => ({ ...x, ...(SKIP_CLEAR[id] ?? {}) })); go(idx + 1, 1); };
  const back = () => {
    if (id === 'proof-two' && testimonialPage === 1) { setTestimonialPage(0); return; }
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
      case 'hardest': return <HardStep c={c} />;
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
                <View testID="onboarding-testimonial-fixed-content" style={{ flex: 1, minHeight: 0, paddingTop: insets.top + fit.v(8) }}>
                  <View style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
                    <Animated.View testID="onboarding-testimonial-track"
                      style={{ width: fit.width * 2, flex: 1, flexDirection: 'row', transform: [{ translateX: testimonialX }] }}>
                      <View testID="onboarding-testimonial-primary-page" pointerEvents={testimonialPage === 0 && !sc.leaving ? 'auto' : 'none'}
                        accessibilityElementsHidden={testimonialPage !== 0}
                        importantForAccessibility={testimonialPage === 0 ? 'auto' : 'no-hide-descendants'}
                        style={{ width: fit.width, flexGrow: 0, flexShrink: 0 }}>
                        {render(STEP_IDS[sc.idx])}
                      </View>
                      <View testID="onboarding-testimonial-second-page" pointerEvents={testimonialPage === 1 && !sc.leaving ? 'auto' : 'none'}
                        accessibilityElementsHidden={testimonialPage !== 1}
                        importantForAccessibility={testimonialPage === 1 ? 'auto' : 'no-hide-descendants'}
                        style={{ width: fit.width, flexGrow: 0, flexShrink: 0 }}>
                        <SecondTestimonialPage c={c} active={testimonialPage === 1} onClose={() => setTestimonialPage(0)} />
                      </View>
                    </Animated.View>
                  </View>
                </View>
                <View testID="onboarding-testimonial-sticky-cta" style={[st.sticky, { overflow: 'hidden', paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
                  <BlurView pointerEvents="none" intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
                  {!sc.leaving ? (
                    testimonialPage === 0 ? (
                      <Pressable
                        testID="onboarding-see-another-testimonial"
                        accessibilityRole="button"
                        accessibilityLabel="See another testimonial"
                        onPress={() => setTestimonialPage(1)}
                        style={({ pressed }) => [st.seeAnotherBtn, pressed && { opacity: 0.7 }]}>
                        <Text style={st.seeAnotherText}>See another testimonial</Text>
                      </Pressable>
                    ) : (
                      <View testID="onboarding-second-testimonial-action-spacer" accessible={false}
                        importantForAccessibility="no" style={{ minHeight: 50, marginBottom: 4 }} />
                    )
                  ) : null}
                  {!sc.leaving ? <Cta label="Continue" onPress={c.next} wait={c.busy} /> : null}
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
  headerSkip: { minHeight: 44, minWidth: 68, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  headerSkipText: { color: T.ink, fontFamily: T.sansSemi, fontSize: 15 },
  seeAnotherBtn: { minHeight: 46, alignItems: 'center', justifyContent: 'center', marginBottom: 4, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.08)' },
  seeAnotherText: { color: T.gold, fontFamily: T.sansSemi, fontSize: 15 },
  orbNum: { color: '#fff', fontFamily: T.sansSemi, textAlign: 'center', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  proofH: { color: '#fff', fontFamily: T.serifBold, textAlign: 'center' },
  proofHi: { fontFamily: T.serifItalicSemi, color: T.gold },
  sticky: { paddingTop: 12, paddingHorizontal: 16, backgroundColor: 'rgba(13,23,30,0.46)', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.28)' },
  contactBtn: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.26)', backgroundColor: 'rgba(255,255,255,0.12)' },
  contactBtnText: { color: 'rgba(255,255,255,0.7)', fontFamily: T.sans, fontSize: 15 },
  contactBtnPhone: { marginTop: 2, color: 'rgba(255,255,255,0.6)', fontFamily: T.sans, fontSize: 12 },
  contactClear: { marginTop: 10, color: '#e06c5c', fontFamily: T.sans, fontSize: 13 },
});

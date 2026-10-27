import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft, Check } from 'phosphor-react-native';
import { useAppSelector } from '../../hooks/useAppSelector';
import { intelligenceApi } from '../../api/intelligence';
import { setOnboardingWizardData } from '../../store/onboardingWizardData';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import { markOnboardingStarted } from '../../lib/analytics/posthog';
import ResearchStatScreen, { ResearchStat } from '../../components/onboarding/ResearchStatScreen';
import TestimonialScreen from '../../components/onboarding/TestimonialScreen';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import type { OnboardingChatScreenProps } from '../../types/navigation';
import type { OnboardingReflection } from '../../types/api';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';
import { WORK_COLOR, hexAlpha } from '../../constants/accentColors';

// ─── Step config ────────────────────────────────────────────────────────────
// "Part One" — a short reflective pass shown right after signup, before the
// practical profile interview (Part Two, PostOnboardingChatScreen). Six
// questions, two "what the research says" stat interludes, then a
// profile-reveal screen built from the person's own answers and a member
// testimonial, before handing off to OnboardingLoading (the Part One → Part
// Two transition).
//
// TODO: backend contract for these six questions is not finalized yet — the
// payload below is a best-effort reshape of the old q1–q9 letter contract and
// should be revisited once real routes are supplied.

type RowStyle = 'indicator' | 'card' | 'checkbox';
type SelectType = 'single' | 'multi';

interface QuestionOption {
  key: string;
  label: string;
}

interface QuestionStep {
  key: string;
  kind: 'text' | 'options';
  headline: string;
  subheading?: string;
  quote: string;
  // kind === 'text'
  textPlaceholder?: string;
  helper?: string;
  // kind === 'options'
  selectType?: SelectType;
  rowStyle?: RowStyle;
  options?: QuestionOption[];
}

const QUESTIONS: QuestionStep[] = [
  {
    key: 'name',
    kind: 'text',
    headline: 'What should I call you?',
    quote: "I'll speak to you like a person, by name, not like an app. Let's start there.",
    textPlaceholder: 'Your name',
    helper: "This is the name I'll use when it's just us.",
  },
  {
    key: 'move',
    kind: 'options',
    headline: "When there's too much going on, what's your move?",
    subheading: 'Be honest. Everyone has one.',
    quote: "Everyone has a pattern when things pile up. Let's find yours.",
    selectType: 'single',
    rowStyle: 'card',
    options: [
      { key: 'talk',  label: 'Talk it out' },
      { key: 'quiet', label: 'Go quiet for a while' },
      { key: 'busy',  label: 'Stay busy' },
      { key: 'sleep', label: 'Sleep on it' },
      { key: 'fine',  label: "Act like it's fine" },
      { key: 'else',  label: 'Something else' },
    ],
  },
  {
    key: 'getsThere',
    kind: 'options',
    headline: 'What usually gets you there?',
    subheading: 'Pick as many as you like',
    quote: 'This helps me tell the difference between a hard day and a hard pattern.',
    selectType: 'multi',
    rowStyle: 'checkbox',
    options: [
      { key: 'work',          label: 'Work or school' },
      { key: 'relationships', label: 'Relationships' },
      { key: 'money',         label: 'Money' },
      { key: 'family',        label: 'Family' },
      { key: 'people',        label: 'Not enough time with people' },
      { key: 'unknown',       label: "Not knowing what's next" },
    ],
  },
  {
    key: 'resetHelps',
    kind: 'options',
    headline: 'When it all piles up, what actually helps you reset?',
    subheading: 'No wrong answers. It just tells me what to suggest later.',
    quote: "Noted. I'll come back to this when it matters.",
    selectType: 'single',
    rowStyle: 'card',
    options: [
      { key: 'quiet',        label: 'Some quiet' },
      { key: 'outside',      label: 'Getting outside or moving' },
      { key: 'talking',      label: 'Talking it through' },
      { key: 'sleep',        label: "A proper night's sleep" },
      { key: 'switchingOff', label: 'Switching off for a bit' },
    ],
  },
  {
    key: 'wantFromReviel',
    kind: 'options',
    headline: 'What do you want Reviel to do for you?',
    quote: 'Getting a sense of you already.',
    selectType: 'single',
    rowStyle: 'indicator',
    options: [
      { key: 'notice',     label: "Let me know when it's piling up" },
      { key: 'showBehind', label: 'Show me what’s behind it' },
      { key: 'reset',      label: 'Help me reset' },
      { key: 'nudge',      label: 'Nudge me toward people I trust' },
      { key: 'all',        label: 'All of the above' },
    ],
  },
  {
    key: 'slipsFirst',
    kind: 'options',
    headline: "When you're stretched thin, what slips first?",
    subheading: "Last one for now. Then I'll show you what I've picked up.",
    quote: "Almost there. One more, and I'll show you what I've picked up.",
    selectType: 'single',
    rowStyle: 'indicator',
    options: [
      { key: 'sleep',    label: 'Sleep' },
      { key: 'patience', label: 'Patience' },
      { key: 'focus',    label: 'Focus' },
      { key: 'eating',   label: 'Eating' },
      { key: 'plans',    label: 'Plans with people' },
      { key: 'nothing',  label: 'Nothing, until everything goes at once' },
    ],
  },
];

const TOTAL_STEPS = QUESTIONS.length;

// Shown as a "what the research says" interstitial right after a question is
// answered, keyed by that question's 0-based index within QUESTIONS.
const STAT_AFTER_STEP: Record<number, { stats: ResearchStat[]; insight: string; citation: string }> = {
  2: {
    stats: [{ value: '76%', caption: 'of U.S. adults had at least one physical symptom of stress in the past month.' }],
    insight: 'Stress arrives in the body first. Usually before anyone names it.',
    citation: 'American Psychological Association, Stress in America, 2022. 3,192 U.S. adults.',
  },
  4: {
    stats: [
      { value: '27%', caption: 'of people who use AI have already discussed their mental health with it.' },
      { value: '40%', caption: "would like to, but haven't yet." },
    ],
    insight: "Most of that happens in a blank chat that starts over every time. You've been telling me who you are. I don't start over.",
    citation: '',
  },
};

/** A/B/C/… letters for a question's options, by array position (index 0 → 'A'). */
function letterForOptionIndex(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Builds the { q1: "Khalid", q2: "B", q3: ["A","C"], … } payload POST
 * /v2/reviel/onboarding and /v2/reviel/onboarding/answers expect — q1 is the
 * free-text name, q2–q6 are option letters (arrays for multi-select),
 * positional to QUESTIONS (q{N} = QUESTIONS[N-1]). Don't reorder QUESTIONS
 * without updating this mapping. */
function buildAnswersPayload(answers: Record<string, string[]>, name: string): Record<string, string | string[]> {
  const payload: Record<string, string | string[]> = {};
  QUESTIONS.forEach((q, qi) => {
    const qKey = `q${qi + 1}`;
    if (q.kind === 'text') {
      payload[qKey] = name.trim();
      return;
    }
    const selectedKeys = answers[q.key] ?? [];
    const letters = selectedKeys.map(key => {
      const optIndex = q.options?.findIndex(o => o.key === key) ?? -1;
      return letterForOptionIndex(optIndex);
    });
    payload[qKey] = q.selectType === 'multi' ? letters : (letters[0] ?? '');
  });
  return payload;
}

/** Human-readable "field: value; field: value…" summary — /v2/reviel/wow only
 * accepts free text, so this is what PostOnboardingChatScreen folds into its
 * request message downstream. */
function buildReflectiveAnswersSummary(answers: Record<string, string[]>, name: string): string {
  const parts: string[] = [];
  if (name.trim()) parts.push(`preferred_name: ${name.trim()}`);
  QUESTIONS.forEach(q => {
    if (q.kind !== 'options') return;
    const selectedKeys = answers[q.key] ?? [];
    const labels = selectedKeys.map(key => q.options?.find(o => o.key === key)?.label ?? key);
    const value = labels.join(', ');
    if (!value) return;
    parts.push(`${q.key}: ${q.selectType === 'multi' ? `[${value}]` : value}`);
  });
  return parts.join('; ');
}

function accentForIndex(index: number): string {
  return WORK_COLOR[index % WORK_COLOR.length];
}

// ─── Profile reveal copy ────────────────────────────────────────────────────
// Three short declarative lines built from the person's own answers to
// getsThere, slipsFirst and resetHelps — in that order, matching the
// reference design's "Work takes the most. / Patience goes first. / Talking
// it through helps you reset." example.

const GETS_THERE_PHRASES: Record<string, string> = {
  work: 'Work takes the most.',
  relationships: 'Relationships take the most.',
  money: 'Money takes the most.',
  family: 'Family takes the most.',
  people: "Not having enough time with people takes the most.",
  unknown: "Not knowing what's next takes the most.",
};

const SLIPS_FIRST_PHRASES: Record<string, string> = {
  sleep: 'Sleep goes first.',
  patience: 'Patience goes first.',
  focus: 'Focus goes first.',
  eating: 'Eating goes first.',
  plans: 'Plans with people go first.',
  nothing: 'Nothing slips, until everything goes at once.',
};

const RESET_HELPS_PHRASES: Record<string, string> = {
  quiet: 'Some quiet helps you reset.',
  outside: 'Getting outside helps you reset.',
  talking: 'Talking it through helps you reset.',
  sleep: "A proper night's sleep helps you reset.",
  switchingOff: 'Switching off for a bit helps you reset.',
};

function buildProfileLines(answers: Record<string, string[]>): string[] {
  const lines: string[] = [];
  const getsThere = (answers.getsThere ?? [])[0];
  if (getsThere && GETS_THERE_PHRASES[getsThere]) lines.push(GETS_THERE_PHRASES[getsThere]);
  const slipsFirst = (answers.slipsFirst ?? [])[0];
  if (slipsFirst && SLIPS_FIRST_PHRASES[slipsFirst]) lines.push(SLIPS_FIRST_PHRASES[slipsFirst]);
  const resetHelps = (answers.resetHelps ?? [])[0];
  if (resetHelps && RESET_HELPS_PHRASES[resetHelps]) lines.push(RESET_HELPS_PHRASES[resetHelps]);
  if (lines.length === 0) lines.push("I'm still getting a sense of your pattern.");
  return lines;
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

// ─── Shared atoms ─────────────────────────────────────────────────────────────

function ProgressDashes({ total, current }: { total: number; current: number }) {
  return (
    <View style={styles.dashRow}>
      {Array.from({ length: total }).map((_, i) => (
        <View key={i} style={[styles.dash, i === current && styles.dashActive]} />
      ))}
    </View>
  );
}

function QuoteBubble({ text }: { text: string }) {
  return (
    <View style={styles.quoteBubble}>
      <Text style={styles.quoteText}>&ldquo;{text}&rdquo;</Text>
    </View>
  );
}

function IndicatorRow({ label, active, color, onPress }: { label: string; active: boolean; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.indicatorRow, active && { borderColor: color, backgroundColor: hexAlpha(color, 0.16) }]}
      activeOpacity={0.75}
      onPress={onPress}
    >
      <View style={styles.indicatorBullet}><View style={styles.indicatorBulletDot} /></View>
      <Text style={[styles.indicatorLabel, active && styles.indicatorLabelActive]}>{label}</Text>
      <View style={[styles.indicatorCheck, active && { backgroundColor: color, borderColor: color }]}>
        {active && <Check size={13} color={colors.paper} weight="bold" />}
      </View>
    </TouchableOpacity>
  );
}

function CardRow({ label, active, color, onPress }: { label: string; active: boolean; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.cardRow, active && { borderColor: color, backgroundColor: hexAlpha(color, 0.14) }]}
      activeOpacity={0.8}
      onPress={onPress}
    >
      <Text style={[styles.cardRowText, active && styles.cardRowTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function CheckboxRow({ label, active, color, onPress }: { label: string; active: boolean; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.checkboxRow, active && { borderColor: color, backgroundColor: hexAlpha(color, 0.14) }]}
      activeOpacity={0.75}
      onPress={onPress}
    >
      <View style={[styles.checkboxSquare, active && { backgroundColor: color, borderColor: color }]}>
        {active && <Check size={13} color={colors.paper} weight="bold" />}
      </View>
      <Text style={[styles.checkboxLabel, active && styles.checkboxLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── OnboardingChatScreen (Part One) ───────────────────────────────────────

type Phase = 'question' | 'stat' | 'profile' | 'testimonial';

export default function OnboardingChatScreen({ navigation }: OnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();

  const authState = useAppSelector(s => s.auth);
  const rawUser = authState.pendingAuth?.user ?? authState.user;
  const userId = rawUser?.user_id ?? '';

  const [phase, setPhase] = useState<Phase>('question');
  const [stepIndex, setStepIndex] = useState(0);
  const step = QUESTIONS[stepIndex];

  // phase cycles through 'stat'/'profile'/'testimonial' interstitials without
  // ever changing stepIndex — tag those distinctly so an abandon/back event
  // fired while looking at one of them isn't misreported as the question
  // that precedes it.
  const trackingStepName = phase === 'question' ? step.key : phase === 'stat' ? `${step.key}_stat` : phase;
  // Plain-English label for non-engineers reading PostHog charts — "Q3:
  // <the actual question text>" rather than a bare taxonomy key.
  const trackingStepLabel = phase === 'question' ? `Q${stepIndex + 1}: ${step.headline}`
    : phase === 'stat' ? `Q${stepIndex + 1} stat: research interlude`
    : phase === 'profile' ? 'Profile reveal'
    : 'Member testimonial';
  const { stepCompleted, backPressed } = useOnboardingStepTracking('part_one', trackingStepName, stepIndex, TOTAL_STEPS, trackingStepLabel, navigation);

  // This is the first screen of the onboarding funnel (reached only from
  // YoureInScreen) — marks the start of the whole flow for onboarding_completed's
  // total_duration_sec, not just this screen's own steps.
  useEffect(() => { markOnboardingStarted(); }, []);

  const [name, setName] = useState('');
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [reflectionData, setReflectionData] = useState<OnboardingReflection | null>(null);

  const [isTransitioning, setIsTransitioning] = useState(false);
  const contentOpacity    = useRef(new Animated.Value(1)).current;
  const contentTranslateY = useRef(new Animated.Value(0)).current;

  const transition = useCallback((mutate: () => void) => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 0, duration: 180,
        easing: Easing.out(Easing.quad), useNativeDriver: true,
      }),
      Animated.timing(contentTranslateY, {
        toValue: -8, duration: 180,
        easing: Easing.out(Easing.quad), useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (!finished) return;
      mutate();
      contentTranslateY.setValue(10);
      Animated.parallel([
        Animated.timing(contentOpacity, {
          toValue: 1, duration: 340,
          easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
        Animated.timing(contentTranslateY, {
          toValue: 0, duration: 340,
          easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
      ]).start(() => {
        // Unconditional: the 'stat'/'testimonial' phases this can land on
        // render their own screens with no Animated.View bound to
        // contentOpacity/contentTranslateY, so their native animation node
        // gets detached mid-flight and reports finished:false (or never
        // calls back) — gating the reset on `finished` left isTransitioning
        // stuck true forever, silently no-op'ing every later Continue/Back
        // tap via the early-return at the top of transition().
        setIsTransitioning(false);
      });
    });
  }, [isTransitioning, contentOpacity, contentTranslateY]);

  const toggleOption = (opt: QuestionOption) => {
    setAnswers(prev => {
      const current = prev[step.key] ?? [];
      if (step.selectType === 'single') {
        return { ...prev, [step.key]: [opt.key] };
      }
      const next = current.includes(opt.key)
        ? current.filter(k => k !== opt.key)
        : [...current, opt.key];
      return { ...prev, [step.key]: next };
    });
  };

  const canContinue = step.kind === 'text'
    ? name.trim().length > 0
    : (answers[step.key]?.length ?? 0) > 0;

  const goNeedHelp = useCallback(() => navigation.navigate('Help'), [navigation]);

  // Fires the reflection request in the background — the profile/testimonial
  // screens use locally-built copy, not this response, so nothing blocks on it.
  // It only feeds OnboardingLoading's AI priming prompt once the person
  // actually leaves this screen.
  const submitReflection = useCallback(() => {
    setOnboardingWizardData({ reflectiveAnswersSummary: buildReflectiveAnswersSummary(answers, name) });
    const payload = buildAnswersPayload(answers, name);
    intelligenceApi.submitOnboardingAnswers(payload)
      .then(({ data }) => setReflectionData(data.data))
      .catch((err) => {
        console.log('[onboarding] /v2/reviel/onboarding error:', err);
        setReflectionData(null);
      });
    if (userId) {
      intelligenceApi.saveOnboardingAnswers(userId, payload).catch(() => {});
    }
  }, [answers, name, userId]);

  const goNextQuestion = useCallback(() => {
    stepCompleted();
    if (STAT_AFTER_STEP[stepIndex]) {
      transition(() => setPhase('stat'));
      return;
    }
    if (stepIndex >= QUESTIONS.length - 1) {
      submitReflection();
      transition(() => setPhase('profile'));
      return;
    }
    transition(() => setStepIndex(i => i + 1));
  }, [transition, stepIndex, submitReflection, stepCompleted]);

  const continueFromStat = useCallback(() => {
    if (stepIndex >= QUESTIONS.length - 1) {
      submitReflection();
      transition(() => setPhase('profile'));
      return;
    }
    transition(() => {
      setStepIndex(i => i + 1);
      setPhase('question');
    });
  }, [transition, stepIndex, submitReflection]);

  const continueFromProfile = useCallback(() => {
    transition(() => setPhase('testimonial'));
  }, [transition]);

  const handleBack = () => {
    backPressed();
    if (phase === 'testimonial') { transition(() => setPhase('profile')); return; }
    if (phase === 'profile')     { transition(() => setPhase('question')); return; }
    if (phase === 'stat')        { transition(() => setPhase('question')); return; }
    if (stepIndex === 0) { navigation.goBack(); return; }
    transition(() => setStepIndex(i => Math.max(0, i - 1)));
  };

  const handleLetsBegin = () => {
    // PostOnboardingWowScreen (after the paywall) reads this — name now
    // lives here in Part One rather than Part Two.
    setOnboardingWizardData({ preferredName: name.trim() });
    // Answers are already persisted via saveOnboardingAnswers (called from
    // submitReflection, below) — no separate accountApi.setup stash needed
    // now that /v2/reviel/onboarding/answers is the real endpoint for this.
    const reflection = reflectionData ?? buildPlaceholderReflection();
    navigation.navigate('OnboardingLoading', { headline: reflection.headline, reflection: reflection.reflection });
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  if (phase === 'stat') {
    const stat = STAT_AFTER_STEP[stepIndex];
    return (
      <ResearchStatScreen
        stats={stat.stats}
        insight={stat.insight}
        citation={stat.citation}
        onContinue={continueFromStat}
        onBack={handleBack}
        onNeedHelp={goNeedHelp}
      />
    );
  }

  if (phase === 'testimonial') {
    return (
      <TestimonialScreen
        eyebrow="FROM A MEMBER"
        primary={{
          quote: "I've filled in a hundred of these things. This was the first one that told me something I hadn't already told it.",
          name: 'Maya, 34',
          role: 'Hospital administrator · six weeks with Reviel',
        }}
        onContinue={handleLetsBegin}
        onBack={handleBack}
        onNeedHelp={goNeedHelp}
      />
    );
  }

  if (phase === 'profile') {
    const profileLines = buildProfileLines(answers);
    return (
      <View style={styles.container}>
        <View style={styles.overlay} pointerEvents="none" />
        <View style={[styles.qHeader, { paddingTop: insets.top + 10 }]}>
          <TouchableOpacity onPress={handleBack} hitSlop={12} style={styles.backBtn}>
            <CaretLeft size={24} color={colors.paper} weight="regular" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <Animated.View style={{ opacity: contentOpacity, transform: [{ translateY: contentTranslateY }] }}>
            <QuoteBubble text={`That's everything, ${(name.trim() || 'friend').toLowerCase()}. Okay. I think I know how to show up for you.`} />

            <Text style={styles.profileEyebrow}>YOUR REVIEL PROFILE</Text>
            {profileLines.map((line, i) => (
              <Text key={i} style={styles.profileLine}>{line}</Text>
            ))}
            <Text style={styles.profileFooter}>
              This is from what you've told me. It gets specific once I can see your week.
            </Text>
          </Animated.View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
          <TouchableOpacity style={styles.primaryBtn} onPress={continueFromProfile} activeOpacity={0.85}>
            <Text style={styles.primaryBtnText}>Keep going</Text>
          </TouchableOpacity>
          <NeedHelpButton onPress={goNeedHelp} />
        </View>
      </View>
    );
  }

  // phase === 'question'
  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <KeyboardAvoidingView style={styles.kav} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.qHeader, { paddingTop: insets.top + 10 }]}>
          <TouchableOpacity onPress={handleBack} hitSlop={12} style={styles.backBtn}>
            <CaretLeft size={24} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <ProgressDashes total={TOTAL_STEPS} current={stepIndex} />
        </View>
        <Text style={styles.stepLabel}>{stepIndex + 1} OF {TOTAL_STEPS}</Text>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ opacity: contentOpacity, transform: [{ translateY: contentTranslateY }] }}>
            <QuoteBubble text={step.quote} />
            <Text style={styles.headline}>{step.headline}</Text>
            {!!step.subheading && <Text style={styles.subheading}>{step.subheading}</Text>}

            {step.kind === 'text' ? (
              <View style={styles.fieldBlock}>
                <TextInput
                  style={styles.underlineInput}
                  placeholder={step.textPlaceholder}
                  placeholderTextColor={colors.muted}
                  value={name}
                  onChangeText={setName}
                  returnKeyType="done"
                  onSubmitEditing={() => canContinue && goNextQuestion()}
                />
                <View style={styles.underline} />
                {!!step.helper && <Text style={styles.helperText}>{step.helper}</Text>}
              </View>
            ) : (
              <View style={styles.optionList}>
                {(step.options ?? []).map((opt, i) => {
                  const active = (answers[step.key] ?? []).includes(opt.key);
                  const color = accentForIndex(i);
                  const onPress = () => toggleOption(opt);
                  if (step.rowStyle === 'indicator') {
                    return <IndicatorRow key={opt.key} label={opt.label} active={active} color={color} onPress={onPress} />;
                  }
                  if (step.rowStyle === 'checkbox') {
                    return <CheckboxRow key={opt.key} label={opt.label} active={active} color={color} onPress={onPress} />;
                  }
                  return <CardRow key={opt.key} label={opt.label} active={active} color={color} onPress={onPress} />;
                })}
              </View>
            )}
          </Animated.View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
          <TouchableOpacity
            style={[styles.primaryBtn, (!canContinue || isTransitioning) && styles.primaryBtnDisabled]}
            onPress={goNextQuestion}
            disabled={!canContinue || isTransitioning}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Continue</Text>
          </TouchableOpacity>
          <NeedHelpButton onPress={goNeedHelp} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.55 },
  kav: { flex: 1 },

  // Question header
  qHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  backBtn: { width: 24 },
  dashRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  dash: {
    height: 3,
    width: 14,
    borderRadius: 2,
    backgroundColor: colors.glassBorder,
  },
  dashActive: {
    width: 24,
    backgroundColor: colors.paper,
  },
  stepLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.frostText,
    paddingHorizontal: 22,
    paddingBottom: 10,
  },

  // Scroll body
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 24 },

  quoteBubble: {
    backgroundColor: CARD,
    borderWidth: 0.5,
    borderColor: CARD_B,
    borderRadius: 8,
    padding: 16,
    marginBottom: 18,
  },
  quoteText: {
    fontFamily: CanelaText.RegularItalic,
    fontSize: 14,
    lineHeight: 21,
    color: colors.cloud,
  },

  headline: {
    fontFamily: CanelaText.Bold,
    fontSize: 28,
    color: colors.paper,
    lineHeight: 34,
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  subheading: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    marginBottom: 18,
  },

  optionList: { gap: 10, marginTop: 6 },

  // Indicator row (bullet + check-circle)
  indicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  indicatorBullet: {
    width: 30, height: 30, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
  indicatorBulletDot: {
    width: 5, height: 5, borderRadius: 2.5,
    backgroundColor: colors.frostText,
  },
  indicatorLabel: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.paper,
  },
  indicatorLabelActive: { fontFamily: Archivo.SemiBold },
  indicatorCheck: {
    width: 24, height: 24, borderRadius: 12,
    borderWidth: 1.5, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },

  // Card row (whole-row highlight, no icon)
  cardRow: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  cardRowText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.paper,
  },
  cardRowTextActive: { fontFamily: Archivo.SemiBold },

  // Checkbox row (left square)
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  checkboxSquare: {
    width: 22, height: 22, borderRadius: 5,
    borderWidth: 1.5, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxLabel: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.paper,
  },
  checkboxLabelActive: { fontFamily: Archivo.SemiBold },

  // Text step (name)
  fieldBlock: { gap: 4, marginTop: 4 },
  underlineInput: {
    fontFamily: Archivo.Regular,
    fontSize: 18,
    color: colors.paper,
    paddingVertical: 8,
  },
  underline: {
    height: 1,
    backgroundColor: colors.glassBorder,
    marginBottom: 10,
  },
  helperText: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
  },

  // Profile reveal
  profileEyebrow: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: colors.frostText,
    marginTop: 8,
    marginBottom: 16,
  },
  profileLine: {
    fontFamily: CanelaText.Bold,
    fontSize: 26,
    lineHeight: 32,
    color: colors.paper,
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  profileFooter: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.frostText,
    marginTop: 18,
  },

  // Footer
  footer: { paddingHorizontal: 22, paddingTop: 14, gap: 14 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.paper,
    borderRadius: 26,
    height: 52,
    width: '100%',
  },
  primaryBtnDisabled: { backgroundColor: colors.frost },
  primaryBtnText: { fontFamily: Archivo.Bold, fontSize: 15, color: colors.ink },
});

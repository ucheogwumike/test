import React, { useCallback, useRef, useState } from 'react';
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
import { CaretLeft, CaretRight, Check, Quotes } from 'phosphor-react-native';
import { useAppSelector } from '../../hooks/useAppSelector';
import { accountApi } from '../../api/account';
import { intelligenceApi } from '../../api/intelligence';
import { setOnboardingWizardData } from '../../store/onboardingWizardData';
import AnalyzingScreen, { runWithMinDelay } from '../../components/AnalyzingScreen';
import type { OnboardingChatScreenProps } from '../../types/navigation';
import type { OnboardingReflection } from '../../types/api';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';
import { WORK_COLOR, hexAlpha } from '../../constants/accentColors';

// ─── Step config ────────────────────────────────────────────────────────────
// This is a short, reflective pre-onboarding pass — it exists to make the
// person feel heard before the longer profile interview (PostOnboardingChatScreen)
// asks for specifics. Row visual style and accent color are driven by the
// question config below; accent color always cycles through WORK_COLOR by
// option index, matching the reference design.

type RowStyle = 'indicator' | 'card' | 'checkbox';
type SelectType = 'single' | 'multi';

interface QuestionOption {
  key: string;
  label: string;
  /** Selecting this option clears every other selection in the same step (and vice versa). */
  exclusive?: boolean;
}

interface QuestionStep {
  key: string;
  headline: string;
  subheading?: string;
  selectType: SelectType;
  rowStyle: RowStyle;
  options: QuestionOption[];
  freeText?: { label: string; placeholder: string };
}

// Order and option content/order below mirror the backend's canonical q1–q9
// questionnaire exactly — index within QUESTIONS is (qN - 1), and index within
// each step's options is the option's letter (0 → A, 1 → B, …), so payload
// letters can be derived purely from array position. Don't reorder without
// updating the backend contract.
const QUESTIONS: QuestionStep[] = [
  {
    key: 'lastOkay',
    headline: 'When did you last feel truly okay? Not performing okay. Actually okay.',
    selectType: 'single',
    rowStyle: 'card',
    options: [
      { key: 'thisWeek',    label: 'This week' },
      { key: 'monthOrTwo',  label: 'A month or two ago' },
      { key: 'cantRemember', label: "I genuinely can't remember" },
      { key: 'notSureFeel', label: "I'm not sure I know what that feels like" },
    ],
  },
  {
    key: 'takingMost',
    headline: "What's actually taking the most from you right now?",
    subheading: 'Select all that apply.',
    selectType: 'multi',
    rowStyle: 'checkbox',
    options: [
      { key: 'work',      label: 'Work' },
      { key: 'money',     label: 'Money' },
      { key: 'family',    label: 'Family, or someone who needs me' },
      { key: 'relationship', label: 'A relationship' },
      { key: 'everything', label: "I can't point to one thing. It's everything at once" },
    ],
  },
  {
    key: 'body',
    headline: 'Where does it show up in your body?',
    subheading: 'Select the one that fits most, or describe it in your own words.',
    selectType: 'single',
    rowStyle: 'checkbox',
    options: [
      { key: 'tightChest', label: 'Tight chest' },
      { key: 'racing',     label: "Racing thoughts I can't slow down" },
      { key: 'sleep',      label: "I can't sleep, or I sleep and it doesn't help" },
      { key: 'quietFlat',  label: 'I go quiet and flat' },
      { key: 'snap',       label: 'I snap at people I love' },
    ],
    freeText: { label: 'In your own words', placeholder: 'Tell me what you notice' },
  },
  {
    key: 'becomes',
    headline: 'Who do you become when it gets heavy?',
    selectType: 'single',
    rowStyle: 'card',
    options: [
      { key: 'shutOut',   label: 'I shut everyone out' },
      { key: 'keepGoing', label: 'I keep going and tell nobody' },
      { key: 'short',     label: 'I get short with people' },
      { key: 'overthink', label: 'I overthink every small thing' },
      { key: 'imFine',    label: "I keep saying I'm fine" },
    ],
  },
  {
    key: 'noticing',
    headline: "How good are you at noticing when you're not okay?",
    selectType: 'single',
    rowStyle: 'card',
    options: [
      { key: 'early',    label: 'I usually catch it early' },
      { key: 'tooLate',  label: 'Sometimes, but often too late' },
      { key: 'crashed',  label: "I don't notice until I've already crashed" },
      { key: 'notSure',  label: "Honestly, I'm not sure" },
    ],
  },
  {
    key: 'burden',
    headline: "Have you ever needed to talk to someone, but stopped yourself because you didn't want to be a burden?",
    selectType: 'single',
    rowStyle: 'indicator',
    options: [
      { key: 'yes',       label: 'Yes' },
      { key: 'sometimes', label: 'Sometimes, yeah' },
      { key: 'notReally', label: 'Not really' },
    ],
  },
  {
    key: 'checksOn',
    headline: 'Who do you check on?',
    selectType: 'single',
    rowStyle: 'indicator',
    options: [
      { key: 'oneOrTwo', label: 'One or two people' },
      { key: 'few',      label: 'A few' },
      { key: 'most',     label: 'Most people in my life' },
      { key: 'everyone', label: "Everyone. It's kind of my role" },
    ],
  },
  {
    key: 'checkedOn',
    headline: 'And who checks on you?',
    selectType: 'single',
    rowStyle: 'indicator',
    options: [
      { key: 'regularly', label: 'Someone does, regularly' },
      { key: 'sometimes', label: 'One person, sometimes' },
      { key: 'rarely',    label: 'Rarely' },
      { key: 'nobody',    label: 'Nobody, really' },
    ],
  },
  {
    key: 'help',
    headline: "When you're carrying it, what would actually help?",
    selectType: 'single',
    rowStyle: 'indicator',
    options: [
      { key: 'listen', label: 'Someone listening without trying to fix it' },
      { key: 'think',  label: 'Help thinking it through' },
      { key: 'space',  label: 'Space, without being left alone' },
      { key: 'notice', label: "Someone just noticing, so I don't have to say it" },
      { key: 'unsure', label: "I don't know" },
    ],
  },
];

const TOTAL_STEPS = QUESTIONS.length;

interface Testimonial {
  quote: string;
  author: string;
}

// Shown as a brief social-proof interstitial right after a question is
// answered, keyed by that question's 0-based index within QUESTIONS — e.g.
// the entry at 1 appears after question 2, before question 3.
const TESTIMONIALS_AFTER_STEP: Record<number, Testimonial> = {
  1: {
    quote: "I thought I was just tired. Seeing the actual pattern of where my energy was leaking changed how I plan my week.",
    author: 'Sarah',
  },
  3: {
    quote: "For the first time, I felt like someone actually understood what the end of my day looks like without judging it.",
    author: 'Elena',
  },
  7: {
    quote: "Reviel didn't tell me I was broken, it just showed me exactly when I was working against myself.",
    author: 'Marcus',
  },
};

/** A/B/C/… letters for a question's options, by array position (index 0 → 'A'). */
function letterForOptionIndex(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Builds the {q1: "A", q2: ["C","A"], …} payload the onboarding endpoint expects. */
function buildAnswersPayload(answers: Record<string, string[]>): Record<string, string | string[]> {
  const payload: Record<string, string | string[]> = {};
  QUESTIONS.forEach((q, qi) => {
    const selectedKeys = answers[q.key] ?? [];
    const letters = selectedKeys.map(key => {
      const optIndex = q.options.findIndex(o => o.key === key);
      return letterForOptionIndex(optIndex);
    });
    payload[`q${qi + 1}`] = q.selectType === 'multi' ? letters : (letters[0] ?? '');
  });
  return payload;
}

// Snake_case field names for the readable summary below — chosen to match the
// backend's own example of what a /v2/reviel/wow message body looks like.
const REFLECTIVE_FIELD_NAMES: Record<string, string> = {
  lastOkay: 'last_felt_okay',
  takingMost: 'current_stressors',
  body: 'physical_symptoms',
  becomes: 'stress_persona',
  noticing: 'self_awareness',
  burden: 'avoids_burdening_others',
  checksOn: 'checks_on_others',
  checkedOn: 'checked_on_by_others',
  help: 'coping_preference',
};

/** Human-readable "field: value; field: value…" summary of the nine answers,
 * in words rather than option letters — /v2/reviel/wow only accepts free text,
 * so this is what PostOnboardingChatScreen folds into its request message. */
function buildReflectiveAnswersSummary(answers: Record<string, string[]>, bodyNote: string): string {
  const parts: string[] = [];
  QUESTIONS.forEach(q => {
    const selectedKeys = answers[q.key] ?? [];
    const labels = selectedKeys.map(key => q.options.find(o => o.key === key)?.label ?? key);
    let value = labels.join(', ');
    if (q.key === 'body' && bodyNote.trim()) {
      value = value ? `${value} — ${bodyNote.trim()}` : bodyNote.trim();
    }
    if (!value) return;
    const field = REFLECTIVE_FIELD_NAMES[q.key] ?? q.key;
    parts.push(`${field}: ${q.selectType === 'multi' ? `[${value}]` : value}`);
  });
  return parts.join('; ');
}

function accentForIndex(index: number): string {
  return WORK_COLOR[index % WORK_COLOR.length];
}

// ─── Reflection copy ────────────────────────────────────────────────────────
// The API (POST /api/intelligence/v2/reviel/onboarding) returns just
// { headline, reflection } — everything else on the screen (the "A FIRST
// REFLECTION FOR …" eyebrow and the disclaimer) is standing app copy, not
// per-user content, so it's built locally rather than sourced from the API.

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

const REFLECTION_DISCLAIMER = 'This is a reflective snapshot based on your answers. It is not a medical assessment or diagnostic tool.';

function reflectionEyebrow(name: string): string {
  return `A FIRST REFLECTION FOR ${name.trim().toUpperCase() || 'YOU'}`;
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

// ─── OnboardingChatScreen ─────────────────────────────────────────────────────
// A short reflective pass shown right after signup, before the detailed
// profile interview (now PostOnboardingChatScreen). The "before we begin"
// framing lives on YoureInScreen, right before this one, so this screen goes
// straight into the questions. Three phases: a sequence of reflective
// questions, a loading beat while the reflection is generated, and a
// placeholder "reflection" summary that hands off into OnboardingLoading.

type Phase = 'question' | 'testimonial' | 'loading' | 'reflection';

export default function OnboardingChatScreen({ navigation }: OnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();

  const authState = useAppSelector(s => s.auth);
  const rawUser = authState.pendingAuth?.user ?? authState.user;
  const userId = rawUser?.user_id ?? '';
  const preferredName = rawUser?.first_name ?? '';

  const [phase, setPhase] = useState<Phase>('question');
  const [stepIndex, setStepIndex] = useState(0);
  const step = QUESTIONS[stepIndex];

  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [bodyNote, setBodyNote] = useState('');
  const [reflectionData, setReflectionData] = useState<OnboardingReflection | null>(null);

  // Same fade+drift transition treatment as the rest of onboarding, generalized
  // to cover the question → reflection phase change as well as
  // question-to-question steps.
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
      ]).start(({ finished: settled }) => {
        if (settled) setIsTransitioning(false);
      });
    });
  }, [isTransitioning, contentOpacity, contentTranslateY]);

  const toggleOption = (opt: QuestionOption) => {
    setAnswers(prev => {
      const current = prev[step.key] ?? [];
      if (step.selectType === 'single') {
        return { ...prev, [step.key]: [opt.key] };
      }
      if (opt.exclusive) {
        return { ...prev, [step.key]: current.includes(opt.key) ? [] : [opt.key] };
      }
      const withoutExclusive = current.filter(k => !step.options.find(o => o.key === k)?.exclusive);
      const next = withoutExclusive.includes(opt.key)
        ? withoutExclusive.filter(k => k !== opt.key)
        : [...withoutExclusive, opt.key];
      return { ...prev, [step.key]: next };
    });
  };

  const canContinue = (answers[step.key]?.length ?? 0) > 0;

  const submitReflection = useCallback(async () => {
    // Stashed regardless of how the API call below goes — PostOnboardingChatScreen
    // needs the words, not the submission outcome, to build its /v2/reviel/wow call.
    setOnboardingWizardData({ reflectiveAnswersSummary: buildReflectiveAnswersSummary(answers, bodyNote) });

    const payload = buildAnswersPayload(answers);
    try {
      console.log('[onboarding] calling /v2/reviel/onboarding with payload:', payload);
      await runWithMinDelay((async () => {
        const { data } = await intelligenceApi.submitOnboardingAnswers(payload);
        console.log('[onboarding] /v2/reviel/onboarding response:', data);
        setReflectionData(data.data);
      })());
      intelligenceApi.saveOnboardingAnswers(userId, payload).catch(() => {});
    } catch (err) {
      console.log('[onboarding] /v2/reviel/onboarding error:', err);
      // Falls back to placeholder copy below — the person still gets a
      // complete-looking screen even if the request fails.
      setReflectionData(null);
    } finally {
      setPhase('reflection');
    }
  }, [answers, bodyNote, userId]);

  const goNextQuestion = useCallback(() => {
    if (stepIndex >= QUESTIONS.length - 1) {
      transition(() => setPhase('loading'));
      submitReflection();
      return;
    }
    if (TESTIMONIALS_AFTER_STEP[stepIndex]) {
      transition(() => setPhase('testimonial'));
      return;
    }
    transition(() => setStepIndex(i => i + 1));
  }, [transition, stepIndex, submitReflection]);

  const continueFromTestimonial = useCallback(() => {
    transition(() => {
      setStepIndex(i => i + 1);
      setPhase('question');
    });
  }, [transition]);

  const handleBack = () => {
    if (phase === 'testimonial') {
      transition(() => setPhase('question'));
      return;
    }
    if (phase !== 'question') return;
    if (stepIndex === 0) {
      navigation.goBack();
      return;
    }
    transition(() => setStepIndex(i => Math.max(0, i - 1)));
  };

  const handleLetsBegin = () => {
    if (userId) {
      const labeled: Record<string, string[]> = {};
      for (const q of QUESTIONS) {
        const selected = answers[q.key] ?? [];
        labeled[q.key] = selected.map(k => q.options.find(o => o.key === k)?.label ?? k);
      }
      accountApi.setup({
        meta_data: {
          user_pre_onboarding_reflection: {
            ...labeled,
            body_note: bodyNote.trim(),
          },
        },
      }).catch(() => {});
    }
    navigation.navigate('OnboardingLoading', { headline: reflection.headline, reflection: reflection.reflection });
  };

  const reflection = reflectionData ?? buildPlaceholderReflection();

  // ── Render ───────────────────────────────────────────────────────────────────

  if (phase === 'loading') {
    return <AnalyzingScreen />;
  }

  if (phase === 'testimonial') {
    const testimonial = TESTIMONIALS_AFTER_STEP[stepIndex];
    return (
      <View style={styles.container}>
        <View style={styles.overlay} pointerEvents="none" />
        <View style={[styles.qHeader, { paddingTop: insets.top + 10 }]}>
          <TouchableOpacity onPress={handleBack} hitSlop={12} style={styles.backBtn}>
            <CaretLeft size={24} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <ProgressDashes total={TOTAL_STEPS} current={stepIndex} />
        </View>

        <Animated.View
          style={[
            styles.testimonialBody,
            { opacity: contentOpacity, transform: [{ translateY: contentTranslateY }] },
          ]}
        >
          <Quotes size={32} color={colors.frostText} weight="fill" />
          <Text style={styles.testimonialQuote}>"{testimonial.quote}"</Text>
          <Text style={styles.testimonialAuthor}>{testimonial.author}</Text>
        </Animated.View>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
          <TouchableOpacity style={styles.primaryBtn} onPress={continueFromTestimonial} activeOpacity={0.85}>
            <Text style={styles.primaryBtnText}>Continue</Text>
            <CaretRight size={18} color={colors.ink} weight="bold" />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (phase === 'reflection') {
    return (
      <View style={styles.container}>
        <View style={styles.overlay} pointerEvents="none" />
        <View style={{ flex: 1, paddingTop: insets.top + 16 }}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.reflectionScrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.reflectionEyebrow}>{reflectionEyebrow(preferredName)}</Text>
            <Text style={styles.reflectionHeadline}>{reflection.headline}</Text>

            <View style={styles.reflectionCard}>
              <Text style={styles.reflectionSectionText}>{reflection.reflection}</Text>
            </View>

            <Text style={styles.reflectionDisclaimer}>{REFLECTION_DISCLAIMER}</Text>
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleLetsBegin} activeOpacity={0.85}>
              <Text style={styles.primaryBtnText}>Let's begin</Text>
              <CaretRight size={18} color={colors.ink} weight="bold" />
            </TouchableOpacity>
          </View>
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

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ opacity: contentOpacity, transform: [{ translateY: contentTranslateY }] }}>
            <Text style={styles.headline}>{step.headline}</Text>
            {!!step.subheading && <Text style={styles.subheading}>{step.subheading}</Text>}

            <View style={styles.optionList}>
              {step.options.map((opt, i) => {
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

            {!!step.freeText && (
              <View style={styles.freeTextBlock}>
                <Text style={styles.freeTextLabel}>{step.freeText.label}</Text>
                <TextInput
                  style={styles.freeTextInput}
                  placeholder={step.freeText.placeholder}
                  placeholderTextColor={colors.muted}
                  value={bodyNote}
                  onChangeText={setBodyNote}
                  multiline
                />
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
    paddingBottom: 16,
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

  // Scroll body
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 24 },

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

  // Free text
  freeTextBlock: { marginTop: 22, gap: 8 },
  freeTextLabel: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText },
  freeTextInput: {
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
    borderRadius: 12,
    padding: 14,
    minHeight: 70,
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.paper,
    textAlignVertical: 'top',
  },

  // Testimonial interstitial
  testimonialBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 34,
    gap: 18,
  },
  testimonialQuote: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    lineHeight: 30,
    color: colors.paper,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  testimonialAuthor: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.frostText,
  },

  // Reflection screen
  reflectionScrollContent: { paddingHorizontal: 22, paddingBottom: 24 },
  reflectionEyebrow: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: colors.notificationInfo,
    marginBottom: 14,
  },
  reflectionHeadline: {
    fontFamily: CanelaText.Bold,
    fontSize: 32,
    lineHeight: 38,
    color: colors.paper,
    letterSpacing: -0.3,
    marginBottom: 16,
  },
  reflectionCard: {
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
    borderRadius: 14,
    padding: 18,
  },
  reflectionSectionText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors.cloud,
  },
  reflectionDisclaimer: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.frostText,
    marginTop: 16,
  },

  // Footer
  footer: { paddingHorizontal: 22, paddingTop: 14 },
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

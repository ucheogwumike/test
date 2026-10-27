import React, { useCallback, useMemo, useRef, useState } from 'react';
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
  PanResponder,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CaretLeft, CaretRight, Check, Briefcase, UsersThree,
  Bed, ThumbsUp, ThumbsDown, WarningCircle, CloudSun, Sun, CloudMoon, Moon, Question,
  User, House, Church, Stethoscope, UserCircle, UserPlus, CheckCircle,
} from 'phosphor-react-native';
import { useAppSelector } from '../../hooks/useAppSelector';
import { accountApi } from '../../api/account';
import { intelligenceApi } from '../../api/intelligence';
import ContactPicker from '../../components/ContactPicker';
import ResearchStatScreen, { ResearchStat } from '../../components/onboarding/ResearchStatScreen';
import TestimonialScreen from '../../components/onboarding/TestimonialScreen';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import type { ReachOutContact } from '../../types/api';
import { setOnboardingWizardData } from '../../store/onboardingWizardData';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import type { PostOnboardingChatScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

// ─── Step config ────────────────────────────────────────────────────────────
// "Part Two" — the practical profile interview, shown right after
// OnboardingLoadingScreen (Part One's recap/transition) and before the
// paywall. Name now lives in Part One (OnboardingChatScreen); this screen
// keeps `state` (mood) and `reachOutContact` (the crisis-contact picker, used
// by the separate Reach Out feature) even though they aren't part of the new
// reference design, since nothing else in the app sets them. Each step's
// quote bubble echoes the PREVIOUS step's answer back, Reviel-is-listening
// style — see quoteForStep() below.
//
// TODO: backend contract pending — meta_data.user_registration_stat keeps its
// existing fields for the unchanged steps and adds the new therapist fields;
// reshape once real routes are supplied.

type Step =
  | 'profession'
  | 'state'
  | 'energy'
  | 'sleep'
  | 'hardestHours'
  | 'supportCircle'
  | 'reachOutContact';

const STEP_ORDER: Step[] = [
  'profession', 'state', 'energy', 'sleep', 'hardestHours', 'supportCircle', 'reachOutContact',
];
const TOTAL_STEPS = STEP_ORDER.length;

const HEADLINES: Record<Step, string> = {
  profession: 'What do you spend your days doing?',
  state: 'How are you, really — right now?',
  energy: 'Right now, how full is your tank?',
  sleep: 'How did you sleep last night?',
  hardestHours: 'When are your days usually hardest?',
  supportCircle: "Who's someone you'd want in your corner? You can always add more later.",
  reachOutContact: 'Who should I help you reach when it gets heavy?',
};

const SKIPPABLE = new Set<Step>(['state', 'energy', 'sleep', 'hardestHours', 'supportCircle', 'reachOutContact']);

const PROFESSION_EXAMPLES = ['Night-shift nurse', 'Software engineer', 'Server', 'Family caregiver', 'Something else'];
const MOOD_OPTIONS = ['Overwhelmed', 'Anxious', 'Tired', 'Numb', 'Okay', 'Good'];

const SLEEP_OPTIONS = [
  { key: 'well',   title: 'Well',   subtitle: 'Rested',               echo: 'Restful sleep', Icon: Bed },
  { key: 'okay',   title: 'Okay',   subtitle: "Short, but I'll manage", echo: 'Okay sleep',    Icon: ThumbsUp },
  { key: 'poor',   title: 'Poorly', subtitle: 'Broken, restless',      echo: 'Broken sleep',  Icon: ThumbsDown },
  { key: 'barely', title: 'Barely', subtitle: 'Hardly at all',         echo: 'Barely any sleep', Icon: WarningCircle },
];

const HARDEST_HOURS_OPTIONS = [
  { key: 'early_morning', title: 'Early morning', subtitle: 'Before 9 a.m.',      Icon: CloudSun, full: false },
  { key: 'midday',        title: 'Midday',        subtitle: '9 a.m. to 2 p.m.',   Icon: Sun,       full: false },
  { key: 'evening',       title: 'Evening',       subtitle: 'After 6 p.m.',       Icon: CloudMoon, full: false },
  { key: 'overnight',     title: 'Overnight',     subtitle: 'When everyone else is asleep', Icon: Moon, full: false },
  { key: 'varies',        title: 'It varies',     subtitle: 'Different each day', Icon: Question, full: true },
];

const SUPPORT_OPTIONS = [
  { key: 'friend',    label: 'A friend',                   Icon: User },
  { key: 'partner',   label: 'My partner',                 Icon: UsersThree },
  { key: 'family',    label: 'A family member',             Icon: House },
  { key: 'chaplain',  label: 'A chaplain or faith leader',  Icon: Church },
  { key: 'therapist', label: 'A therapist',                 Icon: Stethoscope },
];

// Shown as a "what the research says" interstitial right after a question is
// answered, keyed by that step's position in STEP_ORDER.
const STAT_AFTER_STEP: Record<number, { stats: ResearchStat[]; insight: string; citation: string }> = {
  3: { // after sleep
    stats: [
      { value: '46%', caption: 'of Americans now own a health wearable.' },
      { value: '83%', caption: 'wear it five or more days a week.' },
    ],
    insight: "A number can tell you what changed. It can't tell you what changed it.",
    citation: 'Rock Health, Consumer Adoption of Digital Health, 2025 survey. About 8,000 respondents.',
  },
  6: { // after reachOutContact (last step)
    stats: [
      { value: '3.3%', caption: 'of people are still opening a mental health app 30 days after they installed it.' },
      { value: '0%', caption: 'is the median for apps that offer breathing exercises.' },
    ],
    insight: "Not because people stopped caring. Because something you have to remember to open can't notice anything on its own.",
    citation: 'Baumel, Muench, Edan & Kane, Journal of Medical Internet Research, 2019. Median retention after 30 days across mental health apps.',
  },
};

// ─── Shared atoms ─────────────────────────────────────────────────────────────

function QuoteBubble({ text }: { text: string }) {
  return (
    <View style={styles.quoteBubble}>
      <Text style={styles.quoteText}>&ldquo;{text}&rdquo;</Text>
    </View>
  );
}

function MoodChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.moodChip, active && styles.optionCardActive]}
      activeOpacity={0.75}
      onPress={onPress}
    >
      <Text style={[styles.moodChipText, active && styles.optionTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function CardOption({
  title, subtitle, Icon, active, full, onPress,
}: {
  title: string; subtitle: string; Icon: typeof Bed; active: boolean; full?: boolean; onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.cardOption, full && styles.cardOptionFull, active && styles.optionCardActive]}
      activeOpacity={0.8}
      onPress={onPress}
    >
      <Icon size={22} color={active ? colors.paper : colors.frostText} weight="regular" />
      <Text style={[styles.cardOptionTitle, active && styles.optionTextActive]}>{title}</Text>
      <Text style={styles.cardOptionSubtitle}>{subtitle}</Text>
    </TouchableOpacity>
  );
}

function ListOption({
  label, Icon, active, onPress,
}: {
  label: string; Icon: typeof Briefcase; active: boolean; onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.listRow, active && styles.optionCardActive]}
      activeOpacity={0.75}
      onPress={onPress}
    >
      <Icon size={19} color={active ? colors.paper : colors.frostText} weight="regular" />
      <Text style={[styles.listRowLabel, active && styles.optionTextActive]}>{label}</Text>
      <View style={[styles.listCheckbox, active && styles.listCheckboxActive]}>
        {active && <Check size={13} color={colors.ink} weight="bold" />}
      </View>
    </TouchableOpacity>
  );
}

// ─── Energy meter ─────────────────────────────────────────────────────────────

function energyZone(value: number) {
  if (value <= 33) return { color: colors.notificationDanger, label: 'Running on empty' };
  if (value <= 66) return { color: colors.sand, label: 'Getting by' };
  return { color: colors.sea, label: 'Feeling steady' };
}

function EnergyMeter({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const trackRef      = useRef<View>(null);
  const trackWidthRef  = useRef(0);
  const trackPageXRef  = useRef(0);
  const onChangeRef   = useRef(onChange);
  onChangeRef.current = onChange;

  const zone = energyZone(value);
  const clamp = (x: number) => Math.round(Math.max(0, Math.min(100, x)));

  const measureTrack = () => {
    trackRef.current?.measureInWindow((x, _y, width) => {
      trackPageXRef.current = x;
      trackWidthRef.current = width;
    });
  };

  const updateFromPageX = (pageX: number) => {
    if (trackWidthRef.current <= 0) return;
    onChangeRef.current(clamp(((pageX - trackPageXRef.current) / trackWidthRef.current) * 100));
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder:  () => true,
      onPanResponderGrant: (e) => { measureTrack(); updateFromPageX(e.nativeEvent.pageX); },
      onPanResponderMove:  (e) => { updateFromPageX(e.nativeEvent.pageX); },
    }),
  ).current;

  return (
    <View style={styles.meterWrap}>
      <Text style={[styles.meterValue, { color: zone.color }]}>{value}</Text>
      <Text style={[styles.meterValueLabel, { color: zone.color }]}>{zone.label}</Text>

      <View ref={trackRef} style={styles.meterTrackContainer} onLayout={measureTrack} {...panResponder.panHandlers}>
        <View style={styles.meterTrack}>
          <View style={[styles.meterFill, { width: `${value}%` as unknown as number, backgroundColor: zone.color }]} />
        </View>
        <View
          style={[
            styles.meterThumb,
            { left: `${value}%` as unknown as number, transform: [{ translateX: -12 }], borderColor: zone.color },
          ]}
        />
      </View>

      <View style={styles.meterEndLabels}>
        <Text style={styles.meterEndLabel}>Empty</Text>
        <Text style={styles.meterEndLabel}>Full</Text>
      </View>
      <Text style={styles.meterHint}>Slide to wherever feels honest right now. No right answer.</Text>
    </View>
  );
}

// ─── PostOnboardingChatScreen (Part Two) ──────────────────────────────────────

type Phase = 'question' | 'stat' | 'summary' | 'testimonial';

export default function PostOnboardingChatScreen({ navigation }: PostOnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();
  const professionInputRef = useRef<TextInput>(null);

  const authState = useAppSelector(s => s.auth);
  const userId = authState.pendingAuth?.user?.user_id ?? authState.user?.user_id ?? '';

  const [phase, setPhase] = useState<Phase>('question');
  const [stepIndex, setStepIndex] = useState(0);
  const step = STEP_ORDER[stepIndex];

  // phase cycles through 'stat'/'summary'/'testimonial' interstitials without
  // ever changing stepIndex — tag those distinctly so an abandon/back event
  // fired while looking at one of them isn't misreported as the question
  // that precedes it.
  const trackingStepName = phase === 'question' ? step : phase === 'stat' ? `${step}_stat` : phase;
  // Plain-English label for non-engineers reading PostHog charts — "Q3:
  // <the actual question text>" rather than a bare taxonomy key.
  const trackingStepLabel = phase === 'question' ? `Q${stepIndex + 1}: ${HEADLINES[step]}`
    : phase === 'stat' ? `Q${stepIndex + 1} stat: research interlude`
    : phase === 'summary' ? 'Summary reveal'
    : 'Member testimonial';
  const { stepCompleted, stepSkipped, backPressed } = useOnboardingStepTracking('part_two', trackingStepName, stepIndex, TOTAL_STEPS, trackingStepLabel, navigation);

  const [showContactPicker, setShowContactPicker] = useState(false);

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
        // Unconditional: phases rendered without this file's Animated.View
        // (e.g. ResearchStatScreen/TestimonialScreen below) detach the fade-in's
        // native animation node mid-flight, which reports finished:false (or
        // never calls back) — gating the reset on `finished` left
        // isTransitioning stuck true forever, silently no-op'ing every later
        // Continue/Back tap via the early-return at the top of this function.
        setIsTransitioning(false);
      });
    });
  }, [isTransitioning, contentOpacity, contentTranslateY]);

  const [professionText,  setProfessionText]  = useState('');
  const [selectedMood,    setSelectedMood]    = useState<string | null>(null);
  const [stateText,       setStateText]       = useState('');
  const [energyLevel,     setEnergyLevel]     = useState(50);
  const [selectedSleep,   setSelectedSleep]   = useState<string | null>(null);
  const [selectedHours,   setSelectedHours]   = useState<string | null>(null);
  const [supportSelected, setSupportSelected] = useState<string[]>([]);
  const [therapistName,   setTherapistName]   = useState('');
  const [therapistPhone,  setTherapistPhone]  = useState('');
  const [reachOutContact, setReachOutContact] = useState<ReachOutContact | null>(null);

  const toggleInSet = (list: string[], key: string) =>
    list.includes(key) ? list.filter(k => k !== key) : [...list, key];

  const canContinue = useMemo(() => {
    switch (step) {
      case 'sleep':        return !!selectedSleep;
      case 'hardestHours': return !!selectedHours;
      default: return true;
    }
  }, [step, selectedSleep, selectedHours]);

  // Each step's quote bubble echoes the previous step's answer back — see
  // module comment above.
  const quoteForStep = useMemo((): string => {
    switch (step) {
      case 'profession':
        return "I learn what your work looks like, so I know when to reach out and when to stay quiet. It's the only thing I use this for.";
      case 'state':
        return professionText.trim()
          ? `${professionText.trim()}. I'll keep that in mind. I won't guess how many days or hours that adds up to.`
          : "I learn what your work looks like, so I know when to reach out and when to stay quiet.";
      case 'energy': {
        const mood = stateText.trim() || selectedMood;
        return mood
          ? `${mood}. Thanks for telling me straight. I'll watch how that holds up across your week.`
          : "You don't have to bring me something to solve. Just arrive, tell me what's real.";
      }
      case 'sleep': {
        const zone = energyZone(energyLevel);
        return `You put your tank at ${energyLevel}, ${zone.label.toLowerCase()}. I'll watch how that moves across your week.`;
      }
      case 'hardestHours': {
        const sleepOpt = SLEEP_OPTIONS.find(o => o.key === selectedSleep);
        return sleepOpt
          ? `${sleepOpt.echo}. That's usually the first thing to go and the last thing people mention. I'll watch how it moves with the rest of your week.`
          : "Sleep is where I begin noticing your patterns.";
      }
      case 'supportCircle': {
        const hoursOpt = HARDEST_HOURS_OPTIONS.find(o => o.key === selectedHours);
        return hoursOpt
          ? `${hoursOpt.title}. I'll keep that in mind so I can reach out at the right time.`
          : "I'll keep that in mind so I can reach out at the right time.";
      }
      case 'reachOutContact':
        return "Here's something I want you to know from the start: I'm not trying to keep you here. When I'm not enough — and sometimes I won't be — I'll help you reach a real person who loves you.";
      default:
        return '';
    }
  }, [step, professionText, stateText, selectedMood, energyLevel, selectedSleep, selectedHours]);

  const goNeedHelp = useCallback(() => navigation.navigate('Help'), [navigation]);

  // Shared by both the "Continue" and "Skip" paths below (SKIPPABLE steps'
  // Skip button also calls this) — step_completed vs step_skipped is fired by
  // the caller, not here, so this stays neutral about which one happened.
  const goNext = useCallback(() => {
    if (STAT_AFTER_STEP[stepIndex]) {
      transition(() => setPhase('stat'));
      return;
    }
    if (stepIndex >= STEP_ORDER.length - 1) {
      transition(() => setPhase('summary'));
      return;
    }
    transition(() => setStepIndex(i => i + 1));
  }, [transition, stepIndex]);

  const continueFromStat = useCallback(() => {
    if (stepIndex >= STEP_ORDER.length - 1) {
      transition(() => setPhase('summary'));
      return;
    }
    transition(() => {
      setStepIndex(i => i + 1);
      setPhase('question');
    });
  }, [transition, stepIndex]);

  const continueFromSummary = useCallback(() => {
    transition(() => setPhase('testimonial'));
  }, [transition]);

  const handleBack = () => {
    backPressed();
    if (phase === 'testimonial') { transition(() => setPhase('summary')); return; }
    if (phase === 'summary')     { transition(() => setPhase('question')); return; }
    if (phase === 'stat')        { transition(() => setPhase('question')); return; }
    if (stepIndex === 0) { navigation.goBack(); return; }
    transition(() => setStepIndex(i => Math.max(0, i - 1)));
  };

  const handleProfessionContinue = () => {
    stepCompleted();
    const trimmed = professionText.trim();
    if (trimmed && userId) {
      intelligenceApi.runCadenceAnalysis(userId, trimmed).catch(() => {});
    }
    goNext();
  };

  const handleSkip = () => {
    stepSkipped();
    goNext();
  };

  const handleFinish = () => {
    stepCompleted();
    const trimmedProfession = professionText.trim();
    const finalState = stateText.trim() || selectedMood || '';
    const hardestHoursLabel = HARDEST_HOURS_OPTIONS.find(o => o.key === selectedHours)?.title ?? '';
    const supportCircle = supportSelected.map(key => SUPPORT_OPTIONS.find(o => o.key === key)?.label ?? key);

    if (userId) {
      accountApi.setup({
        meta_data: {
          // TODO: backend contract pending — reshape once real routes land.
          user_registration_stat: {
            user_profession:     trimmedProfession,
            user_current_state:  finalState,
            user_energy_level:   energyLevel,
            user_sleep_state:    selectedSleep ?? '',
            user_hardest_hours:  hardestHoursLabel,
            user_support_circle: supportCircle,
            ...(supportSelected.includes('therapist') ? {
              user_therapist_name:  therapistName.trim(),
              user_therapist_phone: therapistPhone.trim(),
            } : {}),
          },
          // Top-level (not part of the registration stat) so Reach Out can read it
          // directly — see saveReachOutContact in authSlice.
          ...(reachOutContact ? { reach_out_contact: reachOutContact } : {}),
        },
      }).catch(() => {});
    }

    // Stashed regardless of the request above — PostOnboardingWowScreen needs
    // the answers, not the submission outcome, to build its /v2/reviel/wow call.
    setOnboardingWizardData({
      profession:    trimmedProfession,
      currentState:  finalState,
      energyLevel,
      sleepState:    selectedSleep ?? '',
      hardestHours:  hardestHoursLabel,
      supportCircle,
      reachOutContact,
    });

    navigation.navigate('ReferralCode');
  };

  // ── Step bodies ──────────────────────────────────────────────────────────────

  const renderBody = () => {
    if (step === 'profession') {
      return (
        <View style={styles.fieldBlock}>
          <TextInput
            ref={professionInputRef}
            style={styles.underlineInput}
            placeholder="In your own words"
            placeholderTextColor={colors.muted}
            value={professionText}
            onChangeText={setProfessionText}
            returnKeyType="done"
          />
          <View style={styles.underline} />
          <Text style={styles.helperText}>This shapes how often I check in and when — nothing else.</Text>

          <Text style={styles.exampleLabel}>For example</Text>
          <View style={styles.chipGrid}>
            {PROFESSION_EXAMPLES.map(opt => (
              <TouchableOpacity
                key={opt}
                style={styles.chip}
                activeOpacity={0.7}
                onPress={() => {
                  if (opt === 'Something else') { setProfessionText(''); professionInputRef.current?.focus(); return; }
                  setProfessionText(opt);
                }}
              >
                <Text style={styles.chipText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      );
    }

    if (step === 'state') {
      return (
        <View style={styles.fieldBlock}>
          <Text style={styles.sectionLabel}>Choose how you are feeling</Text>
          <View style={styles.moodGrid}>
            {MOOD_OPTIONS.map(opt => (
              <MoodChip
                key={opt}
                label={opt}
                active={selectedMood === opt}
                onPress={() => { setSelectedMood(opt); setStateText(''); }}
              />
            ))}
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 22 }]}>Or tell me in your own words</Text>
          <TextInput
            style={styles.underlineInput}
            placeholder="There's no wrong answer here."
            placeholderTextColor={colors.muted}
            value={stateText}
            onChangeText={(t) => { setStateText(t); if (t) setSelectedMood(null); }}
            returnKeyType="done"
          />
          <View style={styles.underline} />
        </View>
      );
    }

    if (step === 'energy') {
      return (
        <View style={styles.fieldBlock}>
          <EnergyMeter value={energyLevel} onChange={setEnergyLevel} />
        </View>
      );
    }

    if (step === 'sleep') {
      return (
        <View style={styles.fieldBlock}>
          <View style={styles.cardGrid}>
            {SLEEP_OPTIONS.map(opt => (
              <CardOption
                key={opt.key}
                title={opt.title}
                subtitle={opt.subtitle}
                Icon={opt.Icon}
                active={selectedSleep === opt.key}
                onPress={() => setSelectedSleep(opt.key)}
              />
            ))}
          </View>
        </View>
      );
    }

    if (step === 'hardestHours') {
      return (
        <View style={styles.fieldBlock}>
          <View style={styles.cardGrid}>
            {HARDEST_HOURS_OPTIONS.map(opt => (
              <CardOption
                key={opt.key}
                title={opt.title}
                subtitle={opt.subtitle}
                Icon={opt.Icon}
                full={opt.full}
                active={selectedHours === opt.key}
                onPress={() => setSelectedHours(opt.key)}
              />
            ))}
          </View>
        </View>
      );
    }

    if (step === 'supportCircle') {
      return (
        <View style={styles.fieldBlock}>
          <View style={styles.listGroup}>
            {SUPPORT_OPTIONS.map(opt => (
              <ListOption
                key={opt.key}
                label={opt.label}
                Icon={opt.Icon}
                active={supportSelected.includes(opt.key)}
                onPress={() => setSupportSelected(prev => toggleInSet(prev, opt.key))}
              />
            ))}
          </View>

          {supportSelected.includes('therapist') && (
            <View style={styles.therapistBlock}>
              <Text style={styles.sectionLabel}>Tell me about your therapist</Text>
              <TextInput
                style={styles.underlineInput}
                placeholder="Therapist's name"
                placeholderTextColor={colors.muted}
                value={therapistName}
                onChangeText={setTherapistName}
                returnKeyType="next"
              />
              <View style={styles.underline} />
              <TextInput
                style={styles.underlineInput}
                placeholder="Phone number"
                placeholderTextColor={colors.muted}
                value={therapistPhone}
                onChangeText={setTherapistPhone}
                keyboardType="phone-pad"
                returnKeyType="done"
              />
              <View style={styles.underline} />
            </View>
          )}
        </View>
      );
    }

    // step === 'reachOutContact'
    return (
      <View style={styles.fieldBlock}>
        <TouchableOpacity
          style={styles.contactBtn}
          onPress={() => setShowContactPicker(true)}
          activeOpacity={0.75}
        >
          {reachOutContact
            ? <UserCircle size={20} color={colors.frostText} weight="regular" />
            : <UserPlus size={20} color={colors.frostText} weight="regular" />}
          <View style={styles.contactBtnBody}>
            <Text style={[styles.contactBtnText, reachOutContact && styles.contactBtnTextFilled]}>
              {reachOutContact ? reachOutContact.name : 'Pick from contacts'}
            </Text>
            {!!reachOutContact?.phone && (
              <Text style={styles.contactBtnPhone}>{reachOutContact.phone}</Text>
            )}
          </View>
          {reachOutContact
            ? <CheckCircle size={20} color={colors.sea} weight="fill" />
            : <CaretRight size={16} color={colors.frostText} weight="regular" />}
        </TouchableOpacity>

        {reachOutContact && (
          <TouchableOpacity onPress={() => setReachOutContact(null)} activeOpacity={0.7}>
            <Text style={styles.contactClear}>Remove</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.helperText}>
          Only you can see this. You can change it any time from Reach Out.
        </Text>
      </View>
    );
  };

  const isLastStep = step === 'reachOutContact';

  // ── Render ───────────────────────────────────────────────────────────────────

  if (showContactPicker) {
    return (
      <View style={styles.container}>
        <View style={styles.overlay} pointerEvents="none" />
        <View style={{ flex: 1, paddingTop: insets.top + 10 }}>
          <ContactPicker
            title="Your person"
            onCancel={() => setShowContactPicker(false)}
            onSelect={(contact) => { setReachOutContact(contact); setShowContactPicker(false); }}
          />
        </View>
      </View>
    );
  }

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
        eyebrow="FOUR MONTHS IN"
        primary={{
          quote: "It asked how the handover had gone. I never told it about the handover. It had worked out that Tuesdays were where my week broke.",
          name: 'Daniel, 41',
          role: 'Shift supervisor',
        }}
        secondary={{
          quote: "I'd stopped being the person anyone checks on. Reviel noticed before I did.",
          name: 'Priya, 29',
          role: 'three months with Reviel',
        }}
        onContinue={handleFinish}
        onBack={handleBack}
        onNeedHelp={goNeedHelp}
      />
    );
  }

  if (phase === 'summary') {
    return (
      <View style={styles.container}>
        <View style={styles.overlay} pointerEvents="none" />
        <View style={{ flex: 1, paddingTop: insets.top + 16 }}>
          <View style={[styles.header, { paddingTop: 0 }]}>
            <TouchableOpacity onPress={handleBack} hitSlop={12} style={styles.backBtn}>
              <CaretLeft size={24} color={colors.paper} weight="regular" />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <QuoteBubble text="I have what I need to begin." />
            <Text style={styles.summaryEyebrow}>HERE'S WHAT I'LL BE WATCHING FOR</Text>
            <Text style={styles.summaryBullet}>• The hours that take the most from you, and the ones where you come back.</Text>
            <Text style={styles.summaryBullet}>• The weeks that build on you before you notice them building.</Text>
            <Text style={styles.summaryBullet}>• The point where you stop reaching out, so I can reach first.</Text>
            <Text style={styles.summaryFooter}>
              I won't have all of it at once. Patterns take a few weeks to show themselves. But I'll start today.
            </Text>
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
            <TouchableOpacity style={styles.primaryBtn} onPress={continueFromSummary} activeOpacity={0.85}>
              <Text style={styles.primaryBtnText}>Continue</Text>
            </TouchableOpacity>
            <NeedHelpButton onPress={goNeedHelp} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <KeyboardAvoidingView style={styles.kav} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <TouchableOpacity onPress={handleBack} hitSlop={12} style={styles.backBtn}>
            <CaretLeft size={24} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <View style={styles.dashRow}>
            {STEP_ORDER.map((_, i) => (
              <View key={i} style={[styles.dash, i === stepIndex && styles.dashActive]} />
            ))}
          </View>
          {SKIPPABLE.has(step) && (
            <TouchableOpacity onPress={isLastStep ? handleFinish : handleSkip} disabled={isTransitioning} hitSlop={12}>
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.stepLabel}>PART TWO · {stepIndex + 1} OF {TOTAL_STEPS}</Text>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ opacity: contentOpacity, transform: [{ translateY: contentTranslateY }] }}>
            <QuoteBubble text={quoteForStep} />
            <View style={styles.headlineCard}>
              <View style={styles.speakerRow}>
                <View style={styles.speakerDot} />
                <Text style={styles.speakerLabel}>Reviel</Text>
              </View>
              <Text style={styles.headline}>{HEADLINES[step]}</Text>
            </View>
            {renderBody()}
          </Animated.View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
          <TouchableOpacity
            style={[styles.primaryBtn, (!canContinue || isTransitioning) && styles.primaryBtnDisabled]}
            onPress={isLastStep ? handleFinish : (step === 'profession' ? handleProfessionContinue : () => { stepCompleted(); goNext(); })}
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

  // Header
  header: {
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
  skipText: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.frostText,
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
    marginBottom: 22,
  },
  quoteText: {
    fontFamily: CanelaText.RegularItalic,
    fontSize: 14,
    lineHeight: 21,
    color: colors.cloud,
  },

  headlineCard: {
    borderWidth: 0.5,
    borderColor: CARD_B,
    borderRadius: 8,
    padding: 16,
    marginBottom: 22,
  },
  speakerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 10,
  },
  speakerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.frostText,
  },
  speakerLabel: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.frostText,
  },
  headline: {
    fontFamily: CanelaText.Medium,
    fontSize: 28,
    color: colors.paper,
    lineHeight: 34,
    letterSpacing: -0.3,
  },

  fieldBlock: { gap: 4 },

  sectionLabel: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    marginBottom: 10,
  },

  // Underline input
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

  exampleLabel: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    marginTop: 24,
    marginBottom: 12,
  },

  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  chipText: { color: colors.paper, fontFamily: Archivo.Regular, fontSize: 14 },

  // Shared "active" look for selectable cards/chips/rows below
  optionCardActive: { borderColor: colors.sea, backgroundColor: 'rgba(72,124,158,0.22)' },
  optionTextActive: { fontFamily: Archivo.SemiBold },

  // Mood chips (state step)
  moodGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  moodChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  moodChipText: { color: colors.paper, fontFamily: Archivo.Regular, fontSize: 14 },

  // 2-column card grid (sleep, hardestHours)
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  cardOption: {
    width: '47%',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: CARD_B,
    backgroundColor: CARD,
    gap: 6,
  },
  cardOptionFull: { width: '100%' },
  cardOptionTitle: { fontFamily: Archivo.SemiBold, fontSize: 15, color: colors.paper, marginTop: 2 },
  cardOptionSubtitle: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },

  // List rows (supportCircle)
  listGroup: { gap: 10, marginTop: 6 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  listRowLabel: { flex: 1, fontFamily: Archivo.Regular, fontSize: 15, color: colors.paper },
  listCheckbox: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  listCheckboxActive: { backgroundColor: colors.paper, borderColor: colors.paper },

  therapistBlock: { marginTop: 22, gap: 4 },

  // Energy meter
  meterWrap: { alignItems: 'center', paddingVertical: 10 },
  meterValue: { fontFamily: CanelaText.Bold, fontSize: 48, lineHeight: 54 },
  meterValueLabel: { fontFamily: Archivo.SemiBold, fontSize: 14, marginBottom: 28 },
  meterTrackContainer: { width: '100%', height: 32, justifyContent: 'center' },
  meterTrack: { height: 6, borderRadius: 3, backgroundColor: CARD_B, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 3 },
  meterThumb: {
    position: 'absolute', width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.paper, borderWidth: 3,
  },
  meterEndLabels: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 6 },
  meterEndLabel: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },
  meterHint: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, fontStyle: 'italic', marginTop: 18, textAlign: 'center' },

  // Reach-out contact
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: CARD_B,
    backgroundColor: CARD,
    marginTop: 6,
  },
  contactBtnBody: { flex: 1 },
  contactBtnText: { fontFamily: Archivo.Regular, fontSize: 15, color: colors.frostText },
  contactBtnTextFilled: { color: colors.paper, fontFamily: Archivo.SemiBold },
  contactBtnPhone: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, marginTop: 2 },
  contactClear: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.notificationDanger, marginTop: 10 },

  // Closing summary screen
  summaryEyebrow: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.6,
    color: colors.frostText,
    marginTop: 8,
    marginBottom: 16,
  },
  summaryBullet: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors.paper,
    marginBottom: 12,
  },
  summaryFooter: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.frostText,
    marginTop: 16,
  },

  // Footer
  footer: { paddingHorizontal: 22, paddingTop: 14, gap: 14 },
  primaryBtn: {
    backgroundColor: colors.paper,
    borderRadius: 26,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: { backgroundColor: colors.frost },
  primaryBtnText: { fontFamily: Archivo.Bold, fontSize: 15, color: colors.ink },
});

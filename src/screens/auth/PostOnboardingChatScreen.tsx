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
  ActivityIndicator,
  PanResponder,
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CaretLeft, UserCircle, UserPlus, CheckCircle as CheckCircleIcon, CaretRight,
  Briefcase, Users, Heart, Heartbeat, CurrencyDollar,
  Sun, Minus, Cloud, WarningCircle,
  SunHorizon, Moon, Star, Recycle,
  User, House, Clock, Check,
  type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import { useAppSelector } from '../../hooks/useAppSelector';
import { accountApi, notificationsApi } from '../../api/account';
import ContactPicker from '../../components/ContactPicker';
import type { ReachOutContact } from '../../types/api';
import { intelligenceApi } from '../../api/intelligence';
import type { PostOnboardingChatScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';
import { getEnergyColor } from '../../constants/accentColors';

type IconComp = React.FC<PhosphorIconProps>;

// ─── Step config ────────────────────────────────────────────────────────────

type Step =
  | 'name'
  | 'profession'
  | 'state'
  | 'energy'
  | 'sleep'
  | 'heaviest'
  | 'hardestHours'
  | 'supportCircle'
  | 'reachOutContact';

const STEP_ORDER: Step[] = [
  'name', 'profession', 'state', 'energy', 'sleep', 'heaviest', 'hardestHours',
  'supportCircle', 'reachOutContact',
];
const TOTAL_STEPS = STEP_ORDER.length;

const QUOTES: Record<Step, string> = {
  name: "I'll speak to you like a person, by name, not like an app. Let's start there.",
  profession: "I learn how your work runs, so my check-ins land at the right times, and stay quiet at the wrong ones. It's the only thing I use this for.",
  state: "You don't have to bring me something to solve. Just arrive, tell me what's real, and I'll help you find your footing.",
  energy: "Knowing where you're starting helps me notice when you're running low before you have to say so.",
  sleep: "Little by little, I start to see your patterns. The hours that take the most from you, and the ones where you come back to yourself. Sleep is where I begin.",
  heaviest: "When I know what's sitting heaviest on you, I can meet you where it actually hurts, not somewhere general.",
  hardestHours: "Once I learn your timing, I can reach for you before the hard part, not just after it's already here.",
  supportCircle: "Here's something I want you to know from the start: I'm not trying to keep you here. When I'm not enough and sometimes I won't be I'll help you reach a real person who loves you. I've done my job when you need me less.",
  reachOutContact: "Let's make that easy now, while things are calm. Pick one person, and when the hard moment comes I'll already know who to help you reach  no scrolling, no deciding.",
};

const HEADLINES: Record<Step, string> = {
  name: 'What should I call you?',
  profession: 'What do you spend your days doing? Tell me in your own words.',
  state: 'How are you, really — right now?',
  energy: 'How full is your tank right now?',
  sleep: 'How did you sleep last night?',
  heaviest: "What's sitting heaviest on you right now? Choose anything that fits.",
  hardestHours: 'When are your days usually hardest?',
  supportCircle: "Who's someone you'd want in your corner? You can always add more later.",
  reachOutContact: 'Who should I help you reach when it gets heavy?',
};

const SKIPPABLE = new Set<Step>(['profession', 'state', 'energy', 'sleep', 'heaviest', 'hardestHours', 'supportCircle', 'reachOutContact']);

const PROFESSION_EXAMPLES = ['Night-shift nurse', 'Software engineer', 'Server', 'Family caregiver', 'Something else'];
const MOOD_OPTIONS = ['Overwhelmed', 'Anxious', 'Tired', 'Numb', 'Okay', 'Good'];

const SLEEP_OPTIONS: { key: string; title: string; subtitle: string; Icon: IconComp }[] = [
  { key: 'well',   title: 'Well',   subtitle: 'I Woke up rested',       Icon: Sun },
  { key: 'okay',   title: 'Okay',   subtitle: 'I slept, but not deeply', Icon: Minus },
  { key: 'poor',   title: 'Poor',   subtitle: 'Broken, restless',        Icon: Cloud },
  { key: 'barely', title: 'Barely', subtitle: 'Hardly at all',           Icon: WarningCircle },
];

const HEAVIEST_OPTIONS: { key: string; label: string; Icon: IconComp }[] = [
  { key: 'work',         label: 'Work',         Icon: Briefcase },
  { key: 'caregiving',   label: 'Caregiving',   Icon: Users },
  { key: 'health',       label: 'Health',       Icon: Heartbeat },
  { key: 'relationship', label: 'Relationship', Icon: Heart },
  { key: 'money',        label: 'Money',        Icon: CurrencyDollar },
];

const HARDEST_HOURS_OPTIONS: { key: string; title: string; subtitle: string; Icon: IconComp; full?: boolean }[] = [
  { key: 'early_morning', title: 'Early morning', subtitle: 'Before 9am',    Icon: SunHorizon },
  { key: 'midday',        title: 'Midday',        subtitle: '11am - 2pm',    Icon: Sun },
  { key: 'evening',       title: 'Evening',       subtitle: 'After 6pm',     Icon: Moon },
  { key: 'overnight',     title: 'Overnight',     subtitle: 'After midnight', Icon: Star },
  { key: 'varies',        title: 'It Varies',     subtitle: 'Different each day', Icon: Recycle, full: true },
];

const SUPPORT_OPTIONS: { key: string; label: string; Icon: IconComp }[] = [
  { key: 'friend',    label: 'A friend',              Icon: User },
  { key: 'partner',   label: 'My Partner',            Icon: Heart },
  { key: 'family',    label: 'A family member',       Icon: House },
  { key: 'chaplain',  label: 'A chaplain or faith leader', Icon: Star },
  { key: 'therapist', label: 'A therapist',           Icon: Heartbeat },
];

// ─── Shared atoms ─────────────────────────────────────────────────────────────

function QuoteBubble({ text }: { text: string }) {
  return (
    <View style={styles.quoteBubble}>
      <Text style={styles.quoteText}>&ldquo;{text}&rdquo;</Text>
    </View>
  );
}

// ─── Energy meter ─────────────────────────────────────────────────────────────

function energyZone(value: number) {
  const color = getEnergyColor(value);
  const label = value <= 33 ? 'Running on empty' : value <= 66 ? 'Getting by' : 'Fully Charged';
  return { color, label };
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
    </View>
  );
}

// ─── PostOnboardingChatScreen ──────────────────────────────────────────────────
// This is the original, detailed onboarding interview (name, profession,
// current state, energy, sleep, heaviest weight, hardest hours, support
// circle, reach-out contact). It now runs AFTER the shorter reflective
// pre-onboarding flow in OnboardingChatScreen.tsx, hence "post".

export default function PostOnboardingChatScreen({ navigation }: PostOnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();
  const professionInputRef = useRef<TextInput>(null);

  const authState = useAppSelector(s => s.auth);
  const userId = authState.pendingAuth?.user?.user_id ?? authState.user?.user_id ?? '';

  const [stepIndex, setStepIndex] = useState(0);
  const step = STEP_ORDER[stepIndex];
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step transitions fade+drift the question out, swap its content while
  // invisible, then fade+drift it back in — a deliberately unhurried
  // disappear/appear instead of an instant cut, to keep the pacing calm.
  const [isTransitioning, setIsTransitioning] = useState(false);
  const contentOpacity    = useRef(new Animated.Value(1)).current;
  const contentTranslateY = useRef(new Animated.Value(0)).current;

  const transitionStep = useCallback((updater: (i: number) => number) => {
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
      setStepIndex(updater);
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

  const [name,            setName]            = useState('');
  const [professionText,  setProfessionText]  = useState('');
  const [selectedMood,    setSelectedMood]    = useState<string | null>(null);
  const [stateText,       setStateText]       = useState('');
  const [energyLevel,     setEnergyLevel]     = useState(50);
  const [selectedSleep,   setSelectedSleep]   = useState<string | null>(null);
  const [heaviestSelected, setHeaviestSelected] = useState<string[]>([]);
  const [heaviestNote,    setHeaviestNote]    = useState('');
  const [selectedHours,   setSelectedHours]   = useState<string | null>(null);
  const [supportSelected, setSupportSelected] = useState<string[]>([]);
  const [reachOutContact, setReachOutContact] = useState<ReachOutContact | null>(null);
  const [showContactPicker, setShowContactPicker] = useState(false);

  const toggleInSet = (list: string[], key: string) =>
    list.includes(key) ? list.filter(k => k !== key) : [...list, key];

  const canContinue = useMemo(() => {
    switch (step) {
      case 'name':      return name.trim().length > 0;
      case 'profession': return true;
      case 'state':      return true;
      case 'energy':     return true;
      case 'sleep':      return !!selectedSleep;
      case 'heaviest':   return true;
      case 'hardestHours': return !!selectedHours;
      case 'supportCircle': return true;
      default: return true;
    }
  }, [step, name, selectedSleep, selectedHours]);

  const goNext = useCallback(() => {
    transitionStep(i => Math.min(i + 1, STEP_ORDER.length - 1));
  }, [transitionStep]);

  const handleBack = () => {
    if (stepIndex === 0) { navigation.goBack(); return; }
    transitionStep(i => Math.max(0, i - 1));
  };

  const handleProfessionContinue = () => {
    const trimmed = professionText.trim();
    if (trimmed && userId) {
      intelligenceApi.runCadenceAnalysis(userId, trimmed).catch(() => {});
    }
    goNext();
  };

  const handleSkip = () => {
    goNext();
  };

  const handleBegin = () => {
    setIsSubmitting(true);
    const finalState = stateText.trim() || selectedMood || '';
    const heaviestOn = heaviestSelected.map(key => HEAVIEST_OPTIONS.find(o => o.key === key)?.label ?? key);
    const hardestHoursLabel = HARDEST_HOURS_OPTIONS.find(o => o.key === selectedHours)?.title ?? '';
    const supportCircle = supportSelected.map(key => SUPPORT_OPTIONS.find(o => o.key === key)?.label ?? key);

    accountApi.setup({
      meta_data: {
        user_registration_stat: {
          user_preferred_name: name.trim(),
          user_profession:     professionText.trim(),
          user_current_state:  finalState,
          user_energy_level:   energyLevel,
          user_sleep_state:    selectedSleep ?? '',
          user_heaviest_on:    heaviestOn,
          user_heaviest_note:  heaviestNote.trim(),
          user_hardest_hours:  hardestHoursLabel,
          user_support_circle: supportCircle,
        },
        // Top-level (not part of the registration stat) so Reach Out can read it
        // directly — see saveReachOutContact in authSlice.
        ...(reachOutContact ? { reach_out_contact: reachOutContact } : {}),
      },
    })
      .then(() => notificationsApi.trigger('onboarding_complete').catch(() => {}))
      .catch(() => {});

    navigation.navigate('OnboardingLoading', {
      preferredName: name.trim(),
      profession:    professionText.trim(),
      currentState:  finalState,
      energyLevel,
      sleepState:    selectedSleep ?? '',
      heaviestOn,
      hardestHours:  hardestHoursLabel,
      supportCircle,
    });
  };

  // ── Step bodies ──────────────────────────────────────────────────────────────

  const renderBody = () => {
    if (step === 'name') {
      return (
        <View style={styles.fieldBlock}>
          <TextInput
            style={styles.underlineInput}
            placeholder="Your name"
            placeholderTextColor={colors.muted}
            value={name}
            onChangeText={setName}
            returnKeyType="done"
            onSubmitEditing={() => canContinue && goNext()}
          />
          <View style={styles.underline} />
          <Text style={styles.helperText}>This is the name I'll use when it's just us.</Text>
        </View>
      );
    }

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
            {MOOD_OPTIONS.map(opt => {
              const active = selectedMood === opt;
              return (
                <TouchableOpacity
                  key={opt}
                  style={[styles.moodCard, active && styles.optionCardActive]}
                  activeOpacity={0.75}
                  onPress={() => { setSelectedMood(opt); setStateText(''); }}
                >
                  <Text style={[styles.moodCardText, active && styles.optionTextActive]}>{opt}</Text>
                </TouchableOpacity>
              );
            })}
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
            {SLEEP_OPTIONS.map(opt => {
              const active = selectedSleep === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.sleepCard, active && styles.optionCardActive]}
                  activeOpacity={0.8}
                  onPress={() => setSelectedSleep(opt.key)}
                >
                  <opt.Icon size={22} color={active ? colors.paper : colors.cloud} weight="light" />
                  <Text style={[styles.cardTitle, active && styles.optionTextActive]}>{opt.title}</Text>
                  <Text style={styles.cardSubtitle}>{opt.subtitle}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      );
    }

    if (step === 'heaviest') {
      return (
        <View style={styles.fieldBlock}>
          <View style={styles.listGroup}>
            {HEAVIEST_OPTIONS.map(opt => {
              const active = heaviestSelected.includes(opt.key);
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.listRow, active && styles.optionCardActive]}
                  activeOpacity={0.75}
                  onPress={() => setHeaviestSelected(prev => toggleInSet(prev, opt.key))}
                >
                  <opt.Icon size={19} color={colors.paper} weight="regular" style={styles.listRowIcon} />
                  <Text style={styles.listRowLabel}>{opt.label}</Text>
                  <View style={[styles.checkbox, active && styles.checkboxActive]}>
                    {active && <Check size={14} color={colors.sea} weight="bold" />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 22 }]}>Say more, if you want to</Text>
          <TextInput
            style={styles.underlineInput}
            placeholder="Whatever comes to mind is enough."
            placeholderTextColor={colors.muted}
            value={heaviestNote}
            onChangeText={setHeaviestNote}
            multiline
            returnKeyType="done"
          />
          <View style={styles.underline} />
          <Text style={styles.helperText}>You don't have to have the words for it.</Text>
        </View>
      );
    }

    if (step === 'hardestHours') {
      return (
        <View style={styles.fieldBlock}>
          <View style={styles.cardGrid}>
            {HARDEST_HOURS_OPTIONS.map(opt => {
              const active = selectedHours === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.hourCard, opt.full && styles.hourCardFull, active && styles.optionCardActive]}
                  activeOpacity={0.8}
                  onPress={() => setSelectedHours(opt.key)}
                >
                  <opt.Icon size={22} color={active ? colors.paper : colors.cloud} weight="light" />
                  <Text style={[styles.cardTitle, active && styles.optionTextActive]}>{opt.title}</Text>
                  <Text style={styles.cardSubtitle}>{opt.subtitle}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      );
    }

    if (step === 'supportCircle') {
      return (
        <View style={styles.fieldBlock}>
          <View style={styles.listGroup}>
            {SUPPORT_OPTIONS.map(opt => {
              const active = supportSelected.includes(opt.key);
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.listRow, active && styles.optionCardActive]}
                  activeOpacity={0.75}
                  onPress={() => setSupportSelected(prev => toggleInSet(prev, opt.key))}
                >
                  <opt.Icon size={20} color={colors.paper} weight="regular" />
                  <Text style={[styles.listRowLabel, { marginLeft: 12 }]}>{opt.label}</Text>
                  <View style={[styles.radio, active && styles.radioActive]}>
                    {active && <View style={styles.radioDot} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      );
    }

    if (step === 'reachOutContact') {
      return (
        <View style={styles.fieldBlock}>
          <TouchableOpacity
            style={styles.contactBtn}
            onPress={() => setShowContactPicker(true)}
            activeOpacity={0.75}
          >
            {reachOutContact ? (
              <UserCircle size={20} color={colors.cloud} weight="regular" />
            ) : (
              <UserPlus size={20} color={colors.cloud} weight="regular" />
            )}
            <View style={styles.contactBtnBody}>
              <Text style={[styles.contactBtnText, reachOutContact && styles.contactBtnTextFilled]}>
                {reachOutContact ? reachOutContact.name : 'Pick from contacts'}
              </Text>
              {!!reachOutContact?.phone && (
                <Text style={styles.contactBtnPhone}>{reachOutContact.phone}</Text>
              )}
            </View>
            {reachOutContact
              ? <CheckCircleIcon size={20} color={colors.success} weight="fill" />
              : <CaretRight size={16} color={colors.frostText} weight="bold" />}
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
    }

    return null;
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

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <KeyboardAvoidingView style={styles.kav} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <TouchableOpacity onPress={handleBack} hitSlop={12} style={styles.backBtn}>
            <CaretLeft size={24} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.logo}>Reviel</Text>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>{stepIndex + 1} of {TOTAL_STEPS}</Text>
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ opacity: contentOpacity, transform: [{ translateY: contentTranslateY }] }}>
            <QuoteBubble text={QUOTES[step]} />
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
          {isLastStep ? (
            <TouchableOpacity
              style={[styles.primaryBtn, isSubmitting && { opacity: 0.6 }]}
              onPress={handleBegin}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              {isSubmitting
                ? <ActivityIndicator color={colors.sea} />
                : <Text style={styles.primaryBtnText}>Continue</Text>}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.primaryBtn, (!canContinue || isTransitioning) && styles.primaryBtnDisabled]}
              onPress={step === 'profession' ? handleProfessionContinue : goNext}
              disabled={!canContinue || isTransitioning}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>Continue</Text>
            </TouchableOpacity>
          )}
          {SKIPPABLE.has(step) && (
            <TouchableOpacity
              onPress={isLastStep ? handleBegin : handleSkip}
              disabled={isTransitioning}
              activeOpacity={0.7}
              style={styles.skipBtn}
            >
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          )}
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backBtn: { width: 30 },
  logo: {
    fontFamily: CanelaText.BoldItalic,
    fontSize: 22,
    color: colors.paper,
  },
  stepPill: {
    backgroundColor: colors.frost,
    borderRadius: 100,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  stepPillText: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 12 },

  // Scroll body
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 24 },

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

  // ── Reach Out contact step ──
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: CARD,
    borderWidth: 0.5,
    borderColor: CARD_B,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 12,
  },
  contactBtnBody: { flex: 1, gap: 2 },
  contactBtnText: { fontFamily: Archivo.Regular, fontSize: 15, color: colors.frostText },
  contactBtnTextFilled: { color: colors.paper, fontFamily: Archivo.SemiBold },
  contactBtnPhone: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText },
  contactClear: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    textDecorationLine: 'underline',
    marginBottom: 12,
  },

  exampleLabel: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    marginTop: 24,
    marginBottom: 12,
  },
  sectionLabel: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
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

  // Mood grid (2-col)
  moodGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moodCard: {
    width: '47%',
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: CARD,
    alignItems: 'center',
  },
  moodCardText: { color: colors.paper, fontFamily: Archivo.Regular, fontSize: 15 },

  optionCardActive: {
    backgroundColor: 'rgba(255,255,255,0.20)',
    borderColor: colors.paper,
  },
  optionTextActive: { color: colors.paper, fontFamily: Archivo.Bold },

  // Energy meter
  meterWrap: { gap: 6, paddingVertical: 8 },
  meterValue: { fontFamily: Archivo.Bold, fontSize: 52, lineHeight: 58, textAlign: 'center' },
  meterValueLabel: { fontFamily: Archivo.Regular, fontSize: 14, textAlign: 'center', marginBottom: 20 },
  meterTrackContainer: { height: 44, justifyContent: 'center' },
  meterTrack: { height: 4, backgroundColor: colors.glassBorder, borderRadius: 2 },
  meterFill: { height: '100%', borderRadius: 2 },
  meterThumb: {
    position: 'absolute',
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.paper,
    borderWidth: 3,
    top: '50%', marginTop: -12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
  },
  meterEndLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  meterEndLabel: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText },

  // Card grid (sleep / hardest hours)
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sleepCard: {
    width: '48.5%',
    padding: 16,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
    gap: 10,
  },
  hourCard: {
    width: '48.5%',
    padding: 16,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
    gap: 10,
  },
  hourCardFull: { width: '100%' },
  cardTitle: { fontFamily: CanelaText.Medium, fontSize: 16, color: colors.paper },
  cardSubtitle: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },

  // Checkbox / radio list rows
  listGroup: { gap: 9 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
  },
  listRowIcon: { marginRight: 12 },
  listRowLabel: { flex: 1, color: colors.paper, fontFamily: Archivo.Regular, fontSize: 15 },
  checkbox: {
    width: 22, height: 22, borderRadius: 5,
    borderWidth: 1, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxActive: { backgroundColor: colors.paper, borderColor: colors.paper },
  radio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  radioActive: { borderColor: colors.paper },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.paper },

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
  skipBtn: { alignItems: 'center' },
  skipText: { color: colors.frostText, fontFamily: Archivo.Regular, fontSize: 14 },
});

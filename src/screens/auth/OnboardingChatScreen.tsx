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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppSelector } from '../../hooks/useAppSelector';
import { accountApi, notificationsApi } from '../../api/account';
import ContactPicker from '../../components/ContactPicker';
import type { ReachOutContact } from '../../types/api';
import { intelligenceApi } from '../../api/intelligence';
import type { OnboardingChatScreenProps } from '../../types/navigation';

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
  name: "I'll speak to you like a person, by name — not like an app. Let's start there.",
  profession: "I learn how your work runs, so my check-ins land at the right times — and stay quiet at the wrong ones. It's the only thing I use this for.",
  state: "You don't have to bring me something to solve. Just arrive, tell me what's real, and we'll find your footing together.",
  energy: "Knowing where you're starting helps me notice when you're running low — before you have to say so.",
  sleep: "Little by little, I start to see your patterns — the hours that take the most from you, and the ones where you come back to yourself. Sleep is where I begin.",
  heaviest: "When I know what's sitting heaviest on you, I can meet you where it actually hurts — not somewhere general.",
  hardestHours: "Once I learn your timing, I can reach for you before the hard part — not just after it's already here.",
  supportCircle: "Here's something I want you to know from the start: I'm not trying to keep you here. When I'm not enough — and sometimes I won't be — I'll help you reach a real person who loves you. I've done my job when you need me less.",
  reachOutContact: "Let's make that easy now, while things are calm. Pick one person, and when the hard moment comes I'll already know who to help you reach — no scrolling, no deciding.",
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

const SLEEP_OPTIONS: { key: string; title: string; subtitle: string; icon: string }[] = [
  { key: 'well',   title: 'Well',   subtitle: 'I Woke up rested',       icon: 'bed-outline' },
  { key: 'okay',   title: 'Okay',   subtitle: 'I slept, but not deeply', icon: 'thumbs-up-outline' },
  { key: 'poor',   title: 'Poor',   subtitle: 'Broken, restless',        icon: 'thumbs-down-outline' },
  { key: 'barely', title: 'Barely', subtitle: 'Hardly at all',           icon: 'alert-circle-outline' },
];

const HEAVIEST_OPTIONS: { key: string; label: string; icon: string }[] = [
  { key: 'work',         label: 'Work',         icon: 'briefcase-outline' },
  { key: 'caregiving',   label: 'Caregiving',   icon: 'people-outline' },
  { key: 'health',       label: 'Health',       icon: 'medkit-outline' },
  { key: 'relationship', label: 'Relationship', icon: 'heart-outline' },
  { key: 'money',        label: 'Money',        icon: 'card-outline' },
];

const HARDEST_HOURS_OPTIONS: { key: string; title: string; subtitle: string; icon: string; full?: boolean }[] = [
  { key: 'early_morning', title: 'Early morning', subtitle: 'Before 9am',    icon: 'partly-sunny-outline' },
  { key: 'midday',        title: 'Midday',        subtitle: '11am - 2pm',    icon: 'sunny-outline' },
  { key: 'evening',       title: 'Evening',       subtitle: 'After 6pm',     icon: 'cloud-outline' },
  { key: 'overnight',     title: 'Overnight',     subtitle: 'After midnight', icon: 'moon-outline' },
  { key: 'varies',        title: 'It Varies',     subtitle: 'Different each day', icon: 'help-circle-outline', full: true },
];

const SUPPORT_OPTIONS: { key: string; label: string; icon: string; family: 'ion' | 'mci' }[] = [
  { key: 'friend',    label: 'A friend',              icon: 'person-outline',  family: 'ion' },
  { key: 'partner',   label: 'My Partner',             icon: 'people-outline',  family: 'ion' },
  { key: 'family',    label: 'A family member',        icon: 'home-outline',    family: 'ion' },
  { key: 'chaplain',  label: 'A chaplain or faith leader', icon: 'church',      family: 'mci' },
  { key: 'therapist', label: 'A therapist',            icon: 'stethoscope',     family: 'mci' },
];

// ─── Shared atoms ─────────────────────────────────────────────────────────────

function QuoteBubble({ text }: { text: string }) {
  return (
    <View style={styles.quoteBubble}>
      <Text style={styles.quoteText}>&ldquo;{text}&rdquo;</Text>
    </View>
  );
}

function OptionIcon({ family, name, color, size = 20 }: { family: 'ion' | 'mci'; name: string; color: string; size?: number }) {
  return family === 'mci'
    ? <MaterialCommunityIcons name={name as any} size={size} color={color} />
    : <Ionicons name={name as any} size={size} color={color} />;
}

// ─── Energy meter ─────────────────────────────────────────────────────────────

function energyZone(value: number) {
  if (value <= 33) return { color: '#ff6b6b', label: 'Running on empty' };
  if (value <= 66) return { color: '#f2b84b', label: 'Getting by' };
  return { color: '#5fe08c', label: 'Fully Charged' };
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

// ─── OnboardingChatScreen ─────────────────────────────────────────────────────

export default function OnboardingChatScreen({ navigation }: OnboardingChatScreenProps) {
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
            placeholderTextColor="rgba(255,255,255,0.4)"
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
            placeholderTextColor="rgba(255,255,255,0.4)"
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
            placeholderTextColor="rgba(255,255,255,0.4)"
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
                  <Ionicons name={opt.icon as any} size={22} color={active ? '#ffffff' : 'rgba(255,255,255,0.75)'} />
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
                  <Ionicons name={opt.icon as any} size={19} color="rgba(255,255,255,0.8)" style={styles.listRowIcon} />
                  <Text style={styles.listRowLabel}>{opt.label}</Text>
                  <View style={[styles.checkbox, active && styles.checkboxActive]}>
                    {active && <Ionicons name="checkmark" size={14} color="#1b3f6a" />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 22 }]}>Say more, if you want to</Text>
          <TextInput
            style={styles.underlineInput}
            placeholder="Whatever comes to mind is enough."
            placeholderTextColor="rgba(255,255,255,0.4)"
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
                  <Ionicons name={opt.icon as any} size={22} color={active ? '#ffffff' : 'rgba(255,255,255,0.75)'} />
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
                  <OptionIcon family={opt.family} name={opt.icon} color="rgba(255,255,255,0.8)" />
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
            <Ionicons
              name={reachOutContact ? 'person-circle-outline' : 'person-add-outline'}
              size={20}
              color="rgba(255,255,255,0.6)"
            />
            <View style={styles.contactBtnBody}>
              <Text style={[styles.contactBtnText, reachOutContact && styles.contactBtnTextFilled]}>
                {reachOutContact ? reachOutContact.name : 'Pick from contacts'}
              </Text>
              {!!reachOutContact?.phone && (
                <Text style={styles.contactBtnPhone}>{reachOutContact.phone}</Text>
              )}
            </View>
            {reachOutContact
              ? <Ionicons name="checkmark-circle" size={20} color="rgba(100,210,120,0.9)" />
              : <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.25)" />}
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
            <Ionicons name="chevron-back" size={24} color="#ffffff" />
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
                ? <ActivityIndicator color="#1b3f6a" />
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

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6, 14, 28, 0.62)' },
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
    fontFamily: 'Canela-BoldItalic',
    fontSize: 22,
    color: '#ffffff',
  },
  stepPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 100,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  stepPillText: { color: '#ffffff', fontSize: 12, fontWeight: '600' },

  // Scroll body
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 24 },

  quoteBubble: {
    backgroundColor: 'rgba(10,20,35,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 22,
  },
  quoteText: {
    fontFamily: 'CanelaText-RegularItalic',
    fontSize: 14,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.85)',
  },

  headlineCard: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 16,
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
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  speakerLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.55)',
  },
  headline: {
    fontSize: 25,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 32,
    letterSpacing: -0.3,
  },

  fieldBlock: { gap: 4 },

  // Underline input
  underlineInput: {
    fontSize: 18,
    color: '#ffffff',
    paddingVertical: 8,
  },
  underline: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginBottom: 10,
  },
  helperText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
  },

  // ── Reach Out contact step ──
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 12,
  },
  contactBtnBody: { flex: 1, gap: 2 },
  contactBtnText: { fontSize: 15, color: 'rgba(255,255,255,0.5)' },
  contactBtnTextFilled: { color: '#fff', fontWeight: '600' },
  contactBtnPhone: { fontSize: 13, color: 'rgba(255,255,255,0.45)' },
  contactClear: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    textDecorationLine: 'underline',
    marginBottom: 12,
  },

  exampleLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.55)',
    marginTop: 24,
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 12,
  },

  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  chipText: { color: 'rgba(255,255,255,0.88)', fontSize: 14, fontWeight: '500' },

  // Mood grid (2-col)
  moodGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moodCard: {
    width: '47%',
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
  },
  moodCardText: { color: 'rgba(255,255,255,0.88)', fontSize: 15, fontWeight: '500' },

  optionCardActive: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderColor: 'rgba(255,255,255,0.7)',
  },
  optionTextActive: { color: '#ffffff' },

  // Energy meter
  meterWrap: { gap: 6, paddingVertical: 8 },
  meterValue: { fontSize: 52, fontWeight: '700', lineHeight: 58, textAlign: 'center' },
  meterValueLabel: { fontSize: 14, fontWeight: '500', textAlign: 'center', marginBottom: 20 },
  meterTrackContainer: { height: 44, justifyContent: 'center' },
  meterTrack: { height: 6, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 3 },
  meterFill: { height: '100%', borderRadius: 3 },
  meterThumb: {
    position: 'absolute',
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 3,
    top: '50%', marginTop: -12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
  },
  meterEndLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  meterEndLabel: { fontSize: 12, color: 'rgba(255,255,255,0.35)' },

  // Card grid (sleep / hardest hours)
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  sleepCard: {
    width: '47%',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    gap: 10,
  },
  hourCard: {
    width: '47%',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    gap: 10,
  },
  hourCardFull: { width: '100%' },
  cardTitle: { fontSize: 16, fontWeight: '600', color: '#ffffff' },
  cardSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.55)' },

  // Checkbox / radio list rows
  listGroup: { gap: 10 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  listRowIcon: { marginRight: 12 },
  listRowLabel: { flex: 1, color: 'rgba(255,255,255,0.9)', fontSize: 15, fontWeight: '500' },
  checkbox: {
    width: 22, height: 22, borderRadius: 5,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxActive: { backgroundColor: '#ffffff', borderColor: '#ffffff' },
  radio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center', justifyContent: 'center',
  },
  radioActive: { borderColor: '#ffffff' },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#ffffff' },

  // Footer
  footer: { paddingHorizontal: 22, paddingTop: 14, gap: 14 },
  primaryBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { fontSize: 17, fontWeight: '600', color: '#1b3f6a' },
  skipBtn: { alignItems: 'center' },
  skipText: { color: 'rgba(255,255,255,0.6)', fontSize: 14, fontWeight: '500' },
});

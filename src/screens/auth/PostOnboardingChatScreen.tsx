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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft } from 'phosphor-react-native';
import { useAppSelector } from '../../hooks/useAppSelector';
import { accountApi } from '../../api/account';
import { intelligenceApi } from '../../api/intelligence';
import { getOnboardingWizardData, setOnboardingWizardData } from '../../store/onboardingWizardData';
import AnalyzingScreen, { runWithMinDelay } from '../../components/AnalyzingScreen';
import type { PostOnboardingChatScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

// ─── Step config ────────────────────────────────────────────────────────────

type Step = 'name' | 'profession';

const STEP_ORDER: Step[] = ['name', 'profession'];
const TOTAL_STEPS = STEP_ORDER.length;

const QUOTES: Record<Step, string> = {
  name: "I'll speak to you like a person, by name, not like an app. Let's start there.",
  profession: "I learn how your work runs, so my check-ins land at the right times, and stay quiet at the wrong ones. It's the only thing I use this for.",
};

const HEADLINES: Record<Step, string> = {
  name: 'What should I call you?',
  profession: 'What do you spend your days doing? Tell me in your own words.',
};

const SKIPPABLE = new Set<Step>(['profession']);

const PROFESSION_EXAMPLES = ['Night-shift nurse', 'Software engineer', 'Server', 'Family caregiver', 'Something else'];

// ─── Shared atoms ─────────────────────────────────────────────────────────────

function QuoteBubble({ text }: { text: string }) {
  return (
    <View style={styles.quoteBubble}>
      <Text style={styles.quoteText}>&ldquo;{text}&rdquo;</Text>
    </View>
  );
}

// /v2/reviel/wow's `message` is HTML (wrapped in <p> tags) — this is a plain
// RN Text, not a WebView, so paragraph breaks become double newlines and
// every tag is stripped rather than rendered.
function stripHtml(html: string): string {
  return html
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

// ─── PostOnboardingChatScreen ──────────────────────────────────────────────────
// Runs after a successful paywall purchase or the dev skip button (see
// PaywallScreen) — just name + profession, then /v2/reviel/wow turns those
// plus the reflective pre-onboarding answers (stashed by OnboardingChatScreen
// in onboardingWizardData) into the reflection PostOnboardingWizardScreen
// opens with.

export default function PostOnboardingChatScreen({ navigation }: PostOnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();
  const professionInputRef = useRef<TextInput>(null);

  const authState = useAppSelector(s => s.auth);
  const userId = authState.pendingAuth?.user?.user_id ?? authState.user?.user_id ?? '';

  const [phase, setPhase] = useState<'question' | 'loading'>('question');
  const [stepIndex, setStepIndex] = useState(0);
  const step = STEP_ORDER[stepIndex];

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

  const [name,           setName]           = useState('');
  const [professionText, setProfessionText] = useState('');

  const canContinue = useMemo(() => {
    switch (step) {
      case 'name':       return name.trim().length > 0;
      case 'profession':  return true;
      default: return true;
    }
  }, [step, name]);

  const goNext = useCallback(() => {
    transitionStep(i => Math.min(i + 1, STEP_ORDER.length - 1));
  }, [transitionStep]);

  const handleBack = () => {
    if (stepIndex === 0) { navigation.goBack(); return; }
    transitionStep(i => Math.max(0, i - 1));
  };

  const handleSkip = () => {
    goNext();
  };

  // Folds name + profession + the nine reflective pre-onboarding answers
  // (stashed in words, not letters — see OnboardingChatScreen's
  // buildReflectiveAnswersSummary) into the one free-text field
  // /v2/reviel/wow reads.
  const buildWowMessage = (trimmedProfession: string) => {
    const { reflectiveAnswersSummary } = getOnboardingWizardData();
    const parts = [
      `Name: ${name.trim()}.`,
      `Profession: ${trimmedProfession || 'Not specified'}.`,
    ];
    if (reflectiveAnswersSummary) parts.push(reflectiveAnswersSummary);
    return parts.join(' ');
  };

  const handleFinish = async () => {
    setPhase('loading');

    const trimmedName = name.trim();
    const trimmedProfession = professionText.trim();

    if (trimmedProfession && userId) {
      intelligenceApi.runCadenceAnalysis(userId, trimmedProfession).catch(() => {});
    }
    if (userId) {
      accountApi.setup({
        meta_data: {
          user_registration_stat: {
            user_preferred_name: trimmedName,
            user_profession:     trimmedProfession,
          },
        },
      }).catch(() => {});
    }
    setOnboardingWizardData({ preferredName: trimmedName, profession: trimmedProfession });

    try {
      const message = buildWowMessage(trimmedProfession);
      console.log('[post-onboarding] calling /v2/reviel/wow with message:', message);
      const { data } = await runWithMinDelay(intelligenceApi.submitWow(message));
      console.log('[post-onboarding] /v2/reviel/wow response:', JSON.stringify(data, null, 2));
      setOnboardingWizardData({ wowMessage: data?.message ? stripHtml(data.message) : '' });
    } catch (err: any) {
      console.log('[post-onboarding] /v2/reviel/wow error response:', JSON.stringify(err?.response?.data, null, 2));
      // PostOnboardingWizardScreen falls back to generic copy when these are empty.
    } finally {
      navigation.navigate('PostOnboardingWizard');
    }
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

    // step === 'profession'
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
  };

  const isLastStep = step === 'profession';

  // ── Render ───────────────────────────────────────────────────────────────────

  if (phase === 'loading') {
    return <AnalyzingScreen words={['Getting to know you', 'Building your profile', 'Analyzing', 'Almost ready']} />;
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
          <TouchableOpacity
            style={[styles.primaryBtn, (!canContinue || isTransitioning) && styles.primaryBtnDisabled]}
            onPress={isLastStep ? handleFinish : goNext}
            disabled={!canContinue || isTransitioning}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Continue</Text>
          </TouchableOpacity>
          {SKIPPABLE.has(step) && (
            <TouchableOpacity
              onPress={isLastStep ? handleFinish : handleSkip}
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

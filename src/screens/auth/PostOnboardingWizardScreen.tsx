import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Check, LinkSimple } from 'phosphor-react-native';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
// TODO(backend): re-enable along with the commented-out accountApi.setup
// call below, once there's an anonymous-start API contract.
// import { accountApi } from '../../api/account';
import { confirmAuth, markSetupComplete } from '../../store/slices/authSlice';
import { redeemReferralCode } from '../../store/slices/referralSlice';
import { getOnboardingWizardData, takePendingDebugPlan } from '../../store/onboardingWizardData';
import { debugForceActiveSubscription } from '../../store/slices/billingSlice';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import { captureOnboardingCompleted } from '../../lib/analytics/posthog';
import type { PostOnboardingWizardScreenProps } from '../../types/navigation';
import { getThemeById } from '../../constants/themes';
import EnvironmentDrawer from '../../../components/EnvironmentDrawer';
import BreathingOrb from '../../components/BreathingOrb';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

// A short, orienting wizard shown after PostOnboardingChatScreen (name +
// profession, then /v2/reviel/wow) — right before the person is dropped into
// the real app. Content ported from the Replit "reviel" onboarding's
// PostOnboardingScreen.tsx, adapted to this app's navigation/redux/design
// tokens, with two differences from the source order:
//  - Notification permission and background-theme selection ("your
//    atmosphere" — this app's own addition, no Replit equivalent) now come
//    FIRST, right after the paywall, as a quick-setup pair, rather than being
//    buried mid-wizard — see the 2026-11 flow feedback this reordering
//    answers.
//  - "Connect" stays the LAST step (not where the source has it) because its
//    "Continue" button hands off to the separate ConnectSourcesScreen, this
//    app's one true terminal screen for onboarding (confirmAuth/
//    markSetupComplete fire there or from this step's own "Skip for now") —
//    putting it earlier would end onboarding early and skip the rest.
// Recap data comes from onboardingWizardData.ts (stashed by
// PostOnboardingChatScreen), not route params, since it's reached from
// Paywall either way.

const TOTAL_STEPS = 8;

const STEP_NAMES = [
  'notification_permission', 'atmosphere', 'recap', 'first_reading', 'pattern_hub', 'breathing_intro', 'check_in_time', 'connect_offer',
];

/** What each step actually shows, for PostHog's step_label — see the same
 * map in OnboardingChatScreen.tsx for why this exists. */
const STEP_LABELS: Record<string, string> = {
  notification_permission: 'Turn on notifications',
  atmosphere: 'Choose your atmosphere',
  recap: 'Your reflection recap',
  first_reading: 'Your first pattern reading',
  pattern_hub: 'Load vs. capacity pattern chart',
  breathing_intro: 'Reset tool introduction',
  check_in_time: 'When should I check in with you?',
  connect_offer: 'Connect your sources',
};

const CHECK_IN_OPTIONS = [
  { value: 'Morning', detail: 'A gentle start to the day' },
  { value: 'Midday',  detail: 'A pause between things' },
  { value: 'Evening', detail: 'A quieter look back' },
  { value: "Don't ask", detail: "I'll be here when you come to me" },
];

const FALLBACK_REFLECTION =
  "You told me that life's been taking up the most room. I'll keep that in mind without turning it into a score.";

function PatternHub() {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1500, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.62] });
  const glowScale   = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1.035] });
  const bars = [
    { height: 28, color: colors.sea },
    { height: 46, color: colors.sand },
    { height: 34, color: colors.sea },
    { height: 58, color: colors.sand },
    { height: 38, color: colors.sea },
    { height: 52, color: colors.cloud },
    { height: 31, color: colors.sea },
  ];

  return (
    <View style={styles.patternHub}>
      <Animated.View
        pointerEvents="none"
        style={[styles.patternGlow, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]}
      />
      <View style={styles.patternHubHeader}>
        <Text style={styles.chartLabel}>LOAD VS CAPACITY</Text>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>EARLY DAYS</Text>
        </View>
      </View>
      <View style={styles.chartArea}>
        <View style={styles.chartGuide} />
        <View style={styles.barRow}>
          {bars.map((bar, index) => (
            <View key={index} style={[styles.chartBar, { height: bar.height, backgroundColor: bar.color }]} />
          ))}
        </View>
      </View>
      <Text style={styles.chartFootnote}>
        The grey days are ones you haven't told me about yet. They are unknown, not failures.
      </Text>
    </View>
  );
}

/** Native permission request, matching the source's promise: optional, no silent scheduling. Skipped on web.
 * Statically imported (not a dynamic import()) so there's no module-load delay the first time this runs —
 * that delay was previously the gap where "Not now" could be tapped before the OS dialog even appeared. */
async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'unavailable'> {
  if (Platform.OS === 'web') return 'unavailable';
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

export default function PostOnboardingWizardScreen({ navigation }: PostOnboardingWizardScreenProps) {
  const { wowMessage } = getOnboardingWizardData();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const backgroundTheme = useAppSelector(s => s.app.backgroundTheme);

  // const authState = useAppSelector(s => s.auth);
  // const userId = authState.pendingAuth?.user?.user_id ?? authState.user?.user_id ?? '';

  const [step, setStep] = useState(0);
  const trackingStepLabel = `Q${step + 1}: ${STEP_LABELS[STEP_NAMES[step]]}`;
  const { stepCompleted } = useOnboardingStepTracking('wizard', STEP_NAMES[step], step, TOTAL_STEPS, trackingStepLabel, navigation);
  const [checkInTimes, setCheckInTimes] = useState<string[]>(['Evening']);
  const [orbTouched, setOrbTouched] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [themePickerVisible, setThemePickerVisible] = useState(false);

  // From /v2/reviel/wow (PostOnboardingChatScreen) — falls back to generic
  // copy if that call failed or returned an unexpected shape.
  const reflection = wowMessage.trim() || FALLBACK_REFLECTION;
  const themeCopy = getThemeById(backgroundTheme);

  const advance = useCallback(() => setStep(current => Math.min(current + 1, TOTAL_STEPS - 1)), []);

  const toggleCheckInTime = (value: string) => {
    setCheckInTimes(current => {
      if (value === "Don't ask") {
        return current.includes(value) ? [] : [value];
      }
      const withoutOptOut = current.filter(item => item !== "Don't ask");
      return withoutOptOut.includes(value)
        ? withoutOptOut.filter(item => item !== value)
        : [...withoutOptOut, value];
    });
  };

  const eyebrow = [
    'YOUR CHOICE, FIRST',
    'YOUR ATMOSPHERE',
    "NOW THAT I'VE HEARD YOU",
    'YOUR FIRST READING',
    'THE ACCUMULATED PICTURE',
    "WHEN WORDS WON'T COME",
    'ONE SMALL CHOICE',
    'ONLY IF IT WOULD HELP',
  ][step];

  const heading = [
    'One small choice, before anything else.',
    'Make this space feel like yours.',
    'Let me say back what I understood.',
    'The quiet days are part of the picture.',
    'Patterns get clearer with time.',
    'This is your quiet alternative.',
    'When should I check in with you?',
    'I can notice more with a connection.',
  ][step];

  const primaryLabel = [
    requestingPermission ? 'Asking…' : 'Allow notifications',
    'Continue',
    'That sounds right',
    'Show me the picture',
    'Keep going',
    'Got it',
    'Continue',
    'Connect',
  ][step];

  const handlePrimary = async () => {
    if (step === 0) {
      setRequestingPermission(true);
      await requestNotificationPermission();
      setRequestingPermission(false);
    }
    if (step === 1) {
      // Not a step completion yet — that fires from the theme drawer's
      // onClose below, once a choice (or its default) actually sticks.
      setThemePickerVisible(true);
      return;
    }
    // TODO(backend): re-enable once there's an anonymous-start API contract —
    // this screen is now reachable before any account exists (straight from
    // CarryWelcomeScreen).
    // if (step === 6 && userId) {
    //   accountApi.setup({ meta_data: { user_check_in_times: checkInTimes } }).catch(() => {});
    // }
    stepCompleted();
    if (step === TOTAL_STEPS - 1) {
      navigation.navigate('ConnectSources');
      return;
    }
    advance();
  };

  // Reached by skipping the last step instead of connecting a source — there's
  // nothing left after this, so it's what actually drops the person into the
  // app (see ConnectSourcesScreen's matching skip for the other exit point).
  const finishOnboarding = () => {
    captureOnboardingCompleted();
    const debugPlan = __DEV__ ? takePendingDebugPlan() : null;
    if (debugPlan) dispatch(debugForceActiveSubscription(debugPlan));
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
    dispatch(redeemReferralCode());
  };

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <View style={[styles.shell, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.header}>
          <Text style={styles.logo}>Reviel</Text>
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${((step + 1) / TOTAL_STEPS) * 100}%` }]} />
            </View>
            <Text style={styles.progressText}>{step + 1} / {TOTAL_STEPS}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} bounces={false}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.heading}>{heading}</Text>

          {step === 0 && (
            <>
              <Text style={styles.body}>
                Choices come first. A nudge only ever reflects something you've already told me —
                never a streak, a guilt trip, or a reason to open the app. Permission is optional, and
                saying no here changes nothing else.
              </Text>
              <View style={styles.readingCard}>
                <View style={styles.readingDot} />
                <Text style={styles.readingText}>
                  If you allow it, I'll only ever reach out at the times you chose, about things you've
                  told me are real.
                </Text>
              </View>
            </>
          )}

          {step === 1 && (
            <>
              <Text style={styles.body}>
                Your background can be a moving view, a still place, or just a quiet color. Pick what
                makes it easier to arrive.
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Choose your background theme"
                onPress={() => setThemePickerVisible(true)}
                activeOpacity={0.85}
                style={styles.themeChoice}
              >
                <Text style={styles.themeChoiceEyebrow}>CURRENT ATMOSPHERE</Text>
                <Text style={styles.themeChoiceTitle}>{themeCopy.title}</Text>
                <Text style={styles.themeChoiceDetail}>{themeCopy.description}</Text>
              </TouchableOpacity>
            </>
          )}

          {step === 2 && (
            <>
              <View style={styles.reflectCard}>
                <Text style={styles.reflectText}>{reflection}</Text>
              </View>
              <Text style={styles.body}>
                From here, we talk when you want to. I'll start noticing what repeats, but I won't
                pretend to know more than you've told me.
              </Text>
            </>
          )}

          {step === 3 && (
            <>
              <View style={styles.readingCard}>
                <View style={styles.readingDot} />
                <Text style={styles.readingText}>
                  I'm still learning your rhythm. I'll have something useful for you by morning.
                </Text>
              </View>
              <Text style={styles.body}>
                A reading only appears when there is enough truth to say something honest. There are
                no locked features, missing-day counts, or setup tasks waiting for you.
              </Text>
            </>
          )}

          {step === 4 && <PatternHub />}

          {step === 5 && (
            <>
              <BreathingOrb
                style={styles.orbSection}
                active={orbTouched}
                onPress={() => setOrbTouched(current => !current)}
                label="Breathe with me"
                activeLabel="Stay here a moment"
              />
              <Text style={styles.body}>
                Tap the orb whenever you need a place to begin. We start with breathing, and if it
                does not help, I'll offer one next step instead of a menu.
              </Text>
            </>
          )}

          {step === 6 && (
            <>
              <Text style={styles.body}>
                Once a day is plenty. You can move this later, or tell me to stop. Choosing not to be
                prompted is just as complete.
              </Text>
              <View style={styles.optionStack}>
                {CHECK_IN_OPTIONS.map(option => {
                  const selected = checkInTimes.includes(option.value);
                  return (
                    <TouchableOpacity
                      key={option.value}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      onPress={() => toggleCheckInTime(option.value)}
                      activeOpacity={0.8}
                      style={[styles.optionRow, selected && styles.optionRowSelected]}
                    >
                      <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                        {selected && <Check size={12} color={colors.seaDeep} weight="bold" />}
                      </View>
                      <View style={styles.optionCopy}>
                        <Text style={styles.optionTitle}>{option.value}</Text>
                        <Text style={styles.optionDetail}>{option.detail}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {step === 7 && (
            <>
              <Text style={styles.body}>
                Right now I can learn from what you tell me. If you connect a source later, I can
                notice more of the rhythm around you and offer support at the right time.
              </Text>
              <View style={styles.connectionCard}>
                <LinkSimple size={20} color={colors.cloud} weight="duotone" />
                <View style={styles.connectionCopy}>
                  <Text style={styles.connectionTitle}>Entirely your call.</Text>
                  <Text style={styles.connectionDetail}>
                    Nothing is locked without it, and you can disconnect at any time.
                  </Text>
                </View>
              </View>
            </>
          )}
        </ScrollView>

        <View style={styles.dock}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={primaryLabel}
            onPress={() => void handlePrimary()}
            disabled={requestingPermission}
            activeOpacity={0.85}
            style={[styles.primaryButton, requestingPermission && { opacity: 0.6 }]}
          >
            <Text style={styles.primaryLabel}>{primaryLabel}</Text>
            <ArrowRight size={18} color={colors.seaDeep} weight="regular" />
          </TouchableOpacity>
          {step === TOTAL_STEPS - 1 ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Skip connecting optional sources for now"
              onPress={finishOnboarding}
              activeOpacity={0.7}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryLabel}>Skip for now</Text>
            </TouchableOpacity>
          ) : step === 0 ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Not now"
              onPress={() => { stepCompleted(); advance(); }}
              disabled={requestingPermission}
              activeOpacity={0.7}
              style={[styles.secondaryButton, requestingPermission && { opacity: 0.4 }]}
            >
              <Text style={styles.secondaryLabel}>Not now</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.dockHint}>
              {step === 6
                ? checkInTimes.length > 0
                  ? `Selected: ${checkInTimes.join(', ')}`
                  : 'No check-in time selected.'
                : 'You can change this anytime.'}
            </Text>
          )}
        </View>
      </View>

      <EnvironmentDrawer
        visible={themePickerVisible}
        onClose={() => {
          setThemePickerVisible(false);
          if (step === 1) { stepCompleted(); advance(); }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.55 },
  shell: { flex: 1, paddingHorizontal: 20 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  logo: { fontFamily: CanelaText.BoldItalic, fontSize: 20, color: colors.paper },
  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  progressTrack: { width: 48, height: 2, borderRadius: 1, backgroundColor: colors.frostBorder, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.sand, borderRadius: 1 },
  progressText: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 10, lineHeight: 14, letterSpacing: 0.9 },

  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingVertical: 26 },
  eyebrow: {
    color: colors.cloud, fontFamily: Archivo.SemiBold, fontSize: 10, lineHeight: 15,
    letterSpacing: 1.65, opacity: 0.86, marginBottom: 14,
  },
  heading: {
    color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 36, lineHeight: 41,
    letterSpacing: -0.5, maxWidth: 348,
  },
  body: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 21, marginTop: 20, opacity: 0.95 },

  reflectCard: {
    marginTop: 20, paddingHorizontal: 15, paddingVertical: 16, borderRadius: 15,
    backgroundColor: colors.frost, borderWidth: 1, borderColor: colors.frostBorder,
  },
  reflectText: { color: colors.paper, fontFamily: Archivo.Medium, fontSize: 14, lineHeight: 22 },

  optionStack: { gap: 9, marginTop: 20 },
  optionRow: {
    minHeight: 64, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1,
    borderColor: colors.frostBorder, backgroundColor: colors.frost,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  optionRowSelected: { backgroundColor: colors.frostOption, borderColor: colors.cloud },
  checkbox: {
    width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: colors.cloud,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxSelected: { borderColor: colors.sand, backgroundColor: colors.sand },
  optionCopy: { flex: 1 },
  optionTitle: { color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 14, lineHeight: 19 },
  optionDetail: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, marginTop: 1 },

  orbSection: { marginTop: 30, marginBottom: 3 },

  readingCard: {
    marginTop: 20, padding: 15, borderRadius: 14, flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    backgroundColor: colors.frost, borderWidth: 1, borderColor: colors.frostBorder,
  },
  readingDot: { width: 7, height: 7, borderRadius: 3.5, marginTop: 6, backgroundColor: colors.sea },
  readingText: { flex: 1, color: colors.paper, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 20 },

  patternHub: {
    overflow: 'hidden', marginTop: 20, borderRadius: 17, padding: 16,
    backgroundColor: colors.frost, borderWidth: 1, borderColor: colors.frostBorder,
  },
  patternGlow: { position: 'absolute', width: 190, height: 190, borderRadius: 95, right: -70, top: -92, backgroundColor: colors.sand },
  patternHubHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartLabel: { color: colors.cloud, fontFamily: Archivo.SemiBold, fontSize: 9, lineHeight: 14, letterSpacing: 1.05 },
  livePill: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  liveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.sand },
  liveText: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 8, lineHeight: 12, letterSpacing: 0.7 },
  chartArea: { height: 87, marginTop: 13, justifyContent: 'flex-end', borderBottomWidth: 1, borderBottomColor: colors.frostBorder },
  chartGuide: { position: 'absolute', left: 0, right: 0, top: 28, borderTopWidth: 1, borderTopColor: colors.frostBorder, opacity: 0.55 },
  barRow: { height: 70, flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
  chartBar: { flex: 1, minWidth: 14, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  chartFootnote: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 10, lineHeight: 15, marginTop: 12 },

  connectionCard: {
    marginTop: 22, padding: 15, borderLeftWidth: 2, borderLeftColor: colors.sea,
    backgroundColor: colors.frost, flexDirection: 'row', gap: 12, alignItems: 'flex-start',
  },
  connectionCopy: { flex: 1 },
  connectionTitle: { color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 14, lineHeight: 19 },
  connectionDetail: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18, marginTop: 4 },

  themeChoice: {
    marginTop: 22, padding: 16, borderRadius: 15,
    backgroundColor: colors.frost, borderWidth: 1, borderColor: colors.frostBorder,
  },
  themeChoiceEyebrow: { color: colors.sand, fontFamily: Archivo.SemiBold, fontSize: 9, lineHeight: 13, letterSpacing: 1.1 },
  themeChoiceTitle: { color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 17, lineHeight: 23, marginTop: 5 },
  themeChoiceDetail: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18, marginTop: 2 },

  dock: { gap: 10, paddingTop: 10 },
  primaryButton: {
    height: 52, borderRadius: 26, backgroundColor: colors.paper,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9,
  },
  primaryLabel: { color: colors.seaDeep, fontFamily: Archivo.Bold, fontSize: 14, lineHeight: 20 },
  secondaryButton: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryLabel: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 18 },
  dockHint: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, textAlign: 'center', opacity: 0.86 },
});

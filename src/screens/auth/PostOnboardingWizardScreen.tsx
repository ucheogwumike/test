import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowRight, Check, Cube, Heart, RadioButton, Users, Waves, X, type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { confirmAuth, markSetupComplete } from '../../store/slices/authSlice';
import { redeemReferralCode } from '../../store/slices/referralSlice';
import { takePendingDebugPlan } from '../../store/onboardingWizardData';
import { debugForceActiveSubscription } from '../../store/slices/billingSlice';
import { captureOnboardingCompleted } from '../../lib/analytics/posthog';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import type { PostOnboardingWizardScreenProps } from '../../types/navigation';
import BreathingOrb from '../../components/BreathingOrb';
import BreathingExercise from '../app/resources/BreathingExercise';
import GroundingExercise from '../app/resources/GroundingExercise';
import CopingExercise from '../app/resources/CopingExercise';
import PerspectiveExercise from '../app/resources/PerspectiveExercise';
import ReachOutExercise from '../app/resources/ReachOutExercise';
import ConnectSourcesScreen from './ConnectSourcesScreen';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

const LOGO = require('../../../assets/images/reviel-logo-white.png');

// A short, orienting wizard shown after PostOnboardingChatScreen (name +
// profession, then /v2/reviel/wow) — right before the person is dropped into
// the real app. Content and step order ported from the Replit "reviel"
// onboarding's PostOnboardingScreen.tsx, adapted to this app's navigation/
// redux/design tokens. The background-theme ("atmosphere") picker — this
// app's own addition, no Replit equivalent — has been dropped from this
// flow; it's still reachable from HomeScreen. "recap"/"first_reading" (the
// old steps 0-1) were dropped too, matching the new design — the wizard now
// starts straight at the pattern chart.
//
// "connect_offer" is a full-screen takeover of ConnectSourcesScreen (not an
// informational preview — connecting for real happens right here), and the
// final step merges check-in time + notification permission into one
// ask. Completing onboarding (confirmAuth/markSetupComplete/
// redeemReferralCode) now fires from that final step, not a separate
// terminal screen — this wizard is the one true end of onboarding.

const TOTAL_STEPS = 4;

const STEP_NAMES = ['pattern_hub', 'breathing_intro', 'connect_offer', 'check_in_and_notifications'];

/** What each step actually shows, for PostHog's step_label — see the same
 * map in OnboardingChatScreen.tsx for why this exists. */
const STEP_LABELS: Record<string, string> = {
  pattern_hub: 'Load vs. capacity pattern chart',
  breathing_intro: 'Reset tool introduction',
  connect_offer: 'Connect your sources',
  check_in_and_notifications: 'When should I check in, and turn on notifications',
};

const EYEBROW = ['THE ACCUMULATED PICTURE', 'WHEN YOU NEED A RESET', 'ONLY IF IT WOULD HELP', 'ONE SMALL CHOICE'];
const HEADING = [
  'Your pattern gets clearer with time.',
  'Start here.',
  "Connect what you use. I'll see more of your week.",
  'When should I check in with you?',
];

type IconComp = React.FC<PhosphorIconProps>;

type OverlayTool = 'breathing' | 'grounding' | 'coping' | 'perspective' | 'reachout';
type Overlay = { kind: 'options' } | { kind: 'tool'; tool: OverlayTool } | null;

const OTHER_WAYS: { tool: OverlayTool; Icon: IconComp; title: string; description: string }[] = [
  { tool: 'breathing', Icon: Waves, title: 'Breathing', description: 'Inhale, exhale. This helps to activate the parasympathetic response within minutes.' },
  { tool: 'grounding', Icon: RadioButton, title: 'Grounding', description: 'This helps to anchor you fully into the present moment.' },
  { tool: 'coping', Icon: Heart, title: 'Coping', description: 'Move through a few simple motions when your body needs an outlet.' },
  { tool: 'perspective', Icon: Cube, title: 'Perspective', description: 'Make room for another view without dismissing what is hard.' },
  { tool: 'reachout', Icon: Users, title: 'Reach Out', description: 'Some moments are too big for an app. We\'ll help you find the words.' },
];

/** Long-press destination from the breathing orb — a lightweight picker over
 * the same exercise screens Resources uses, so "hold for more" doesn't need
 * its own duplicate implementations. */
function OtherWaysSheet({ onSelect, onClose }: { onSelect: (tool: OverlayTool) => void; onClose: () => void }) {
  return (
    <View style={styles.sheetBackdrop}>
      <View style={styles.sheetCard}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>Other ways</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
            <X size={20} color={colors.paper} weight="regular" />
          </TouchableOpacity>
        </View>
        {OTHER_WAYS.map(({ tool, Icon, title, description }) => (
          <TouchableOpacity
            key={tool}
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={() => onSelect(tool)}
            activeOpacity={0.8}
            style={styles.sheetRow}
          >
            <View style={styles.sheetRowIcon}><Icon size={20} color={colors.paper} weight="regular" /></View>
            <View style={styles.optionCopy}>
              <Text style={styles.optionTitle}>{title}</Text>
              <Text style={styles.optionDetail}>{description}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const CHECK_IN_OPTIONS = [
  { value: 'Morning', detail: 'A gentle start to the day' },
  { value: 'Midday',  detail: 'A pause between things' },
  { value: 'Evening', detail: 'A quieter look back' },
  { value: "Don't ask", detail: "I'll be here when you come to me" },
];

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
        Grey days are just days I don't know about yet.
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
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();

  const [step, setStep] = useState(0);
  const trackingStepLabel = `Q${step + 1}: ${STEP_LABELS[STEP_NAMES[step]]}`;
  const { stepCompleted } = useOnboardingStepTracking('wizard', STEP_NAMES[step], step, TOTAL_STEPS, trackingStepLabel, navigation);
  const [checkInTimes, setCheckInTimes] = useState<string[]>([]);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);

  const last = step === TOTAL_STEPS - 1;
  const selectedPeriods = checkInTimes.filter(t => t !== "Don't ask");
  const canContinue = !requestingPermission && (!last || checkInTimes.length > 0);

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

  // This is the one true end of onboarding — connecting (the previous step)
  // never blocks it, and neither does declining notifications here. Same
  // dispatch sequence ConnectSourcesScreen used to fire from its own
  // terminal "Skip for now"/"Continue".
  const finishOnboarding = useCallback(() => {
    captureOnboardingCompleted();
    const debugPlan = __DEV__ ? takePendingDebugPlan() : null;
    if (debugPlan) dispatch(debugForceActiveSubscription(debugPlan));
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
    dispatch(redeemReferralCode());
  }, [dispatch]);

  const handlePrimary = async () => {
    if (!canContinue) return;
    if (last) {
      if (selectedPeriods.length > 0 && Platform.OS !== 'web') {
        setRequestingPermission(true);
        await requestNotificationPermission();
        setRequestingPermission(false);
      }
      stepCompleted();
      finishOnboarding();
      return;
    }
    stepCompleted();
    advance();
  };

  const handleNotNow = () => {
    stepCompleted();
    finishOnboarding();
  };

  const primaryLabel = requestingPermission
    ? 'Asking…'
    : last && (!selectedPeriods.length || Platform.OS === 'web')
      ? 'Continue to Reviel'
      : last ? 'Allow notifications' : ['Keep going', 'Got it', 'Continue', 'Continue'][step];

  // One connection catalogue, using ConnectSourcesScreen's own live cards and
  // thunks, as a full-screen takeover of this step — not an informational
  // preview like the step used to be.
  if (STEP_NAMES[step] === 'connect_offer') {
    return (
      <ConnectSourcesScreen
        onBack={() => { setStep(current => Math.max(0, current - 1)); }}
        onContinue={() => { stepCompleted(); advance(); }}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <View style={[styles.shell, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.header}>
          <Image source={LOGO} resizeMode="contain" accessibilityLabel="Reviel" style={styles.logo} />
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${((step + 1) / TOTAL_STEPS) * 100}%` }]} />
            </View>
            <Text style={styles.progressText}>{step + 1} / {TOTAL_STEPS}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} bounces={false}>
          <Text style={styles.eyebrow}>{EYEBROW[step]}</Text>
          <Text style={styles.heading}>{HEADING[step]}</Text>

          {STEP_NAMES[step] === 'pattern_hub' && (
            <>
              <PatternHub />
              <Text style={styles.body}>Most of this takes a few weeks to show up.</Text>
            </>
          )}

          {STEP_NAMES[step] === 'breathing_intro' && (
            <>
              <BreathingOrb
                style={styles.orbSection}
                onPress={() => setOverlay({ kind: 'tool', tool: 'breathing' })}
                onLongPress={() => setOverlay({ kind: 'options' })}
                delayLongPress={450}
                label="Tap to begin · Hold for more"
              />
              <Text style={styles.body}>
                Tap and we start with breathing. Hold and I'll show you other ways. If the first one
                doesn't help, I'll offer the next.
              </Text>
            </>
          )}

          {STEP_NAMES[step] === 'check_in_and_notifications' && (
            <>
              <Text style={styles.body}>
                Choose any times that suit you. Morning and evening can both work. I'll only use the
                times you choose. You can choose Not now instead of enabling notifications.
              </Text>
              <View style={styles.optionStack}>
                {CHECK_IN_OPTIONS.map(option => {
                  const selected = checkInTimes.includes(option.value);
                  return (
                    <TouchableOpacity
                      key={option.value}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      disabled={requestingPermission}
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
        </ScrollView>

        <View style={styles.dock}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={primaryLabel}
            accessibilityState={{ disabled: !canContinue }}
            onPress={() => void handlePrimary()}
            disabled={!canContinue}
            activeOpacity={0.85}
            style={[styles.primaryButton, !canContinue && { opacity: 0.6 }]}
          >
            <Text style={styles.primaryLabel}>{primaryLabel}</Text>
            <ArrowRight size={18} color={colors.seaDeep} weight="regular" />
          </TouchableOpacity>
          {last ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Not now"
              onPress={handleNotNow}
              disabled={requestingPermission}
              activeOpacity={0.7}
              style={[styles.secondaryButton, requestingPermission && { opacity: 0.4 }]}
            >
              <Text style={styles.secondaryLabel}>Not now</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.dockHint}>You can change this anytime.</Text>
          )}
          {last && !checkInTimes.length ? (
            <Text style={styles.dockHint}>Choose one or more, or choose Don't ask.</Text>
          ) : null}
        </View>
      </View>

      <Modal visible={overlay !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOverlay(null)}>
        {overlay?.kind === 'options' ? (
          <OtherWaysSheet onSelect={(tool) => setOverlay({ kind: 'tool', tool })} onClose={() => setOverlay(null)} />
        ) : overlay?.kind === 'tool' ? (
          <>
            {overlay.tool === 'breathing' && <BreathingExercise onBack={() => setOverlay(null)} />}
            {overlay.tool === 'grounding' && <GroundingExercise onBack={() => setOverlay(null)} />}
            {overlay.tool === 'coping' && <CopingExercise onBack={() => setOverlay(null)} />}
            {overlay.tool === 'perspective' && <PerspectiveExercise onBack={() => setOverlay(null)} />}
            {overlay.tool === 'reachout' && <ReachOutExercise onBack={() => setOverlay(null)} />}
          </>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.55 },
  shell: { flex: 1, paddingHorizontal: 20 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  logo: { height: 22, width: 22 * 3.2 },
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

  sheetRowIcon: {
    width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  sheetBackdrop: {
    flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,20,27,0.55)',
  },
  sheetCard: {
    backgroundColor: colors.seaDeep, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 36, gap: 10,
  },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6,
  },
  sheetTitle: { color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 20, lineHeight: 26 },
  sheetRow: {
    minHeight: 64, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1,
    borderColor: colors.frostBorder, backgroundColor: colors.frost,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },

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

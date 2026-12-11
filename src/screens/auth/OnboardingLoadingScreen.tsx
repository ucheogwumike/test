import React, { useEffect, useRef, useCallback } from 'react';
import { ScrollView, View, StyleSheet, Animated, Easing } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NeedHelpButton from '../../components/onboarding/NeedHelpButton';
import { WeekCalendar } from '../../components/onboarding/WeekCalendar';
import { Cta, Rise, s as k, T } from '../../components/onboarding/kit';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import type { OnboardingLoadingScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';

// Transition screen shown right after Part One (OnboardingChatScreen) — reskinned
// to match the Replit onboarding's "bridge" chapter-transition (same copy/visuals:
// WeekCalendar, "Let's learn about your week."). Part Two (PostOnboardingChatScreen)
// is next.
//
// Used to also fire the AI priming message that seeds the Presence chat's
// welcome message — moved to PostOnboardingChatScreen instead (see its
// effect using getOnboardingWizardData()), because this screen can be
// reached before an account reliably exists (e.g. mid-funnel from
// CarryWelcomeScreen for some paths), while Part Two always has a real,
// authenticated user_id by the time it mounts.

export default function OnboardingLoadingScreen({ navigation }: OnboardingLoadingScreenProps) {
  const insets = useSafeAreaInsets();

  const { stepCompleted } = useOnboardingStepTracking(
    'bridge', 'part_one_to_two_bridge', 0, 1,
    "Q1: Let's learn about your week", navigation,
  );

  const containerOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(containerOpacity, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, []);

  const handleStart = useCallback(() => { stepCompleted(); navigation.navigate('PostOnboardingChat'); }, [navigation, stepCompleted]);
  const goNeedHelp = useCallback(() => navigation.navigate('Help'), [navigation]);

  return (
    <View style={st.screen}>
      {/* Opaque — this transition screen always looks the same, regardless
          of whichever background video/theme is active behind the rest of
          the app (unlike QuestionnaireAtmosphere, which only tints and lets
          the chosen theme show through). */}
      <View pointerEvents="none" style={st.backdrop} />
      <StatusBar style="light" />
      <Animated.View style={{ flex: 1, opacity: containerOpacity }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) + 14 }} showsVerticalScrollIndicator={false}>
          <Rise d={0.2}><Animated.Text style={[k.eyebrow, { marginTop: 34, marginHorizontal: 26 }]}>Part two</Animated.Text></Rise>
          <Rise d={0.3}>
            <Animated.Text accessibilityRole="header" style={st.headline}>
              Let&rsquo;s learn about <Animated.Text style={{ color: T.gold }}>your week.</Animated.Text>
            </Animated.Text>
          </Rise>
          <Rise d={0.5} style={{ marginBottom: 4 }}><WeekCalendar /></Rise>
          <Rise d={0.6}><Animated.Text style={[k.pp, { opacity: 0.9, marginTop: 18 }]}>The next part is practical. Where your time goes, how you sleep, when the hard hours land.</Animated.Text></Rise>
          <Rise d={0.7}><Animated.Text style={[k.pp, { opacity: 0.9, marginTop: 12 }]}>It&rsquo;s how I learn to reach you at the right moment, instead of a generic one.</Animated.Text></Rise>
          <Rise d={0.9} style={[k.card, { marginTop: 26, marginHorizontal: 26 }]}>
            <Animated.Text style={[k.cardText, { textAlign: 'left', fontSize: 14.5 }]}>Five more questions. You can skip any of them and come back later.</Animated.Text>
          </Rise>
        </ScrollView>
        <View style={[k.foot, { paddingTop: 16 }]}>
          <Cta label="Begin Part Two" onPress={handleStart} />
          <NeedHelpButton onPress={goNeedHelp} />
        </View>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep },
  headline: {
    fontFamily: T.sansBold, fontSize: 34, lineHeight: 41, letterSpacing: -0.4,
    marginTop: 12, marginHorizontal: 26, color: '#fff',
    textShadowColor: 'rgba(6,18,26,0.45)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 },
  },
});

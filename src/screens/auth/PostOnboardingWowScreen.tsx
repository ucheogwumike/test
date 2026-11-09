import React, { useEffect, useRef } from 'react';
// TODO(backend): re-enable along with the commented-out /v2/reviel/wow call
// below, once there's an anonymous-start API contract — this screen is now
// reachable before any account exists (straight from CarryWelcomeScreen).
// import { getOnboardingWizardData, setOnboardingWizardData } from '../../store/onboardingWizardData';
// import { intelligenceApi } from '../../api/intelligence';
import AnalyzingScreen from '../../components/AnalyzingScreen';
import { useOnboardingStepTracking } from '../../hooks/useOnboardingStepTracking';
import type { PostOnboardingWowScreenProps } from '../../types/navigation';

// Runs right after a successful paywall purchase or the dev skip button
// (first-time signup only — see PaywallScreen's setupComplete guard). No
// questions here: PostOnboardingChatScreen already collected name, profession,
// and the rest of the registration-stat answers before the paywall. This
// screen just folds those (plus the nine reflective pre-onboarding answers)
// into /v2/reviel/wow's one free-text field, and hands the reflection it
// returns to PostOnboardingWizardScreen.

// /v2/reviel/wow's `message` is HTML (wrapped in <p> tags) — PostOnboardingWizardScreen
// renders it in a plain RN Text, not a WebView, so paragraph breaks become
// double newlines and every tag is stripped rather than rendered.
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

// TODO(backend): re-enable once there's an anonymous-start API contract.
// function buildWowMessage(): string {
//   const data = getOnboardingWizardData();
//   const parts = [
//     `Name: ${data.preferredName || 'Not specified'}.`,
//     `Profession: ${data.profession || 'Not specified'}.`,
//   ];
//   if (data.currentState) parts.push(`Current state: ${data.currentState}.`);
//   parts.push(`Energy level: ${data.energyLevel}/100.`);
//   if (data.sleepState) parts.push(`Sleep last night: ${data.sleepState}.`);
//   if (data.heaviestOn.length) {
//     const note = data.heaviestNote ? ` — ${data.heaviestNote}` : '';
//     parts.push(`Heaviest on: ${data.heaviestOn.join(', ')}${note}.`);
//   }
//   if (data.hardestHours) parts.push(`Hardest hours: ${data.hardestHours}.`);
//   if (data.supportCircle.length) parts.push(`Support circle: ${data.supportCircle.join(', ')}.`);
//   if (data.reflectiveAnswersSummary) parts.push(data.reflectiveAnswersSummary);
//   return parts.join(' ');
// }

export default function PostOnboardingWowScreen({ navigation }: PostOnboardingWowScreenProps) {
  const ran = useRef(false);
  const { stepCompleted } = useOnboardingStepTracking(
    'wow', 'post_onboarding_wow', 0, 1,
    'Q1: Building your profile', navigation,
  );

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    // TODO(backend): re-enable the /v2/reviel/wow call once there's an
    // anonymous-start API contract — for now this screen is just a brief
    // beat before PostOnboardingWizardScreen, which already falls back to
    // generic copy when wowMessage is empty.
    // (async () => {
    //   try {
    //     const message = buildWowMessage();
    //     console.log('[post-onboarding] calling /v2/reviel/wow with message:', message);
    //     const { data } = await runWithMinDelay(intelligenceApi.submitWow(message));
    //     console.log('[post-onboarding] /v2/reviel/wow response:', JSON.stringify(data, null, 2));
    //     setOnboardingWizardData({ wowMessage: data?.message ? stripHtml(data.message) : '' });
    //   } catch (err: any) {
    //     console.log('[post-onboarding] /v2/reviel/wow error response:', JSON.stringify(err?.response?.data, null, 2));
    //     // PostOnboardingWizardScreen falls back to generic copy when this is empty.
    //   } finally {
    //     navigation.navigate('PostOnboardingWizard');
    //   }
    // })();
    stepCompleted();
    navigation.navigate('PostOnboardingWizard');
  }, [navigation, stepCompleted]);

  return <AnalyzingScreen words={['Getting to know you', 'Building your profile', 'Analyzing', 'Almost ready']} />;
}

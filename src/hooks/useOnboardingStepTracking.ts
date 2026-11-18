import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { capture, noteOnboardingStepSkipped } from '../lib/analytics/posthog';
import { trackCio } from '../lib/customerio';

/** Which onboarding screen a step belongs to — lets PostHog filter/group the
 * step_name taxonomy (unique across screens) by section of the funnel.
 * 'bridge'/'wow' are single-screen stops between the three multi-step flows
 * (OnboardingLoadingScreen, PostOnboardingWowScreen) — kept distinct from
 * part_one/part_two/wizard so a stray stepIndex 0/totalSteps 1 record
 * doesn't get mixed into those flows' step counts. (The old standalone
 * referral-code step was dropped — see PaywallScreen's ReferralSheet.) */
export type OnboardingFlow = 'part_one' | 'part_two' | 'wizard' | 'bridge' | 'wow';

/** Minimal shape used from the screen's navigation prop — typed loosely so
 * this hook doesn't have to know each screen's own param list. */
interface AbandonableNavigation {
  addListener: (event: 'beforeRemove', callback: (e: unknown) => void) => () => void;
}

/**
 * Fires onboarding_step_viewed whenever (stepName, stepIndex) changes, and
 * hands back stepCompleted()/stepSkipped() for the screen to call from its
 * own Continue/Skip handlers — those carry time_on_step_sec, measured from
 * the moment this step was last (re-)viewed.
 *
 * Also fires onboarding_abandoned with the *current* step whenever someone
 * leaves without going through those handlers — a hardware-back/gesture pop
 * (navigation's 'beforeRemove', which only fires on an actual removal, never
 * on advancing to the next screen) or backgrounding/force-quitting the app
 * mid-step. Without this, those drop-offs only show up as a stray Screen
 * event on whatever screen they land on, with no record of which question
 * they were actually looking at.
 */
export function useOnboardingStepTracking(
  flow: OnboardingFlow,
  stepName: string,
  stepIndex: number,
  totalSteps: number,
  /** Human-readable "Q3: What usually gets you there?" — the engineering
   * step_name/step_index stay the stable identifiers for funnels; this rides
   * along purely so a chart built for non-engineers can show something
   * self-explanatory without a lookup table. */
  stepLabel: string,
  navigation: AbandonableNavigation,
) {
  const viewedAtRef = useRef(Date.now());

  // Read by the listeners below at the moment of abandonment — kept current
  // without re-subscribing either listener on every step change.
  const currentRef = useRef({ flow, stepName, stepIndex, stepLabel });
  useEffect(() => {
    currentRef.current = { flow, stepName, stepIndex, stepLabel };
  }, [flow, stepName, stepIndex, stepLabel]);

  useEffect(() => {
    viewedAtRef.current = Date.now();
    capture('onboarding_step_viewed', { flow, step_name: stepName, step_index: stepIndex, step_label: stepLabel, total_steps: totalSteps });
  }, [flow, stepName, stepIndex, stepLabel, totalSteps]);

  const stepCompleted = useCallback(() => {
    capture('onboarding_step_completed', {
      flow,
      step_name: stepName,
      step_index: stepIndex,
      step_label: stepLabel,
      time_on_step_sec: Math.round((Date.now() - viewedAtRef.current) / 1000),
    });
  }, [flow, stepName, stepIndex, stepLabel]);

  const stepSkipped = useCallback(() => {
    noteOnboardingStepSkipped();
    capture('onboarding_step_skipped', { flow, step_name: stepName, step_index: stepIndex, step_label: stepLabel });
  }, [flow, stepName, stepIndex, stepLabel]);

  const backPressed = useCallback(() => {
    capture('onboarding_back_pressed', { flow, step_name: stepName, step_label: stepLabel });
  }, [flow, stepName, stepLabel]);

  // Customer.io only gets this for post-signup flows ('part_one' is the
  // pre-signup chat quiz — no identified user to email yet at that point).
  const noteAbandonedCio = (c: typeof currentRef.current) => {
    if (c.flow === 'part_one') return;
    trackCio('onboarding_abandoned', { flow: c.flow, step_name: c.stepName, step_index: c.stepIndex, step_label: c.stepLabel });
  };

  useEffect(() => navigation.addListener('beforeRemove', () => {
    const c = currentRef.current;
    capture('onboarding_abandoned', { flow: c.flow, step_name: c.stepName, step_index: c.stepIndex, step_label: c.stepLabel, reason: 'navigated_back' });
    noteAbandonedCio(c);
  }), [navigation]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return;
      const c = currentRef.current;
      capture('onboarding_abandoned', { flow: c.flow, step_name: c.stepName, step_index: c.stepIndex, step_label: c.stepLabel, reason: 'app_backgrounded' });
      noteAbandonedCio(c);
    });
    return () => sub.remove();
  }, []);

  return { stepCompleted, stepSkipped, backPressed };
}

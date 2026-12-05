import type { MusicMoment, MusicV2Setup } from '../../types/musicV2';

// Pure step-sequencing for the Music V2 setup wizard. The server only stores
// answers (MusicV2Setup) — there is no "current step" field in the backend
// contract (see the docx's Part 2c), so resuming always derives the step
// from which answers are still missing.

export type WizardStep = 'helps' | 'moments' | `picks:${MusicMoment}` | 'low_direction' | 'avoid' | 'offer_mode' | 'done';

export function momentOf(step: WizardStep): MusicMoment | null {
  return step.startsWith('picks:') ? (step.slice(6) as MusicMoment) : null;
}

export function stepsFor(setup: MusicV2Setup): WizardStep[] {
  if (setup.helps === 'no') return ['helps', 'done'];
  return [
    'helps',
    'moments',
    ...setup.moments.map((m) => `picks:${m}` as WizardStep),
    ...(setup.moments.includes('low') ? (['low_direction'] as WizardStep[]) : []),
    'avoid',
    'offer_mode',
    'done',
  ];
}

export function isSkippable(step: WizardStep): boolean {
  return step === 'moments' || step.startsWith('picks:') || step === 'low_direction' || step === 'avoid';
}

export function canContinue(setup: MusicV2Setup, step: WizardStep): boolean {
  if (step === 'helps') return setup.helps !== null;
  if (step === 'moments') return setup.moments.length > 0;
  const moment = momentOf(step);
  if (moment) return !!setup.picks[moment]?.length || setup.not_sure.includes(moment);
  if (step === 'low_direction') return setup.low_direction != null;
  if (step === 'avoid') return true;
  if (step === 'offer_mode') return setup.offer_mode !== null;
  return true;
}

export function nextStep(setup: MusicV2Setup, step: WizardStep): WizardStep {
  const steps = stepsFor(setup);
  const i = steps.indexOf(step);
  return steps[i + 1] ?? 'done';
}

export function previousStep(setup: MusicV2Setup, step: WizardStep): WizardStep {
  const steps = stepsFor(setup);
  const i = Math.max(0, steps.indexOf(step) - 1);
  return steps[i] ?? 'helps';
}

/** Where a resumed (or freshly started) setup picks back up. */
export function resumeStep(setup: MusicV2Setup, complete: boolean): WizardStep {
  if (complete) return 'done';
  for (const step of stepsFor(setup)) {
    if (step === 'done') return 'done';
    if (!canContinue(setup, step)) return step;
  }
  return 'done';
}

/** Mirrors the backend's own completion rule (see the docx's `complete` row). */
export function canComplete(setup: MusicV2Setup): boolean {
  if (!setup.helps) return false;
  if (setup.helps === 'no') return true;
  return setup.moments.length > 0 && !!setup.offer_mode;
}

export function emptyMusicV2Setup(): MusicV2Setup {
  return { helps: null, moments: [], picks: {}, not_sure: [], low_direction: null, avoid: [], offer_mode: null };
}

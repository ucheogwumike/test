import { HAPTIC_TIMES } from './introTimeline';

export type IntroHaptic = 'soft' | 'selection' | 'light' | 'medium' | 'heavy' | 'success';

/** Exactly two moments: the watch arrival and the closing reassurance. */
export const INTRO_HAPTIC_CUES: ReadonlyArray<{ at: number; kind: IntroHaptic }> = [
  { at: HAPTIC_TIMES[0], kind: 'heavy' },
  { at: HAPTIC_TIMES[1], kind: 'heavy' },
];

/** Kept independent of device APIs so cancellation and races can be tested. */
export function scheduleIntroHaptics({
  fire,
  isActive,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  timeScale = 1,
}: {
  fire: (kind: IntroHaptic) => void;
  isActive: () => boolean;
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
  timeScale?: number;
}) {
  if (!Number.isFinite(timeScale) || timeScale <= 0) {
    throw new RangeError('Intro haptic time scale must be finite and positive.');
  }
  let stopped = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const cancel = () => {
    stopped = true;
    timers.forEach((timer) => clearTimer(timer));
    timers.clear();
  };
  for (const cue of INTRO_HAPTIC_CUES) {
    const timer = setTimer(() => {
      timers.delete(timer);
      if (stopped) return;
      if (!isActive()) { cancel(); return; }
      fire(cue.kind);
    }, cue.at * timeScale);
    timers.add(timer);
  }
  return cancel;
}

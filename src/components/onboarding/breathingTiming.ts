/** Pure timeline for the short autoplay transition between "become" and "reading".
 *  One gentle coherent breath: five seconds in, five seconds out (six breaths per minute).
 *  Source: SIU School of Medicine, https://www.siumed.edu/gme/breath-wellness
 *  No counters, no rounds. Deterministic so it can be tested without timers. */
export const INHALE_MS = 5000;
export const HOLD_MS = 0;
export const EXHALE_MS = 5000;
export const TOTAL_MS = INHALE_MS + HOLD_MS + EXHALE_MS; // 10000
/** Reduced motion: a simple static fade, then advance. */
export const REDUCED_TOTAL_MS = 1000;

export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'done';
export const PHASES: { phase: Exclude<BreathPhase, 'done'>; start: number; duration: number }[] = [
  { phase: 'inhale', start: 0, duration: INHALE_MS },
  { phase: 'exhale', start: INHALE_MS + HOLD_MS, duration: EXHALE_MS },
];
/** The single word shown in the orb for each phase. */
export const CUE_LABEL: Record<BreathPhase, string> = { inhale: 'Inhale', hold: 'Hold', exhale: 'Exhale', done: '' };
/** Short, honest preparation messages, not diagnostic or scoring claims. */
export const PREPARATION_LABEL: Record<BreathPhase, string> = {
  inhale: 'Bringing your answers into focus.',
  hold: 'Looking for what connects them.',
  exhale: 'Turning what you shared into insights for you.',
  done: '',
};

export type BreathFrame = { phase: BreathPhase; phaseElapsed: number; phaseRemaining: number; progress: number };

export function breathAt(elapsedMs: number, total = TOTAL_MS): BreathFrame {
  const e = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  if (e >= total) return { phase: 'done', phaseElapsed: 0, phaseRemaining: 0, progress: 1 };
  if (total !== TOTAL_MS) return { phase: 'hold', phaseElapsed: e, phaseRemaining: total - e, progress: e / total };
  const p = PHASES.find((x) => e < x.start + x.duration) ?? PHASES[PHASES.length - 1];
  const phaseElapsed = e - p.start;
  return { phase: p.phase, phaseElapsed, phaseRemaining: p.duration - phaseElapsed, progress: e / total };
}

/** Orb scale target at the end of each phase (contraction on exhale). */
export const SCALE_AT: Record<BreathPhase, number> = { inhale: 1, hold: 1, exhale: 0.55, done: 0.55 };
export const REST_SCALE = 0.72;

/** Haptic cue to fire when crossing into `next` from `prev`. Only fresh boundaries, never catch-up replays. */
export function cueFor(prev: BreathPhase | null, next: BreathPhase): 'inhale' | 'exhale' | null {
  if (prev === next) return null;
  if (next === 'inhale' && prev === null) return 'inhale';
  if (next === 'exhale' && prev === 'inhale') return 'exhale';
  return null;
}

/** Monotonic active clock: accumulates only while running (backgrounding pauses it). `now` is injectable. */
export type BreathClock = { accumulated: number; startedAt: number | null };
export const newClock = (): BreathClock => ({ accumulated: 0, startedAt: null });
export const clockElapsed = (c: BreathClock, now: number) => c.accumulated + (c.startedAt == null ? 0 : Math.max(0, now - c.startedAt));
export const clockRun = (c: BreathClock, now: number): BreathClock => (c.startedAt == null ? { ...c, startedAt: now } : c);
export const clockPause = (c: BreathClock, now: number): BreathClock => (c.startedAt == null ? c : { accumulated: clockElapsed(c, now), startedAt: null });

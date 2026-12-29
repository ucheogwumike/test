export type SpeakingPace = 'slow' | 'normal' | 'fast';

// Everyday talk is roughly 120 to 160 words a minute. Outside these limits
// Reviel's spoken reply is allowed to follow along (the server decides how far).
const SLOW_BELOW = 110;
const FAST_ABOVE = 180;
const ENOUGH_WORDS = 6;
const ENOUGH_MS = 2000;

/**
 * How fast the person is talking, from the live transcript as it grows. Timed
 * from the first words heard to the last new word, so neither the wait before
 * they start nor the silence that ends the message counts. Too little to judge
 * by is 'normal'. Used for one reply only, never stored.
 */
export function createPaceMeter() {
  let first: { words: number; at: number } | null = null;
  let last: { words: number; at: number } | null = null;

  return {
    heard(transcript: string, at: number = Date.now()) {
      const words = transcript.trim().split(/\s+/).filter(Boolean).length;
      if (!words) return;
      if (!first) first = { words, at };
      if (!last || words > last.words) last = { words, at };
    },
    pace(): SpeakingPace {
      if (!first || !last) return 'normal';
      const words = last.words - first.words;
      const ms = last.at - first.at;
      if (words < ENOUGH_WORDS || ms < ENOUGH_MS) return 'normal';
      const perMinute = words / (ms / 60_000);
      return perMinute < SLOW_BELOW ? 'slow' : perMinute > FAST_ABOVE ? 'fast' : 'normal';
    },
  };
}

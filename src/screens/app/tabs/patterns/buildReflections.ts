import type { DailySignal } from './types';

// Turns the day's real signals into the Reflections tab copy: a daily
// overview, a "your day so far" note, and a short list of gentle next steps.
// The note's body prefers the live AI narrative when one has come back.

export interface Reflections {
  time: string;
  overview: { title: string; body: string; stats: { label: string; value: string }[] };
  dayCard: { lead: string; body: string; chips: { label: string; value: string }[] };
  stepsIntro: string;
  steps: { title: string; body: string }[];
}

const NUM_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

function firstSentence(text: string): string {
  const i = text.indexOf('. ');
  return i === -1 ? text : text.slice(0, i + 1);
}

export function formatClock(d: Date): string {
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function buildReflections(args: {
  signals: DailySignal[];
  firstName: string;
  aiNarrative: string | null;
  now: Date;
}): Reflections {
  const { signals, firstName, aiNarrative, now } = args;
  const byId = (id: string) => signals.find(s => s.id === id);
  const hrv = byId('hrv');
  const sleep = byId('sleep');
  const meetings = byId('meeting-density');
  const after = byId('after-hours');

  const watch = signals.filter(s => s.comparisonTone === 'watch');
  const support = signals.filter(s => s.comparisonTone === 'support' && s.baseline === 'real');

  // ── Overview ──────────────────────────────────────────────────────────────
  const title = watch.length >= 3
    ? 'A full day, holding a lot'
    : watch.length >= 1
      ? 'A day with a few things to notice'
      : support.length >= 1
        ? 'A steady day, with recovery in it'
        : 'A day still coming into focus';

  const phrases: string[] = [];
  if (sleep?.comparisonTone === 'support') phrases.push('You slept longer than usual.');
  else if (sleep?.comparisonTone === 'watch') phrases.push('You slept less than usual.');
  if (hrv?.comparisonTone === 'watch') phrases.push('Your body came into the day a little braced.');
  if (meetings?.comparisonTone === 'watch') phrases.push('The day has also had more switching and less space between demands.');
  if (after?.comparisonTone === 'watch') phrases.push('Work is reaching into your evening.');
  const body = phrases.slice(0, 3).join(' ') || 'This is what I can see so far from what you have connected. It will sharpen as more history builds.';

  const sleepDelta = sleep?.comparison.match(/^(\d+) min (above|below)/);
  const statCandidates: { label: string; value: string }[] = [];
  if (sleep) statCandidates.push({ label: 'Sleep', value: sleepDelta ? `${sleepDelta[2] === 'above' ? '+' : '−'}${sleepDelta[1]} min` : sleep.value });
  if (meetings) statCandidates.push({ label: 'Meetings', value: `${meetings.value} today` });
  if (after) statCandidates.push({ label: 'Evening', value: after.value === '0' ? 'None late' : `${after.value} late` });
  if (hrv) statCandidates.push({ label: 'HRV', value: hrv.value });
  const steps = byId('steps');
  if (steps) statCandidates.push({ label: 'Steps', value: steps.value });
  const screen = byId('screen-time');
  if (screen) statCandidates.push({ label: 'Screen', value: screen.value });

  // ── Day so far ────────────────────────────────────────────────────────────
  let lead: string;
  if (hrv?.comparisonTone === 'watch' && meetings?.comparisonTone === 'watch') {
    lead = 'today has been full of handoffs, and your body came into it slightly braced.';
  } else if (meetings?.comparisonTone === 'watch') {
    lead = 'today has asked a lot of your attention.';
  } else if (hrv?.comparisonTone === 'watch' || sleep?.comparisonTone === 'watch') {
    lead = 'your body may be asking for a slower day.';
  } else if (support.length >= 1) {
    lead = 'you have had some room to recover today.';
  } else {
    lead = 'here is how your day is looking so far.';
  }
  const dayLead = firstName ? `${firstName}, ${lead}` : lead[0].toUpperCase() + lead.slice(1);

  const priority = (s: DailySignal) => (s.comparisonTone === 'watch' ? 0 : s.comparisonTone === 'steady' ? 1 : 2);
  const ranked = [...signals].sort((a, b) => priority(a) - priority(b));
  const composed = ranked.slice(0, 3).map(s => firstSentence(s.meaning)).join(' ');
  const chipOrder = ['hrv', 'sleep', 'meeting-density', 'steps', 'screen-time', 'weather'];
  const chips = chipOrder
    .map(id => byId(id))
    .filter((s): s is DailySignal => Boolean(s))
    .slice(0, 3)
    .map(s => ({ label: s.label.replace(/ & UV$/, ''), value: s.value }));

  // ── Next steps ────────────────────────────────────────────────────────────
  const stepPool = ranked.filter(s => s.id !== 'weather' || ranked.length <= 2).slice(0, 4);
  const stepsIntro = `Here are ${NUM_WORDS[stepPool.length] ?? stepPool.length} small ${stepPool.length === 1 ? 'thing' : 'things'} that could help you finish the day without carrying all of it into tonight.`;

  return {
    time: formatClock(now),
    overview: { title, body, stats: statCandidates.slice(0, 3) },
    dayCard: { lead: dayLead, body: aiNarrative || composed, chips },
    stepsIntro,
    steps: stepPool.map(s => ({ title: s.stepTitle, body: s.guidance })),
  };
}

/* Pure helpers that turn actual onboarding answers into the three chapters of the profile story.
   Nothing here scores, ranks or estimates. Counts are only counts of options the person selected. */

export type StoryAnswers = {
  cope: string[]; copeTxt: string; trig: string[]; trigTxt: string; wish: string[]; show: string[];
  notice: string; noticeTxt: string; become: string;
};

export type NoticeStop = 0 | 1 | 2 | null;

export type Chapter =
  | { key: 'heavy'; title: string; sentence: string; meaning: string; pressures: string[]; become: string; ownWords: { label: string; text: string }[]; countNote: string }
  | { key: 'carry'; title: string; sentence: string; meaning: string; moves: string[]; notice: string; stop: NoticeStop; ownWords: { label: string; text: string }[]; countNote: string }
  | { key: 'helps'; title: string; sentence: string; meaning: string; threads: string[]; ownWords: { label: string; text: string }[]; countNote: string };

const ALL = 'All of these';
/** Supported show-up choices that "All of these" stands for. Must match the ShowUp step options. */
export const SHOW_UP_CHOICES = ['Tell me when I need to slow down', "Help me settle when I'm overwhelmed", 'Check in on me', "Help me understand what I'm feeling", 'Keep me connected to people I care about'] as const;
const count = (n: number, one: string, many: string, none: string) => (n === 0 ? none : n === 1 ? `1 ${one}` : `${n} ${many}`);

/** Where the person said they notice it, as a place on a qualitative path. Not a measurement. */
export const NOTICE_STOPS = ['As it starts', 'Near the top', 'After the crash'] as const;
export function noticeStop(notice: string): NoticeStop {
  if (notice === 'I notice immediately') return 0;
  if (notice === "Usually, but sometimes it's too late") return 1;
  if (notice === "I don't notice until I crash") return 2;
  return null;
}

/* Grounded, cautious meaning for each chapter. Interprets, never diagnoses: no severity, timing or certainty claims.
   Skipped answers stay open rather than guessed. */
const BECOME_MEANING: Record<string, string> = {
  "I keep pretending I'm okay": 'Looking fine on the outside while working hard on the inside is its own kind of load. That quiet effort is real, and here it does not need to be hidden.',
  'I shut everyone out': 'Going quiet can be a way of guarding the little energy that is left. It rarely means you stopped caring about the people around you.',
  'I overthink everything': 'Thinking through every possibility can be an attempt to prevent something going wrong. That constant effort can be exhausting, even when nothing looks wrong from the outside.',
  'I get irritated easily': 'When your capacity is stretched, small demands can feel much bigger. Irritability may be a sign that you need more room, not a definition of who you are.',
  'I need constant reassurance': 'Reaching for reassurance is how many people look for steady ground when it shifts. Wanting that steadiness makes sense.',
  "I don't know, I just feel different": 'Sensing a change before you can name it is still a real signal. The words can arrive later, at your pace.',
};
export function heavyMeaning(become: string, pressures: number): string {
  if (BECOME_MEANING[become]) return BECOME_MEANING[become];
  if (pressures > 1) return 'Several pressures at once can feed each other, so the weight may feel bigger than any one of them alone.';
  if (pressures === 1) return 'Naming even one pressure is a start. I won\u2019t assume what it means for you yet.';
  return 'You haven\u2019t named the weight yet, and that\u2019s fine. It can stay open for now.';
}
export function carryMeaning(stop: NoticeStop, moves: string[]): string {
  const outward = moves.includes("Pretend I'm fine") || moves.includes('Keep myself busy');
  const lead = outward ? 'Keeping going can make the strain harder to see, even for you. ' : '';
  if (stop === 0) return `${lead}Checking in with yourself early may fit the awareness you described. It can leave a little more room to choose.`;
  if (stop === 1) return `${lead}Noticing near the top still gives you a moment. Small, earlier signals might help widen it.`;
  if (stop === 2) return `${lead}If it tends to surface only after the crash, that isn\u2019t a failing. Gentle check-ins might help it show up a little sooner.`;
  return `${lead}Where you notice it is still open. We can learn that together, without guessing.`;
}
export function helpsMeaning(threads: string[]): string {
  if (!threads.length) return 'What helps can be found together, a little at a time.';
  if (threads.some((t) => /connected|check/i.test(t))) return 'Feeling accompanied seems to matter to you. I\u2019ll keep that in mind, without crowding you.';
  if (threads.includes('Give me space')) return 'Room seems to help, so I\u2019ll try to stay near without pressing.';
  if (threads.some((t) => /settle/i.test(t))) return 'Settling first seems to come before anything else for you. I\u2019ll start there.';
  return 'These are starting points, not rules. They can shift as I learn what actually helps.';
}

export function buildStory(a: StoryAnswers, lines: string[]): Chapter[] {
  const own = (label: string, t: string) => (t.trim() ? [{ label, text: t.trim() }] : []);
  const all = a.show.includes(ALL);
  const show = all ? [...SHOW_UP_CHOICES] : a.show.filter((x) => x !== ALL);
  const threads = [...a.wish, ...show];
  const unique = threads.filter((t, i) => threads.indexOf(t) === i);
  const pressures = [...a.trig];
  const moves = [...a.cope];
  return [
    {
      key: 'heavy', title: 'When it gets heavy', sentence: lines[0], meaning: heavyMeaning(a.become, pressures.length), pressures, become: a.become,
      ownWords: own('How it feels, in your words', a.trigTxt),
      countNote: count(pressures.length, 'pressure named', 'pressures named, none ranked', 'None named yet, and that is fine'),
    },
    {
      key: 'carry', title: 'How you carry it', sentence: lines[1], meaning: carryMeaning(noticeStop(a.notice), moves), moves, notice: a.notice, stop: noticeStop(a.notice),
      ownWords: [...own('What you do, in your words', a.copeTxt), ...own('How you notice, in your words', a.noticeTxt)],
      countNote: count(moves.length, 'thing you reach for', 'things you reach for', 'Left open'),
    },
    {
      key: 'helps', title: 'What helps', sentence: lines[2], meaning: helpsMeaning(unique), threads: unique,
      ownWords: [],
      countNote: all
        ? `${unique.length} ways, including all you asked for`
        : count(unique.length, 'way you asked me to show up', 'ways you asked me to show up', 'Left open, to find together'),
    },
  ];
}

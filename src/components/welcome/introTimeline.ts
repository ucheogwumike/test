/*
 * Real-time intro timeline (ms). Sequence:
 * dark -> CONNECTIONS (story 0..6300) -> centred CONVERSATION (story holds) ->
 * INSIGHT charts (story 6300..15000) ->
 * SUGGESTIONS (story 15000..18900) -> dark.
 * The approved 0..20000 story choreography is unchanged; storyAt/storyToReal map it.
 */
export const STORY_TOTAL = 20000;

export const DARK_HOLD = 400;
export const DARK_IN_END = 1100;

export const QUESTION = 'Why do I always feel like this on Sunday nights? Nothing even happened today.';
export const ANSWER =
  "You're right that it isn't today. Looking back over the last five weeks, Sunday evening is when the week ahead arrives all at once.";
export const ACKNOWLEDGEMENT = 'That sounds about right.';
/** Short progress captions for the intro demo, not live access to a viewer's data. */
export const CHAT_STATUS_LABELS = [
  'Reviewing sleep data',
  'Checking your calendar',
  'Looking at Screen Time',
  'Recalling past conversations',
] as const;
export const BUILDING_TITLE = "WHAT'S BUILDING";
export const BUILDING_NOTES = [
  'Saturday nights run about an hour short on sleep.',
  "Sunday is when you mention Monday's meetings, almost every week.",
  'Your phone stays in your hand later on Sundays than any other night.',
] as const;
export const REPLY_PROMPT =
  "So it's less about Sunday and more about carrying Monday a day early, on less sleep. Want to pick one thing to try tonight?";
export const CHAT_TIMESTAMP = 'Sunday, 8:15 pm';
export const COMPOSER_PLACEHOLDER = "Tell Reviel what's on your mind";

export const STORY_STOPS = [0, 6300, 15000, STORY_TOTAL] as const;
/** Real ms per story scene (0.88x connect, 0.99x charts, 0.935x tips). */
const SCENE_MS = [5544, 8613, 4675] as const;

/* 1 Connections */
export const CONNECT_START = 700;
export const CONNECT_END = CONNECT_START + SCENE_MS[0];

/* 2 Conversation */
export const CHAT_IN: [number, number] = [CONNECT_END - 100, CONNECT_END + 300];
/** Typing cadence unchanged so the existing wav stays in sync. */
export const TYPE_START = CONNECT_END + 500;
const CHAR_MS = 40;
const PAUSE_MS = 280;
export const CHAR_TIMES: readonly number[] = (() => {
  const out: number[] = [];
  let t = TYPE_START;
  for (let i = 0; i < QUESTION.length; i++) {
    out.push(t);
    const c = QUESTION[i];
    t += c === '?' || c === '.' ? PAUSE_MS : c === ' ' && QUESTION[i - 1] === '?' ? 90 : CHAR_MS;
  }
  return out;
})();
export const TYPE_END = CHAR_TIMES[CHAR_TIMES.length - 1] + 60;
export const SEND_AT = TYPE_END + 250;
export const SOURCES_AT = SEND_AT + 550;
export const STATUS_STEP_MS = 1250;
export const DOTS: [number, number] = [
  SOURCES_AT + CHAT_STATUS_LABELS.length * STATUS_STEP_MS - 600,
  SOURCES_AT + CHAT_STATUS_LABELS.length * STATUS_STEP_MS,
];
export const ANSWER_AT = DOTS[1];
/** These are parts of the same chat reply, not additional story scenes. */
export const BUILDING_AT = ANSWER_AT + 3000;
export const BUILDING_NOTE_OFFSETS = [1200, 2300, 3400] as const;
export const BUILDING_NOTE_ENTER = 360;
export const REPLY_PROMPT_AT = BUILDING_AT + 4600;
export const ACK_AT = REPLY_PROMPT_AT + 3600;
export const CHAT_OUT: [number, number] = [ACK_AT + 1900, ACK_AT + 2300];

/* 3 Insight charts */
export const INSIGHT_START = CHAT_OUT[1] + 100;
export const INSIGHT_END = INSIGHT_START + SCENE_MS[1];

/* 4 Suggestions follow insights immediately, with no removed-scene hold. */
export const SUGGEST_START = INSIGHT_END;

const SEG_REAL = [CONNECT_START, INSIGHT_START, SUGGEST_START] as const;

export function storyToReal(story: number) {
  const s = Math.max(0, Math.min(STORY_TOTAL, story));
  const i = s < STORY_STOPS[1] ? 0 : s < STORY_STOPS[2] ? 1 : 2;
  return SEG_REAL[i] + (s - STORY_STOPS[i]) / (STORY_STOPS[i + 1] - STORY_STOPS[i]) * SCENE_MS[i];
}

/** UI-thread-safe: story holds at 6300 during chat. */
export function storyAt(real: number) {
  'worklet';
  if (real <= CONNECT_START) return 0;
  if (real < CONNECT_END) return (real - CONNECT_START) / SCENE_MS[0] * 6300;
  if (real < INSIGHT_START) return 6300;
  if (real < INSIGHT_START + SCENE_MS[1]) return 6300 + (real - INSIGHT_START) / SCENE_MS[1] * 8700;
  return Math.min(STORY_TOTAL, 15000 + (real - SUGGEST_START) / SCENE_MS[2] * 5000);
}

const CUT_STORY = 18900;
export const DARK_OUT_START = storyToReal(CUT_STORY) - 150;
export const DARK_OUT_END = DARK_OUT_START + 700;
export const INTRO_TOTAL = DARK_OUT_END + 300;

/** Back-compat aliases for the story-clock stage. */
export const MIDDLE_START = CONNECT_START;
export const MIDDLE_IN: [number, number] = [CONNECT_START, CONNECT_START + 400];
export const MIDDLE_OUT: [number, number] = [DARK_OUT_START, DARK_OUT_END];

/** Real-ms haptic cues: watch arrival (story 1400) and the tips shake (story 18500). */
export const HAPTIC_TIMES = [storyToReal(1400), storyToReal(18500)] as const;

export function charsAt(elapsed: number) {
  let n = 0;
  while (n < CHAR_TIMES.length && CHAR_TIMES[n] <= elapsed) n++;
  return n;
}

export const GROUNDING_PROMPTS = [
  'Feel what is around you.',
  'Let your ears open.',
  'Notice one thing that feels steady.',
  'Take a slow breath.',
];

export const PERSPECTIVE_QUESTIONS = [
  {
    eyebrow: 'ONE',
    question: 'What thought is on your mind right now?',
    placeholder: 'Write what comes to mind…',
  },
  {
    eyebrow: 'TWO',
    question: 'What is this thought making you feel or believe?',
    placeholder: 'Write what comes to mind…',
  },
  {
    eyebrow: 'THREE',
    question: 'What do you need right now?',
    placeholder: 'Write what comes to mind…',
  },
];

export interface PerspectiveAnswers {
  q1: string;
  q2: string;
  q3: string;
}

// Sent silently to REVIEL after the Perspective exercise is completed, so the
// conversation can continue from the person's own answers. "[PERSPECTIVE_RESPONSES]"
// keeps this out of the user-facing chat/history (see HistoryTab's isSystemQuery).
export function buildPerspectiveFollowupMessage(answers: PerspectiveAnswers): string {
  return `[PERSPECTIVE_RESPONSES]
The person has just completed the Perspective questions. Continue the conversation from their answers. Do not repeat the questions or list the answers back.

Q1. What thought is on your mind right now?
A1: ${answers.q1}

Q2. What is this thought making you feel or believe?
A2: ${answers.q2}

Q3. What do you need right now?
A3: ${answers.q3}`;
}

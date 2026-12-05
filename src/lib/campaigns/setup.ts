import type { CampaignKind } from './catalog';

/**
 * Ported from the Replit export's `@workspace/campaigns` package
 * (lib/campaigns/src/setup.ts) — framework-agnostic, no RN imports.
 */
export type CampaignSetup = Record<string, string>;
export type SetupChoice = { id: string; label: string; detail?: string; target?: number };
export type SetupQuestion = { id: string; title: string; help: string; choices: SetupChoice[] };

/** Questions describe an action, not a universal numerical goal and alarm. */
export const CAMPAIGN_SETUPS: Partial<Record<CampaignKind, SetupQuestion[]>> = {
  movement: [
    { id: 'movement', title: 'What feels good for your body?', help: 'Keep it gentle. Choose something comfortable for you.', choices: [
      { id: 'walk', label: 'A gentle walk' }, { id: 'stretch', label: 'Some easy stretches' }, { id: 'own', label: 'Movement my way', detail: 'Seated or standing, whatever suits you' },
    ] },
    { id: 'moment', title: 'Where could it fit?', help: 'A familiar moment can make a small change easier. This does not set an alarm.', choices: [
      { id: 'lunch', label: 'Around lunch' }, { id: 'work', label: 'After my day winds down' }, { id: 'flexible', label: 'Whenever I have room' },
    ] },
    { id: 'target', title: 'What feels doable this week?', help: 'A little across the day is enough. Connected activity records total active time, not which movement you chose.', choices: [
      { id: '15', label: 'A gentle start', detail: 'About 15 active minutes across the day', target: 15 },
      { id: '20', label: 'A little more room', detail: 'About 20 active minutes across the day', target: 20 },
      { id: '25', label: 'A longer moment', detail: 'About 25 active minutes across the day', target: 25 },
    ] },
  ],
  meetings: [
    { id: 'moment', title: 'Where do you need breathing room?', help: 'Choose the part of your meeting days that feels most crowded.', choices: [
      { id: 'morning', label: 'Between morning meetings' }, { id: 'afternoon', label: 'Between afternoon meetings' }, { id: 'either', label: 'Wherever meetings run together' },
    ] },
    { id: 'target', title: 'How much space could you protect?', help: 'One unbooked gap on meeting days. You make the calendar change; I will not move or decline meetings for you.', choices: [
      { id: '5', label: 'A quick breather', detail: '5 minutes between meetings', target: 5 },
      { id: '10', label: 'A little time to reset', detail: '10 minutes between meetings', target: 10 },
      { id: '15', label: 'Room to step away', detail: '15 minutes between meetings', target: 15 },
    ] },
  ],
  rhythm: [
    { id: 'target', title: 'How close could bedtime stay?', help: 'Keep a little closer to the night before, without cutting sleep short.', choices: [
      { id: '60', label: 'Within an hour', target: 60 }, { id: '45', label: 'Within 45 minutes', target: 45 }, { id: '30', label: 'Within half an hour', target: 30 },
    ] },
    { id: 'windDown', title: 'What could help you wind down?', help: 'One familiar step is enough. No perfect evening routine needed.', choices: [
      { id: 'lights', label: 'Dim the lights' }, { id: 'prepare', label: 'Get ready for tomorrow' }, { id: 'quiet', label: 'Make a little quiet time' },
    ] },
    { id: 'reminder', title: 'Would a wind-down reminder help?', help: 'Optional. This is a nudge to wind down, not a fixed bedtime.', choices: [
      { id: 'none', label: 'No reminder' }, { id: '21:00', label: 'At 9 PM' }, { id: '22:00', label: 'At 10 PM' },
    ] },
  ],
  morning: [
    { id: 'first', title: 'What would you like to start with?', help: 'Before getting pulled into your phone, make room for one small thing.', choices: [
      { id: 'breakfast', label: 'Breakfast without scrolling' }, { id: 'freshAir', label: 'A little fresh air' }, { id: 'quiet', label: 'A quiet moment to myself' },
    ] },
    { id: 'target', title: 'How much space could you make?', help: 'Keep the things you need your phone for. Make a little room in your first hour, not a drastic change.', choices: [
      { id: '35', label: 'A small start', detail: 'Up to 35 minutes on my phone', target: 35 },
      { id: '30', label: 'A little more time for me', detail: 'Up to 30 minutes on my phone', target: 30 },
      { id: '25', label: 'More of the morning to myself', detail: 'Up to 25 minutes on my phone', target: 25 },
    ] },
  ],
  reset: [
    { id: 'cue', title: 'When would a pause help most?', help: 'Try one short guided breathing pause when this moment comes. No daily quota or alarm.', choices: [
      { id: 'overwhelmed', label: 'When things feel like too much' }, { id: 'between', label: 'Between demanding tasks' }, { id: 'evening', label: 'When I need to settle in the evening' },
    ] },
  ],
};

export function setupQuestions(kind: CampaignKind): SetupQuestion[] { return CAMPAIGN_SETUPS[kind] ?? []; }

/** Accept only complete, known choices. */
export function resolveSetup(kind: CampaignKind, input: unknown): { answers: CampaignSetup; target: number; reminderTime: string | null; action: string } | null {
  const questions = setupQuestions(kind);
  if (!questions.length || !input || typeof input !== 'object' || Array.isArray(input)) return null;
  const answers = input as CampaignSetup;
  if (Object.keys(answers).length !== questions.length ||
    questions.some(q => !q.choices.some(choice => choice.id === answers[q.id]))) return null;
  const chosen = (id: string) => questions.find(q => q.id === id)?.choices.find(choice => choice.id === answers[id]);
  const target = kind === 'reset' ? 1 : chosen('target')?.target;
  if (target == null) return null;
  const label = (id: string) => chosen(id)!.label.toLowerCase();
  let action: string;
  if (kind === 'movement') action = `Make room for ${label('movement')} ${answers.moment === 'lunch' ? 'around lunch' : answers.moment === 'work' ? 'as your day winds down' : 'when it suits you'}, aiming for ${target} active minutes across the day.`;
  else if (kind === 'meetings') action = `Protect one ${target}-minute gap ${answers.moment === 'morning' ? 'between morning meetings' : answers.moment === 'afternoon' ? 'between afternoon meetings' : 'where meetings run together'} on meeting days. You choose what to change in your calendar.`;
  else if (kind === 'rhythm') action = `${chosen('windDown')!.label} as you wind down. Keep bedtime within ${target} minutes of the night before, without cutting sleep short.`;
  else if (kind === 'morning') action = `Make room for ${label('first')}. Aim for ${target} minutes or less on your phone in your first hour.`;
  else action = `Take a short guided breathing pause ${answers.cue === 'overwhelmed' ? 'when things feel like too much' : answers.cue === 'between' ? 'between demanding tasks' : 'when you need to settle in the evening'}. Come back when it helps, without a daily quota.`;
  return { answers: { ...answers }, target, reminderTime: kind === 'rhythm' && answers.reminder !== 'none' ? answers.reminder : null, action };
}

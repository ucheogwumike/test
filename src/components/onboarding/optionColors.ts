import colors from '../../constants/colors';

// Reuse the welcome pills' muted palette. Colours are visual associations, not scores.
type Tone = 'carryWork' | 'carryMoney' | 'carryFamily' | 'carrySleep' | 'carryDeadlines'
  | 'carryHealth' | 'carryCare' | 'carryRelationship' | 'carryResponsibility' | 'carryEverything';

const GROUPS: Record<Tone, readonly string[]> = {
  carryWork: ['Work', 'Work or school', 'Keep myself busy', 'Software engineer', 'Shift work', 'Midday'],
  carryMoney: ['Money', 'Help me figure things out', 'Help me understand what I’m feeling', "Help me understand what I'm feeling"],
  carryFamily: ['Family', 'A family member', 'My partner', 'Barely'],
  carrySleep: ['Sleep it off', 'Disappear for a while', 'Give me space', 'Night shift nurse', 'Overnight', 'I shut everyone out', 'Loneliness'],
  carryDeadlines: ['Uncertainty about my future', 'I overthink everything', 'Studying', 'A chaplain or faith leader', 'Evening'],
  carryHealth: ['Well', 'Health', 'Help me settle', "Help me settle when I'm overwhelmed", 'I notice immediately', 'A therapist'],
  carryCare: ['Caregiving', 'Family caregiver', 'Poorly', 'Listen without judging me', 'Just check on me', 'Check in on me', 'I need constant reassurance'],
  carryRelationship: ['Relationships', 'A relationship', 'A friend', 'Talk to someone', 'Keep me connected to people I care about'],
  carryResponsibility: ['Okay', 'Distract me', 'Retired', 'Early morning', 'I get irritated easily', 'Tell me when I need to slow down', "Usually, but sometimes it's too late"],
  carryEverything: ['Something else', "Honestly, I don't know", "Pretend I'm fine", "I keep pretending I'm okay", "I don't notice until I crash", "I'm honestly not sure", "I don't know, I just feel different", "Something I can't name yet", 'Nobody right now', 'All of these', 'It Varies'],
};

export const ANSWER_TONES: Readonly<Record<string, Tone>> = Object.fromEntries(
  Object.entries(GROUPS).flatMap(([tone, labels]) => labels.map((label) => [label, tone as Tone])),
);

export function optionColor(label: string, multiple = true): string {
  return multiple ? colors[ANSWER_TONES[label] ?? 'carryEverything'] : colors.sand;
}

/** Opaque tonal glass: the selected surface must not inherit the page hue. */
export function selectedOptionColors(color: string): [string, string, string] {
  const lift = (amount: number) => '#' + [1, 3, 5].map((at) => {
    const channel = parseInt(color.slice(at, at + 2), 16);
    return Math.round(channel + (255 - channel) * amount).toString(16).padStart(2, '0');
  }).join('');
  return [lift(0.4), lift(0.16), lift(0.24)];
}

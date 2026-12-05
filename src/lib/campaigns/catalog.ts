/**
 * Campaign content and measurement rules.
 * Ported from the Replit export's `@workspace/campaigns` package
 * (lib/campaigns/src/catalog.ts) — framework-agnostic, no RN imports.
 */
export type MetricCampaignKind = 'evening' | 'movement' | 'meetings' | 'rhythm' | 'morning' | 'reset';
export type CampaignKind = MetricCampaignKind | 'people';
export type MetricCampaignDefinition = {
  title: string; observation: string; action: string; question: string; help: string;
  metric: string; source: string; unit: string; direction: 'less' | 'more';
  period: 'day' | 'night'; activity: string; outcome: string;
  baseline: number; target: number; choices: number[]; times: string[];
};

export const METRIC_CAMPAIGNS: Record<MetricCampaignKind, MetricCampaignDefinition> = {
  evening: {
    title: 'A little less late scrolling',
    observation: 'You told me mornings felt harder after evenings spent longer on your phone.',
    action: 'Try putting your phone aside a little earlier for the next seven nights.',
    question: 'Your evening limit?', help: 'Start small. A few minutes less can be enough for this week.',
    metric: 'Evening phone use', source: 'Connected screen time', unit: 'minutes', direction: 'less',
    period: 'night', activity: 'evening phone use', outcome: 'Did your mornings feel easier?',
    baseline: 90, target: 75, choices: [], times: ['19:00', '20:00', '21:00'],
  },
  movement: {
    title: 'A little room to move',
    observation: 'Your activity records show about 12 active minutes a day lately. Would a little gentle movement fit into your day?',
    action: 'Make a little time to walk, stretch or move in a way that suits you.',
    question: 'How much movement feels doable?', help: 'A short, comfortable start is enough. Choose what fits your body and your day.',
    metric: 'Active minutes', source: 'Connected activity', unit: 'minutes', direction: 'more',
    period: 'day', activity: 'daily active time', outcome: 'Did a little movement help your day feel better?',
    baseline: 12, target: 15, choices: [15, 20, 25], times: ['08:00', '13:00', '18:00'],
  },
  meetings: {
    title: 'Space between meetings',
    observation: 'Your calendar has had several back-to-back meetings, with only about 4 minutes between them. Could we leave one small gap?',
    action: 'Leave one unbooked break between meetings on days you have them.',
    question: 'How much space could you leave?', help: 'Choose one small gap. I can notice calendar space, but only you know whether it felt restful.',
    metric: 'Calendar breathing room', source: 'Connected calendar', unit: 'minutes', direction: 'more',
    period: 'day', activity: 'your clearest gap between meetings', outcome: 'Did that extra space make busy days feel easier?',
    baseline: 4, target: 10, choices: [5, 10, 15], times: ['08:00', '09:00', '12:00'],
  },
  rhythm: {
    title: 'A steadier sleep rhythm',
    observation: 'Your sleep records show bedtime shifting by about 75 minutes from one night to the next. Would a gentler rhythm help?',
    action: 'Try a smaller shift in bedtime from one night to the next, without cutting your sleep short.',
    question: 'What bedtime shift feels manageable?', help: 'Keep bedtime a little closer to the night before. This is not a reason to get less sleep.',
    metric: 'Bedtime shift', source: 'Connected sleep', unit: 'minutes', direction: 'less',
    period: 'night', activity: 'the shift in bedtime from the previous night', outcome: 'Did a steadier bedtime help you feel more rested?',
    baseline: 75, target: 45, choices: [60, 45, 30], times: ['20:00', '21:00', '22:00'],
  },
  morning: {
    title: 'A slower start',
    observation: 'Your screen-time records show about 40 minutes on your phone in the first hour of the day. Would you like a little more of that hour for yourself?',
    action: 'Spend a little less of your first hour on your phone.',
    question: 'How much morning phone time feels right?', help: 'Keep the things you need your phone for. This is about a little space, not a perfect morning.',
    metric: 'First-hour phone use', source: 'Connected screen time', unit: 'minutes', direction: 'less',
    period: 'day', activity: 'phone use in your first hour', outcome: 'Did your mornings feel less rushed?',
    baseline: 40, target: 30, choices: [35, 30, 25], times: ['07:00', '08:00', '09:00'],
  },
  reset: {
    title: 'A quiet reset',
    observation: 'You have mentioned feeling overwhelmed on busy days. Would a short breathing pause give you a little space?',
    action: 'Take a short guided breathing pause when it suits you.',
    question: 'How many small pauses fit your day?', help: 'Each is a short guided breathing practice. One is enough to begin.',
    metric: 'Breathing pauses', source: 'Guided breathing you completed', unit: 'pauses', direction: 'more',
    period: 'day', activity: 'completed breathing pauses per day', outcome: 'Did these pauses help you feel more settled?',
    baseline: 0, target: 1, choices: [1, 2, 3], times: ['09:00', '13:00', '19:00'],
  },
};

export const NEW_CAMPAIGN_KINDS = ['movement', 'meetings', 'rhythm', 'morning', 'reset'] as const;
export type NewCampaignKind = typeof NEW_CAMPAIGN_KINDS[number];
export function isNewCampaignKind(kind: string): kind is NewCampaignKind {
  return (NEW_CAMPAIGN_KINDS as readonly string[]).includes(kind);
}
export function metricDefinition(kind: CampaignKind) { return kind === 'people' ? undefined : METRIC_CAMPAIGNS[kind]; }
export function shortUnit(unit: string) { return unit === 'minutes' ? 'min' : unit; }
export function metricValue(value: number) { return Number.isInteger(value) ? String(value) : value.toFixed(1); }

export function commitmentText(campaign: { kind: CampaignKind; target: number | null; unit: string; setup?: Record<string, string> }) {
  if (campaign.target == null) return 'Not chosen yet';
  const definition = metricDefinition(campaign.kind);
  if (!definition) return 'Time for your people';
  if (campaign.kind === 'reset') return campaign.setup ? 'A pause when I need one' : `${campaign.target} ${campaign.target === 1 ? 'pause' : 'pauses'} a day`;
  return `${campaign.target} ${shortUnit(campaign.unit)} ${definition.direction === 'more' ? 'or more' : 'or less'}`;
}

export function achievementText(campaign: { kind: CampaignKind; kept: number[] }) {
  const count = campaign.kept.length;
  const noun = campaign.kind === 'evening' ? count === 1 ? 'evening' : 'evenings'
    : campaign.kind === 'rhythm' ? count === 1 ? 'night' : 'nights'
      : campaign.kind === 'people' ? count === 1 ? 'step' : 'steps'
        : count === 1 ? 'day' : 'days';
  return `${count} ${noun} ${campaign.kind === 'people' ? 'done' : campaign.kind === 'meetings' ? 'with calendar space' : campaign.kind === 'reset' ? 'with a breathing pause' : 'within your commitment'}`;
}

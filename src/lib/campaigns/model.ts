import {
  METRIC_CAMPAIGNS, isNewCampaignKind, metricDefinition, metricValue, type CampaignKind,
} from './catalog';
import type { CampaignSetup } from './setup';

/**
 * Campaign types and client-side read helpers. Ported from the Replit
 * export's `@workspace/campaigns` package (lib/campaigns/src/index.ts), which
 * also contained a local `transition()` state machine for an offline/preview
 * mode. That machine is gone — the server (`/api/campaign/v2/*`, see
 * src/api/campaigns.ts and campaignSlice.ts) is now the only place
 * `CampaignState` is computed or changed. What's left here are the plain
 * types the server's JSON matches, plus pure functions that *read* that state
 * to drive the UI (eligibility, goal choices, display text) — none of them
 * mutate or fabricate state.
 */

export type CampaignStatus = 'offered' | 'active' | 'read' | 'declined';
export type Learning = { id: string; title: string; detail: string };
export type Campaign = {
  id: string; kind: CampaignKind; status: CampaignStatus; title: string;
  observation: string; action: string; baseline: number | null; target: number | null;
  unit: string; offeredDay: number; startedDay: number | null;
  kept: number[]; answered: number[]; wearable: number[];
  readText: string | null; readViewed: boolean; readings: { night: number; value: number }[];
  goalConfirmed?: boolean; reminderTime?: string | null; readDay?: number;
  peoplePath?: 'voice' | 'commitment' | null; continuationOf?: string;
  outcome?: 'helped' | 'not_helped';
  setup?: CampaignSetup;
};
export type Commitment = { text: string; dueAt: string; remindAt: string; done: boolean; reminded: boolean };
export type CampaignState = {
  version: 1; firstSeen: string; day: number; hour: number; timeZone: string;
  campaign: Campaign | null; history: Campaign[]; learning: Learning[];
  lastOfferDay: number; offerSeen: boolean; evidenceReady: boolean; serviceError: boolean;
  commitment: Commitment | null; noteInvited: boolean; noteKept: boolean;
  billingAt: string | null; billingViewed: boolean; provider: 'unconnected' | 'apple' | 'google' | 'stripe';
  saveOfferShown: boolean; saveAccepted: boolean; cancelled: boolean;
  shareEnabled: boolean; shareCreated: boolean; friendBegan: boolean; events: string[];
};
export type CampaignAction =
  | { type: 'recordPractice'; campaignId: string; practiceId: string }
  | { type: 'outcome'; campaignId: string; helped: boolean }
  | { type: 'invite'; campaignId?: string; prompt?: string }
  | { type: 'keepNote'; campaignId?: string }
  | { type: 'deleteCampaign'; campaignId: string }
  | { type: 'shareCreate'; note?: string; includeNote?: boolean }
  | { type: 'decline' | 'read' | 'nextOffer' | 'continueGoal' | 'seenOffer' | 'confirmCommitment' | 'reminded' | 'billingViewed' | 'cancelContinue' | 'saveAccept' | 'cancelFinish' }
  | { type: 'start'; target?: number; reminderTime?: string | null; setup?: CampaignSetup; peoplePath?: 'voice' | 'commitment' }
  | { type: 'commitGoal'; target: number; reminderTime: string | null; setup?: CampaignSetup }
  | { type: 'choosePath'; path: 'voice' | 'commitment' }
  | { type: 'answer'; yes: boolean }
  | { type: 'commitment'; text: string; dueAt: string; remindAt: string };

/** The "nothing from the server yet" shape — used before the first
 * `GET /state` resolves, and as the fallback when it fails outright. */
export function initialState(now = new Date()): CampaignState {
  return {
    version: 1, firstSeen: now.toISOString(), day: 1, hour: now.getHours(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    campaign: null, history: [], learning: [], lastOfferDay: -7,
    offerSeen: false, evidenceReady: false, serviceError: false,
    commitment: null, noteInvited: false, noteKept: false,
    billingAt: null, billingViewed: false, provider: 'unconnected',
    saveOfferShown: false, saveAccepted: false, cancelled: false,
    shareEnabled: false, shareCreated: false, friendBegan: false, events: [],
  };
}

/** Modest choices derived from an existing baseline, not client-supplied evidence. */
export function goalOptions(campaign: Campaign): number[] {
  if (campaign.kind !== 'evening') return metricDefinition(campaign.kind)?.choices ?? [];
  const baseline = campaign.baseline;
  if (baseline == null || baseline <= 1) return [];
  const step = baseline >= 30 ? 5 : 1;
  if (campaign.continuationOf && campaign.target != null) {
    return [campaign.target + step, campaign.target, campaign.target - step].filter(value => value > 0);
  }
  const choices = [0.9, 0.85, 0.8].map(factor => Math.round(baseline * factor / step) * step);
  if (campaign.target != null && (campaign.target < baseline || campaign.continuationOf)) choices.unshift(campaign.target);
  return [...new Set(choices)].filter(value => value > 0 &&
    (value < baseline && value >= baseline * 0.7 || !!campaign.continuationOf && value === campaign.target)).sort((a, b) => b - a);
}

/** A negative answer is not permission to keep lowering someone's goal.
 * Only a modest, achieved change with connected evidence can offer an adjustment.
 * This is a product rule about next steps, not a clinical interpretation.
 */
export function campaignFollowUp(campaign: Campaign): 'keep' | 'adjust' | 'observe' {
  if (campaign.outcome === 'helped') return 'keep';
  if (campaign.outcome !== 'not_helped' || campaign.kind === 'people' ||
    campaign.baseline == null || campaign.baseline <= 0 || campaign.target == null ||
    campaign.readings.length < 3) return 'observe';
  const average = campaign.readings.reduce((sum, reading) => sum + reading.value, 0) / campaign.readings.length;
  const increasing = metricDefinition(campaign.kind)!.direction === 'more';
  const plannedChange = increasing ? campaign.target - campaign.baseline : campaign.baseline - campaign.target;
  const recordedChange = increasing ? average - campaign.baseline : campaign.baseline - average;
  const smallChange = campaign.baseline * 0.15;
  return plannedChange > 0 && plannedChange <= smallChange &&
    recordedChange > 0 && recordedChange <= smallChange && (increasing ? average >= campaign.target : average <= campaign.target)
    ? 'adjust' : 'observe';
}
export function campaignDay(state: CampaignState) {
  return state.campaign?.startedDay == null ? 0 : Math.min(7, Math.max(1, state.day - state.campaign.startedDay + 1));
}
export function readReady(state: CampaignState) {
  const c = state.campaign;
  return !!c && (c.status === 'active' || c.status === 'read') &&
    // Never take away a reflection someone already saved under the earlier rule.
    ((c.status === 'read' && c.readViewed && !!c.readText) ||
      (c.startedDay != null && state.day - c.startedDay >= 7) ||
      (c.kind === 'people' && (state.noteKept || !!state.commitment?.done || c.kept.length > 0)));
}
export function eligibleOffer(state: CampaignState) {
  const c = state.campaign;
  return !state.serviceError && c?.status === 'offered' &&
    (c.kind === 'people' ? state.day >= 10 : state.day >= 3 && state.evidenceReady) &&
    state.hour >= 8 && state.hour < 21;
}
export function morningDue(state: CampaignState) {
  const c = state.campaign;
  if (!c || c.kind !== 'evening' || (c.status !== 'active' && c.status !== 'read') || c.startedDay == null) return false;
  const night = state.day - c.startedDay;
  return night >= 1 && night <= 7 && state.hour >= 6 && state.hour < 12 &&
    !c.answered.includes(night) && !c.wearable.includes(night);
}
/** Client-side fallback only — the server always fills `campaign.readText`
 * once a week is read, so this is for the brief gap (if any) before that's
 * reflected locally, not a replacement for the server's own copy. */
export function summary(state: CampaignState): string {
  const c = state.campaign;
  if (!c) return '';
  if (c.kind === 'people') return state.noteKept
    ? 'You kept a familiar voice to return to. That support is here whenever you need it.'
    : state.commitment?.done || c.kept.length > 0
      ? 'You made time for someone who matters to you. You can choose to make space for that again.'
      : 'This week made a little room for reaching out. You can choose another moment when it suits you.';
  if (isNewCampaignKind(c.kind)) {
    const definition = METRIC_CAMPAIGNS[c.kind];
    const count = c.readings.length;
    const average = count ? c.readings.reduce((sum, item) => sum + item.value, 0) / count : null;
    if (c.kind === 'reset' && c.setup) {
      const total = c.readings.reduce((sum, item) => sum + item.value, 0);
      return `This week, you completed ${total} guided breathing ${total === 1 ? 'pause' : 'pauses'} across ${c.kept.length} ${c.kept.length === 1 ? 'day' : 'days'}. ${c.action} These are the pauses you completed, not a measure of how you felt.`;
    }
    const comparison = average != null
      ? `Across ${count} recorded ${definition.period === 'night' ? 'nights' : 'days'}, ${definition.activity} averaged ${metricValue(Math.round(average * 10) / 10)} ${c.unit}${c.baseline != null ? `, compared with ${c.baseline} before this week` : ''}.`
      : 'There are not enough recorded days to compare this week yet.';
    const context = c.kind === 'meetings' ? ' This describes space in your calendar, not whether you took a break.'
      : c.kind === 'reset' ? ' These are guided pauses you completed, not a measure of how you felt.' : '';
    return `${c.setup ? `${c.action} ` : ''}${comparison} Your commitment was ${c.target} ${c.unit} ${definition.direction === 'more' ? 'or more' : 'or less'}. You met it on ${c.kept.length} ${definition.period === 'night' ? 'nights' : 'days'}.${context}`;
  }
  const values = c.readings.map(item => item.value);
  const mean = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
  const unit = c.unit || 'minutes';
  const change = mean != null
    ? `Across ${values.length} recorded ${values.length === 1 ? 'night' : 'nights'}, your evening phone use averaged ${mean} ${unit}${c.baseline != null ? `, compared with ${c.baseline} ${unit} before this week` : ''}. `
    : 'There is not enough connected data to compare this week yet. ';
  const aim = c.target != null ? `Your aim was ${c.target} ${unit} or less. ` : '';
  return `${change}${aim}You met your aim on ${c.kept.length} ${c.kept.length === 1 ? 'evening' : 'evenings'}.`;
}

export function valueItems(state: CampaignState): Learning[] {
  return state.learning;
}
export function knowsWidth(state: CampaignState): number {
  return state.learning.length ? 0.12 + 0.8 * (1 - Math.exp(-state.learning.length / 9)) : 0;
}
export function validState(value: unknown): value is CampaignState {
  if (!value || typeof value !== 'object') return false;
  const s = value as CampaignState;
  return s.version === 1 && Number.isFinite(s.day) && Array.isArray(s.learning) &&
    Array.isArray(s.events) && Array.isArray(s.history) && typeof s.firstSeen === 'string' &&
    (s.campaign == null || (Array.isArray(s.campaign.kept) && Array.isArray(s.campaign.answered) &&
      Array.isArray(s.campaign.wearable) && Array.isArray(s.campaign.readings)));
}

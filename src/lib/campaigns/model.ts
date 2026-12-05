import {
  METRIC_CAMPAIGNS, NEW_CAMPAIGN_KINDS, isNewCampaignKind, metricDefinition, metricValue, type CampaignKind,
} from './catalog';
import { resolveSetup, type CampaignSetup } from './setup';

/**
 * Campaign state machine. Ported from the Replit export's
 * `@workspace/campaigns` package (lib/campaigns/src/index.ts).
 *
 * This app has no live campaign backend yet (see campaignSlice.ts), so
 * `transition` always runs in `preview` mode here — every action the export
 * gated behind "preview-only" (advance, setHour, completeExample, share,
 * cancel, save-offer, connectPreview, setTimeZone, setProvider) is reachable,
 * because the whole feature is, for now, the export's "preview" mode made
 * permanent rather than a parallel path to a real server-persisted state.
 */

export type CampaignStatus = 'offered' | 'active' | 'read' | 'declined';
export type Scenario = 'day3' | 'early' | 'insufficient' | 'active' | 'midweek' | 'morning' | 'wearable' | 'read' | 'incomplete' | 'declined' | 'people' | 'people-no-data' | 'voice' | 'commitment' | 'billing' | 'cancel' | 'repeat-cancel' | 'sharing' | 'history' | 'continuation' | 'error' | 'movement' | 'meetings' | 'rhythm' | 'morning-start' | 'reset';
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
  | { type: 'invite' | 'keepNote'; campaignId?: string }
  | { type: 'deleteCampaign'; campaignId: string }
  | { type: 'decline' | 'read' | 'nextOffer' | 'continueGoal' | 'seenOffer' | 'confirmCommitment' | 'reminded' | 'billingViewed' | 'cancelContinue' | 'saveAccept' | 'cancelFinish' | 'shareCreate' | 'shareBegin' }
  | { type: 'start'; target?: number; reminderTime?: string | null; setup?: CampaignSetup; peoplePath?: 'voice' | 'commitment' }
  | { type: 'commitGoal'; target: number; reminderTime: string | null; setup?: CampaignSetup }
  | { type: 'choosePath'; path: 'voice' | 'commitment' }
  | { type: 'answer'; yes: boolean }
  | { type: 'commitment'; text: string; dueAt: string; remindAt: string }
  | { type: 'advance'; days: number }
  | { type: 'setHour'; hour: number }
  | { type: 'connectPreview' }
  | { type: 'completeExample' }
  | { type: 'setTimeZone'; timeZone: string }
  | { type: 'setProvider'; provider: CampaignState['provider'] };

export const SCENARIOS: { id: Scenario; title: string; detail: string; route: 'offer' | 'story' | 'knows' | 'billing' | 'cancel' | 'share' | 'history' | 'hub' }[] = [
  ...NEW_CAMPAIGN_KINDS.map(kind => ({
    id: kind === 'morning' ? 'morning-start' as const : kind,
    title: METRIC_CAMPAIGNS[kind].title, detail: 'Starts on Presence', route: 'offer' as const,
  })),
  { id: 'day3', title: 'First offer', detail: 'Day 3, enough evidence, Start or Not this week', route: 'offer' },
  { id: 'early', title: 'Before day three', detail: 'No premature offer', route: 'hub' },
  { id: 'insufficient', title: 'Not enough information', detail: 'No guessed observation or campaign', route: 'hub' },
  { id: 'active', title: 'An active week', detail: 'Card, story, progress and Knows You', route: 'story' },
  { id: 'midweek', title: 'Five nights into the week', detail: 'Keep your progress; the final reflection waits for all seven nights', route: 'story' },
  { id: 'morning', title: 'Morning without a wearable', detail: 'Connected screen-time progress, without another question', route: 'story' },
  { id: 'wearable', title: 'A confirmed wearable night', detail: 'Progress from evidence, no repeat question', route: 'story' },
  { id: 'read', title: 'A completed seven-night week', detail: 'Compare your result with your aim, then choose what comes next', route: 'story' },
  { id: 'incomplete', title: 'A week with fewer kept nights', detail: 'A neutral summary, no lost progress', route: 'story' },
  { id: 'continuation', title: 'Continue the same goal', detail: 'Reflect, choose another week and keep the previous read', route: 'story' },
  { id: 'history', title: 'Past campaign weeks', detail: 'Revisit a saved week and its own numbers', route: 'history' },
  { id: 'declined', title: 'Not this week', detail: 'No card or follow-up, next week stays available', route: 'hub' },
  { id: 'people', title: 'Your people offer', detail: 'Week 2, available even after declining Week 1', route: 'offer' },
  { id: 'people-no-data', title: 'Your people without first-week data', detail: 'An optional day 10 offer, even without connected sources or a first campaign', route: 'offer' },
  { id: 'voice', title: 'A voice from someone you trust', detail: 'Start on Presence, then choose a voice-note invitation', route: 'story' },
  { id: 'commitment', title: 'A personal commitment', detail: 'Start on Presence, then choose Reach Out', route: 'story' },
  { id: 'billing', title: 'Your two weeks', detail: 'Personal value and a pre-billing notice', route: 'billing' },
  { id: 'cancel', title: 'First cancellation', detail: 'Value, one optional offer, easy cancellation', route: 'cancel' },
  { id: 'repeat-cancel', title: 'A later cancellation', detail: 'No repeated save offer', route: 'cancel' },
  { id: 'sharing', title: 'Share a week', detail: 'Private preview and recipient experience', route: 'share' },
  { id: 'error', title: 'Campaign service unavailable', detail: 'Reflections stays usable without the card', route: 'hub' },
];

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

export function makeOffer(kind: CampaignKind, day: number): Campaign {
  const definition = metricDefinition(kind);
  return {
    id: `${kind}-${day}`, kind, status: 'offered',
    title: definition?.title ?? 'Your people',
    observation: definition?.observation ?? 'Support can be as simple as hearing from someone you trust. Would you like to make time for that?',
    action: definition?.action ?? 'Keep a voice note from someone you trust, or make time to reach out.',
    baseline: definition?.baseline ?? null, target: definition?.target ?? null,
    unit: definition?.unit ?? '', offeredDay: day, startedDay: null,
    kept: [], answered: [], wearable: [], readings: [], readText: null, readViewed: false,
    goalConfirmed: false, reminderTime: null, peoplePath: null,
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
function applyGoal(campaign: Campaign, target: number | undefined, reminderTime: string | null | undefined, setup?: CampaignSetup) {
  if (setup !== undefined) {
    const resolved = resolveSetup(campaign.kind, setup);
    if (!resolved || target !== resolved.target || reminderTime !== resolved.reminderTime) return false;
    campaign.target = resolved.target; campaign.reminderTime = resolved.reminderTime;
    campaign.setup = resolved.answers; campaign.action = resolved.action; campaign.goalConfirmed = true;
    return true;
  }
  if (typeof target !== 'number' || !goalOptions(campaign).includes(target) ||
    typeof reminderTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) return false;
  campaign.target = target; campaign.reminderTime = reminderTime; campaign.goalConfirmed = true;
  campaign.action = campaign.kind === 'evening' ? `Aim for ${target} ${campaign.unit} or less of evening phone use, for seven nights.`
    : campaign.kind === 'reset' ? `Make room for ${target} short breathing ${target === 1 ? 'pause' : 'pauses'} a day.`
      : campaign.kind === 'movement' ? `Make time for ${target} active minutes a day, moving in a way that suits you.`
        : campaign.kind === 'meetings' ? `Leave one gap of ${target} minutes between meetings on days you have them.`
          : campaign.kind === 'rhythm' ? `Keep bedtime within ${target} minutes of the night before, without cutting your sleep short.`
            : `Keep phone use in your first hour to ${target} minutes or less.`;
  return true;
}
function applyPeoplePath(campaign: Campaign, path: 'voice' | 'commitment' | undefined) {
  if (path !== 'voice' && path !== 'commitment') return false;
  campaign.peoplePath = path;
  campaign.action = path === 'voice'
    ? 'Invite someone you trust and keep their private voice note.'
    : 'Make time to reach out, with one reminder at the time you choose.';
  return true;
}
/** Preserve already saved intent when loading profiles created before goal questions. */
export function restoreState(input: CampaignState): CampaignState {
  const state: CampaignState = JSON.parse(JSON.stringify(input));
  const c = state.campaign;
  if (c?.kind === 'people' && !c.peoplePath) {
    if (state.commitment) { c.peoplePath = 'commitment'; c.goalConfirmed = true; }
    else if (state.noteInvited || state.noteKept) { c.peoplePath = 'voice'; c.goalConfirmed = true; }
  }
  if (c && c.kind !== 'people' && c.goalConfirmed == null &&
    (c.kept.length || c.answered.length || c.wearable.length || c.readings.length)) c.goalConfirmed = true;
  return state;
}
function credit(state: CampaignState, learning: Learning) {
  if (!state.learning.some(item => item.id === learning.id)) state.learning.push(learning);
}
function record(state: CampaignState, name: string) {
  if (!state.events.includes(name)) state.events.push(name);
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
/** Week two needs no inferred health pattern. Do not replace an active week or re-offer a declined people campaign. */
export function offerPeopleIfDue(state: CampaignState): CampaignState {
  if (state.serviceError || state.day < 10 || state.day - state.lastOfferDay < 7 ||
    state.events.includes('campaign_deleted:people') ||
    (state.campaign && state.campaign.status !== 'declined') ||
    state.campaign?.kind === 'people' || state.history.some(c => c.kind === 'people')) return state;
  return transition(state, { type: 'nextOffer' });
}
export function morningDue(state: CampaignState) {
  const c = state.campaign;
  if (!c || c.kind !== 'evening' || (c.status !== 'active' && c.status !== 'read') || c.startedDay == null) return false;
  const night = state.day - c.startedDay;
  return night >= 1 && night <= 7 && state.hour >= 6 && state.hour < 12 &&
    !c.answered.includes(night) && !c.wearable.includes(night);
}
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

/** Explicit example data only. Never called for live profiles or used to infer feelings. */
function fillExampleReadings(state: CampaignState) {
  const c = state.campaign;
  if (!c || c.kind === 'people' || c.status !== 'active' || !c.goalConfirmed || c.startedDay == null || c.target == null) return;
  const definition = metricDefinition(c.kind)!;
  const through = Math.min(7, Math.max(0, state.day - c.startedDay));
  const offsets = [-4, -8, 3, -2, -6, 4, -3];
  for (let night = 1; night <= through; night++) {
    // No meetings on the example weekend: an empty calendar is not a missed commitment.
    if (c.kind === 'meetings' && night > 5) continue;
    if (c.readings.some(reading => reading.night === night) || c.answered.includes(night)) continue;
    const offset = c.kind === 'evening' ? offsets[night - 1]
      : c.kind === 'reset' ? [0, 0, -1, 1, 0, -1, 0][night - 1]
        : definition.direction === 'more' ? [-2, 2, 1, -1, 3, -3, 2][night - 1]
          : [5, -5, -2, 3, -4, 2, -3][night - 1];
    const value = Math.max(c.kind === 'reset' ? 0 : 1, c.target + offset);
    c.readings.push({ night, value });
    if ((c.kind === 'evening' || c.kind === 'movement' || c.kind === 'rhythm') && !c.wearable.includes(night)) c.wearable.push(night);
    if ((definition.direction === 'more' ? value >= c.target : value <= c.target) && !c.kept.includes(night)) c.kept.push(night);
  }
  c.readings.sort((a, b) => a.night - b.night);
  c.kept.sort((a, b) => a - b);
}

/** Same transitions power the isolated preview and persisted live state. */
export function transition(input: CampaignState, action: CampaignAction, preview = true): CampaignState {
  const s = restoreState(input);
  const c = s.campaign;
  switch (action.type) {
    case 'deleteCampaign': {
      // Target an exact saved campaign, never whichever campaign happens to be current.
      const current = c?.id === action.campaignId;
      const removed = current ? c : s.history.find(item => item.id === action.campaignId);
      if (!removed || (removed.status !== 'active' && removed.status !== 'read')) break;
      s.history = s.history.filter(item => item.id !== removed.id);
      s.learning = s.learning.filter(item => ![
        `read:${removed.id}`, `commitment:${removed.id}`,
        `campaign-start:${removed.id}`, `voice-kept:${removed.id}`,
      ].includes(item.id));
      s.events = s.events.filter(event => !event.split(':').includes(removed.id));
      // Keep only a kind-level suppression, so refresh cannot recreate a deleted invitation.
      record(s, `campaign_deleted:${removed.kind}`);
      if (current) {
        s.campaign = null; s.offerSeen = true;
        s.commitment = null; s.noteInvited = false; s.noteKept = false;
        s.shareCreated = false; s.friendBegan = false;
      }
      const remaining = [s.campaign, ...s.history].filter((item): item is Campaign => !!item && item.startedDay != null);
      // Older profiles used shared learning IDs. Preserve them if another saved week still supports them.
      s.learning = s.learning.filter(item =>
        (item.id !== 'campaign-start' || remaining.length > 0) &&
        (item.id !== 'voice-kept' || remaining.some(item => item.kind === 'people' && item.peoplePath === 'voice' && item.kept.length > 0)));
      break;
    }
    case 'start':
      if (!eligibleOffer(s) || !c) break;
      if (c.kind !== 'people' && !applyGoal(c, action.target, action.reminderTime, action.setup)) break;
      if (c.kind === 'people') {
        if (!applyPeoplePath(c, action.peoplePath)) break;
        c.goalConfirmed = true;
      }
      c.status = 'active'; c.startedDay = s.day; s.offerSeen = true;
      credit(s, { id: 'campaign-start', title: 'A step you chose', detail: 'You chose to try one small action, in your own time.' });
      record(s, `campaign_accepted:${c.id}`); break;
    case 'commitGoal':
      if (!c || c.kind === 'people' || c.status !== 'active' || c.kept.length || c.answered.length || c.readings.length || c.wearable.length) break;
      if (c.goalConfirmed === true && s.day !== c.startedDay) break;
      if (applyGoal(c, action.target, action.reminderTime, action.setup)) record(s, `campaign_goal_chosen:${c.id}`);
      break;
    case 'choosePath':
      if (c?.kind !== 'people' || c.status !== 'active' || s.commitment || s.noteInvited || s.noteKept) break;
      applyPeoplePath(c, action.path);
      break;
    case 'decline':
      if (c?.status !== 'offered') break;
      c.status = 'declined'; s.offerSeen = true;
      record(s, `campaign_declined:${c.id}`); break;
    case 'seenOffer':
      s.offerSeen = true; if (c) record(s, `campaign_offer_opened:${c.id}`); break;
    case 'answer': {
      if (!morningDue(s) || !c || c.startedDay == null) break;
      const night = s.day - c.startedDay;
      c.answered.push(night);
      if (action.yes && !c.kept.includes(night)) c.kept.push(night);
      record(s, `campaign_check_in:${c.id}:${night}:self_report`);
      break;
    }
    case 'read':
      if (!readReady(s) || !c) break;
      if (c.readText == null) { c.readText = summary(s); c.readDay = s.day; }
      c.readViewed = true; c.status = 'read';
      credit(s, { id: `read:${c.id}`, title: 'A week you reflected on', detail: c.title });
      record(s, `campaign_read_viewed:${c.id}`); break;
    case 'outcome':
      if (!c || c.id !== action.campaignId || c.status !== 'read' || c.outcome != null || typeof action.helped !== 'boolean') break;
      c.outcome = action.helped ? 'helped' : 'not_helped';
      record(s, `campaign_outcome:${c.id}:${action.helped ? 'yes' : 'no'}`);
      break;
    case 'nextOffer':
      if (s.day - s.lastOfferDay < 7 || (c && c.status !== 'read' && c.status !== 'declined')) break;
      if (s.day < 3 || (!s.evidenceReady && s.day < 10)) break;
      // Sample numerical goals are preview fixtures, never live campaign evidence.
      if (!preview && s.day < 10) break;
      if (c) s.history.push(c);
      // Week two is available even if Week one was passed or incomplete.
      s.campaign = makeOffer(s.day >= 10 ? 'people' : 'evening', s.day);
      s.lastOfferDay = s.day; s.offerSeen = false;
      s.commitment = null; s.noteInvited = false; s.noteKept = false;
      break;
    case 'continueGoal': {
      if (!c || c.status !== 'read' || !c.outcome || campaignFollowUp(c) === 'observe' || s.day - s.lastOfferDay < 7) break;
      const values = c.readings.map(reading => reading.value);
      const average = values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : c.baseline;
      s.history.push(c);
      s.campaign = {
        ...c, id: `${c.kind}-${s.day}`, status: 'offered', offeredDay: s.day, startedDay: null,
        continuationOf: c.id, baseline: average, goalConfirmed: false, reminderTime: null,
        observation: c.kind === 'people'
          ? c.outcome === 'helped' ? 'Make space for that support again, in a way that suits you.' : 'Let us try a different way to make time for support.'
          : isNewCampaignKind(c.kind)
          ? `Last week you tried ${c.title.toLowerCase()}. Would you like to keep the habit, in a way that suits you?`
          : values.length
          ? `Last week your evening phone use averaged ${average} ${c.unit}. Would you like another week with this goal?`
          : 'Would you like another week with the same small goal?',
        kept: [], answered: [], wearable: [], readings: [], readText: null, readViewed: false,
      };
      delete s.campaign.readDay;
      delete s.campaign.outcome;
      s.lastOfferDay = s.day; s.offerSeen = false;
      s.commitment = null; s.noteInvited = false; s.noteKept = false;
      record(s, `campaign_continue_offered:${c.id}`);
      break;
    }
    case 'invite':
      if (c?.kind === 'people' && c.status === 'active' && c.peoplePath === 'voice' && (!action.campaignId || action.campaignId === c.id)) { s.noteInvited = true; record(s, `people_invite:${c.id}`); } break;
    case 'keepNote':
      if (c?.kind === 'people' && c.status === 'active' && c.peoplePath === 'voice' && (!action.campaignId || action.campaignId === c.id) && (!preview || s.noteInvited)) {
        s.noteKept = true;
        if (!c.kept.includes(1)) c.kept.push(1);
        credit(s, { id: 'voice-kept', title: 'A familiar voice', detail: 'You chose to keep a private note from someone you trust.' });
        record(s, `people_note_kept:${c.id}`);
      } break;
    case 'commitment': {
      const due = Date.parse(action.dueAt), reminder = Date.parse(action.remindAt);
      if (c?.kind !== 'people' || c.peoplePath !== 'commitment' || c.status !== 'active' || s.commitment?.done || !action.text.trim() ||
        !Number.isFinite(due) || !Number.isFinite(reminder) || reminder > due) break;
      s.commitment = { text: action.text.trim().slice(0, 160), dueAt: action.dueAt, remindAt: action.remindAt, done: false, reminded: false };
      c.action = s.commitment.text;
      record(s, `people_commitment:${c.id}`); break;
    }
    case 'confirmCommitment':
      if (c?.kind !== 'people' || c.peoplePath !== 'commitment' || c.status !== 'active') break;
      if (s.commitment) s.commitment.done = true;
      if (!c.kept.includes(1)) c.kept.push(1);
      credit(s, { id: `commitment:${c.id}`, title: 'Time for your people', detail: 'You followed through on a commitment to reach out.' });
      record(s, `people_commitment_kept:${c.id}`); break;
    case 'recordPractice': {
      if (c?.kind !== 'reset' || c.status !== 'active' || !c.goalConfirmed || c.startedDay == null ||
        c.id !== action.campaignId || typeof action.practiceId !== 'string' ||
        !/^breath-[a-z0-9-]{8,100}$/.test(action.practiceId)) break;
      const night = s.day - c.startedDay + 1;
      const event = `practice:${c.id}:${action.practiceId}`;
      if (night < 1 || night > 7 || s.events.includes(event)) break;
      const existing = c.readings.find(reading => reading.night === night);
      if (existing) existing.value += 1;
      else c.readings.push({ night, value: 1 });
      const value = c.readings.find(reading => reading.night === night)!.value;
      if (c.target != null && value >= c.target && !c.kept.includes(night)) c.kept.push(night);
      record(s, event);
      break;
    }
    case 'reminded':
      if (s.commitment) s.commitment.reminded = true; break;
    case 'billingViewed': s.billingViewed = true; record(s, 'trial_end_viewed'); break;
    case 'cancelContinue':
      record(s, 'cancel_value_viewed');
      if (preview) { s.saveOfferShown = true; record(s, 'cancel_offer_viewed'); } break;
    case 'saveAccept':
      if (preview && s.saveOfferShown) { s.saveAccepted = true; record(s, 'cancel_offer_accepted'); } break;
    case 'cancelFinish':
      if (preview) { s.cancelled = true; record(s, 'cancel_completed'); } break;
    case 'shareCreate':
      if (preview && s.shareEnabled && c) { s.shareCreated = true; record(s, `campaign_share_preview:${c.kind}`); } break;
    case 'shareBegin':
      if (preview && s.shareCreated) s.friendBegan = true; break;
    case 'advance':
      if (preview) {
        s.day = Math.max(1, s.day + Math.max(0, Math.min(30, action.days)));
        s.hour = 9;
        fillExampleReadings(s);
      } break;
    case 'completeExample':
      // Explicit isolated completion includes sample connected data, never live evidence.
      if (preview && c?.status === 'active' && c.startedDay != null && c.goalConfirmed) {
        s.day = Math.max(s.day, c.startedDay + 7);
        s.hour = 9;
        fillExampleReadings(s);
        return transition(s, { type: 'read' }, true);
      }
      break;
    case 'setHour': if (preview) s.hour = Math.max(0, Math.min(23, Math.floor(action.hour))); break;
    case 'connectPreview':
      if (preview) credit(s, { id: 'connection-screen', title: 'A source you connected', detail: 'You connected screen time to understand your evenings.' });
      break;
    case 'setTimeZone':
      if (preview) {
        try { new Intl.DateTimeFormat('en', { timeZone: action.timeZone }).format(); s.timeZone = action.timeZone; }
        catch { /* Invalid zone leaves the known-good clock intact. */ }
      } break;
    case 'setProvider': if (preview) s.provider = action.provider; break;
  }
  return s;
}

/** Sample fixtures never enter the live state or API. */
export function scenarioState(id: Scenario, now = new Date()): CampaignState {
  const s = initialState(now);
  s.day = 3; s.hour = 10; s.evidenceReady = true;
  s.campaign = makeOffer('evening', 3); s.lastOfferDay = 3;
  const newKind = id === 'morning-start' ? 'morning' : id !== 'morning' && isNewCampaignKind(id) ? id : null;
  if (newKind) {
    s.campaign = makeOffer(newKind, 3);
    return s;
  }
  if (id === 'early') { s.day = 1; s.campaign = null; s.evidenceReady = false; return s; }
  if (id === 'insufficient') { s.evidenceReady = false; s.campaign = null; return s; }
  if (id === 'people-no-data') {
    const withoutData = initialState(now);
    withoutData.day = 10; withoutData.hour = 10;
    return offerPeopleIfDue(withoutData);
  }
  if (id === 'day3') return s;
  if (id === 'declined') return transition(s, { type: 'decline' }, true);
  let result = transition(s, { type: 'start', target: 75, reminderTime: '21:00' }, true);
  result.day = 6; result.hour = 9;
  result.campaign!.kept = [1, 2]; result.campaign!.answered = [1, 2];
  result.campaign!.answered = [];
  result.campaign!.wearable = [1, 2];
  result.campaign!.readings = [{ night: 1, value: 72 }, { night: 2, value: 69 }];
  if (id === 'wearable') {
    result.campaign!.kept.push(3); result.campaign!.wearable = [1, 2, 3];
    result.campaign!.readings = [{ night: 1, value: 72 }, { night: 2, value: 69 }, { night: 3, value: 74 }];
  }
  if (['midweek', 'read', 'billing', 'cancel', 'repeat-cancel', 'sharing', 'history', 'continuation'].includes(id)) {
    const midweek = id === 'midweek';
    result.day = midweek ? 8 : 10; result.campaign!.kept = [1, 2, 3, 4, 5];
    result.campaign!.answered = [];
    result.campaign!.wearable = midweek ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7];
    result.campaign!.readings = (midweek ? [72, 69, 74, 70, 73] : [72, 69, 74, 70, 73, 100, 90]).map((value, i) => ({ night: i + 1, value }));
  }
  if (id === 'incomplete') {
    result.day = 10;
    result.campaign!.wearable = [1, 2, 3, 4, 5, 6, 7];
    result.campaign!.readings = [72, 69, 88, 86, 95, 89, 83].map((value, i) => ({ night: i + 1, value }));
  }
  if (id === 'history' || id === 'continuation') {
    result = transition(result, { type: 'read' }, true);
    result.day = 10;
    if (id === 'history') result = transition(result, { type: 'nextOffer' }, true);
  }
  if (['people', 'voice', 'commitment'].includes(id)) {
    result.day = 10; result.history = [result.campaign!];
    result.campaign = makeOffer('people', 10); result.lastOfferDay = 10; result.offerSeen = false;
    if (id !== 'people') result = transition(result, { type: 'start', peoplePath: id === 'voice' ? 'voice' : 'commitment' }, true);
  }
  if (['billing', 'cancel', 'repeat-cancel'].includes(id)) {
    result = transition(result, { type: 'read' }, true);
    result.day = 14; result.noteKept = true;
    credit(result, { id: 'pattern-evenings', title: 'One pattern you recognised', detail: 'You recognised a connection between later phone use and heavier mornings.' });
    credit(result, { id: 'voice-kept', title: 'A familiar voice', detail: 'You kept a private voice note.' });
    result.billingAt = new Date(now.getTime() + 86400000).toISOString();
    result.provider = 'apple';
  }
  if (id === 'repeat-cancel') result.saveOfferShown = true;
  if (id === 'sharing') result.shareEnabled = true;
  if (id === 'error') result.serviceError = true;
  return result;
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

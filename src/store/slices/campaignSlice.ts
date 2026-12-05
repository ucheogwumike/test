import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import {
  initialState as freshCampaignState, scenarioState, transition, validState,
  type CampaignAction, type CampaignState, type CampaignSetup, type Scenario,
} from '../../lib/campaigns';
import { campaignStore } from '../../lib/campaignStore';
import { cancelCampaignReminders, scheduleCampaignReminder, scheduleGoalReminders } from '../../lib/campaigns/campaignNotifications';

/**
 * Campaign feature state — ported from the Replit export's CampaignContext.tsx,
 * re-architected as a Redux slice (this app has no React Context for feature
 * state; everything else lives in slices) and persisted locally via
 * campaignStore instead of a live `/api/campaigns/state` + `/api/campaigns/action`
 * backend, which does not exist yet for this app.
 *
 * The export drew a hard line between a persisted "live" campaign (real
 * backend, real reminders) and an ephemeral "preview" one (local fixtures
 * only, used for QA/demo). Since there is no live backend to persist
 * against, this slice *is* that preview mode, made permanent: `transition`
 * always runs with `preview = true`, so every demo-only action (advance,
 * setHour, completeExample, cancelFinish, shareCreate, …) works, and
 * `loadScenario` is simply how a fresh example campaign gets loaded. Device
 * reminders (campaignNotifications.ts) are real, on-device functionality
 * independent of any backend, so they are not stubbed — committing a goal or
 * a commitment schedules an actual local notification.
 */

function errorMessage(error: unknown, fallback = 'That change could not be saved. Please try again.') {
  return error instanceof Error && error.message ? error.message : fallback;
}

interface CampaignSliceState {
  data: CampaignState | null;
  scenario: Scenario;
  ready: boolean;
  pending: boolean;
  error: string | null;
}

const initialSliceState: CampaignSliceState = {
  data: null, scenario: 'day3', ready: false, pending: false, error: null,
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

/** Loads the persisted campaign state, or starts fresh (no campaign offered yet). */
export const hydrateCampaign = createAsyncThunk<CampaignState>(
  'campaign/hydrate',
  async () => {
    const saved = await campaignStore.get();
    return saved ?? freshCampaignState();
  },
);

/** Loads one of the example scenarios — the "Try a campaign" entry points on
 * the Patterns screen, and the full scenario picker, both go through this. */
export const loadScenario = createAsyncThunk<{ scenario: Scenario; state: CampaignState }, Scenario>(
  'campaign/loadScenario',
  async (id) => {
    const state = scenarioState(id);
    await campaignStore.save(state);
    return { scenario: id, state };
  },
);

/** Generic state transition — mirrors CampaignContext's `act()`. */
export const campaignAct = createAsyncThunk<CampaignState, CampaignAction>(
  'campaign/act',
  async (action, { getState, rejectWithValue }) => {
    const current = (getState() as { campaign: CampaignSliceState }).campaign.data ?? freshCampaignState();
    const next = transition(current, action, true);
    try {
      await campaignStore.save(next);
      return next;
    } catch (cause) {
      return rejectWithValue(errorMessage(cause));
    }
  },
);

export const resetCampaign = createAsyncThunk<CampaignState>(
  'campaign/reset',
  async () => {
    const state = freshCampaignState();
    await campaignStore.save(state);
    return state;
  },
);

export const deleteCampaign = createAsyncThunk<
  CampaignState, { campaignId: string }, { rejectValue: string }
>(
  'campaign/delete',
  async ({ campaignId }, { getState, dispatch, rejectWithValue }) => {
    const current = (getState() as { campaign: CampaignSliceState }).campaign.data;
    const selected = current?.campaign?.id === campaignId ? current.campaign : current?.history.find(item => item.id === campaignId);
    if (!selected || (selected.status !== 'active' && selected.status !== 'read')) {
      return rejectWithValue('This campaign is no longer available. Refresh and try again.');
    }
    try {
      await cancelCampaignReminders(selected.kind, campaignId, current?.campaign?.id === campaignId);
    } catch {
      return rejectWithValue('Your campaign has not been deleted because its reminders could not be stopped. Please try again.');
    }
    try {
      const next = await dispatch(campaignAct({ type: 'deleteCampaign', campaignId })).unwrap();
      if (next.campaign?.id === campaignId || next.history.some(item => item.id === campaignId)) {
        return rejectWithValue('The campaign could not be deleted. Please refresh and try again.');
      }
      return next;
    } catch (cause) {
      return rejectWithValue(`${errorMessage(cause)} Your campaign is still saved, but its device reminders have been stopped.`);
    }
  },
);

export const commitGoal = createAsyncThunk<
  CampaignState,
  { target: number; reminderTime: string | null; starting: boolean; setup?: CampaignSetup },
  { rejectValue: string }
>(
  'campaign/commitGoal',
  async ({ target, reminderTime, starting, setup }, { dispatch, rejectWithValue }) => {
    const next = await dispatch(campaignAct({ type: starting ? 'start' : 'commitGoal', target, reminderTime, ...(setup ? { setup } : {}) })).unwrap();
    if (next.campaign?.status !== 'active' || next.campaign.target !== target || next.campaign.reminderTime !== reminderTime ||
      (setup && Object.keys(setup).some(key => next.campaign?.setup?.[key] !== setup[key]))) {
      return rejectWithValue(starting
        ? 'This week could not be started right now. Your answers are still here, so you can try again.'
        : 'Your aim could not be changed now. Your current plan is unchanged.');
    }
    try {
      if (reminderTime) await scheduleGoalReminders(target, next.campaign.unit ?? 'minutes', reminderTime, next.campaign.id, next.campaign.action);
      else await cancelCampaignReminders(next.campaign.kind, next.campaign.id);
    } catch {
      // Reminder scheduling is best-effort — the goal itself is already saved.
    }
    return next;
  },
);

export const scheduleCommitment = createAsyncThunk<
  CampaignState, { text: string; dueAt: string; remindAt: string }, { rejectValue: string }
>(
  'campaign/scheduleCommitment',
  async ({ text, dueAt, remindAt }, { dispatch, rejectWithValue }) => {
    const due = Date.parse(dueAt), reminder = Date.parse(remindAt);
    if (!text.trim() || !Number.isFinite(due) || !Number.isFinite(reminder) || reminder <= Date.now() || reminder > due) {
      return rejectWithValue('Choose a future reminder, no later than your commitment.');
    }
    const next = await dispatch(campaignAct({ type: 'commitment', text, dueAt, remindAt })).unwrap();
    if (next.commitment?.text !== text.trim().slice(0, 160) || next.commitment.dueAt !== dueAt) {
      return rejectWithValue('Your plan could not be saved. Your answers are still here, so you can try again.');
    }
    try {
      await scheduleCampaignReminder(text.trim(), new Date(remindAt), next.campaign!.id);
    } catch (cause) {
      return rejectWithValue(`Your commitment was saved, but the device reminder was not scheduled. ${errorMessage(cause)}`);
    }
    return next;
  },
);

// ─── Slice ────────────────────────────────────────────────────────────────────

const campaignSlice = createSlice({
  name: 'campaign',
  initialState: initialSliceState,
  reducers: {
    clearCampaignError: (state) => { state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateCampaign.fulfilled, (s, a: PayloadAction<CampaignState>) => { s.data = a.payload; s.ready = true; })
      .addCase(loadScenario.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(loadScenario.fulfilled, (s, a) => { s.pending = false; s.data = a.payload.state; s.scenario = a.payload.scenario; s.ready = true; })
      .addCase(loadScenario.rejected, (s, a) => { s.pending = false; s.error = errorMessage(a.error); })

      .addCase(resetCampaign.fulfilled, (s, a) => { s.data = a.payload; s.ready = true; })

      .addCase(campaignAct.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(campaignAct.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(campaignAct.rejected, (s, a) => { s.pending = false; s.error = (a.payload as string) ?? errorMessage(a.error); })

      .addCase(deleteCampaign.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(deleteCampaign.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(deleteCampaign.rejected, (s, a) => { s.pending = false; s.error = (a.payload as string) ?? errorMessage(a.error); })

      .addCase(commitGoal.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(commitGoal.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(commitGoal.rejected, (s, a) => { s.pending = false; s.error = (a.payload as string) ?? errorMessage(a.error); })

      .addCase(scheduleCommitment.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(scheduleCommitment.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(scheduleCommitment.rejected, (s, a) => { s.pending = false; s.error = (a.payload as string) ?? errorMessage(a.error); });
  },
});

export const { clearCampaignError } = campaignSlice.actions;
export default campaignSlice.reducer;
export { validState as isValidCampaignState };

import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import axios from 'axios';
import {
  initialState as freshCampaignState, validState,
  type CampaignAction, type CampaignState, type CampaignSetup,
} from '../../lib/campaigns';
import type { LiveCampaignState } from '../../types/campaigns';
import { campaignsApi } from '../../api/campaigns';
import { cancelCampaignReminders, scheduleCampaignReminder, scheduleGoalReminders } from '../../lib/campaigns/campaignNotifications';

/**
 * Campaign feature state — ported from the Replit export's CampaignContext.tsx,
 * re-architected as a Redux slice (this app has no React Context for feature
 * state; everything else lives in slices). All state is read from and
 * written to the server (`/api/campaign/v2/*`, see src/api/campaigns.ts).
 */

/** What `campaignAct` resolves to: the fresh state, plus — cancelFinish
 * only — the server's one-off `step`/`manageUrl`/`endsAt` from the action
 * response itself (not part of GET /state). */
type CampaignActResult = CampaignState & Partial<LiveCampaignState> & {
  step?: 'done' | 'app_store'; manageUrl?: string; endsAt?: string;
};

function errorMessage(error: unknown, fallback = 'That change could not be saved. Please try again.') {
  if (axios.isAxiosError(error)) return error.response?.data?.message ?? fallback;
  return error instanceof Error && error.message ? error.message : fallback;
}

interface CampaignSliceState {
  data: (CampaignState & Partial<LiveCampaignState>) | null;
  ready: boolean;
  pending: boolean;
  error: string | null;
}

const initialSliceState: CampaignSliceState = {
  data: null, ready: false, pending: false, error: null,
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

async function fetchLiveState(): Promise<LiveCampaignState> {
  const { data } = await campaignsApi.getState();
  if (!data.data) throw new Error(data.message || 'Campaigns are unavailable right now.');
  return data.data;
}

/** Loads the real account's campaign state from the server. Used on first
 * load and whenever the app returns to the foreground. On a hard failure
 * this falls back to a plain CampaignState with serviceError set — screens
 * already know to show their "campaigns are unavailable" copy for that, and
 * none of them read the server-only extras without optional chaining. */
export const hydrateCampaign = createAsyncThunk<CampaignState & Partial<LiveCampaignState>>(
  'campaign/hydrate',
  async () => {
    try {
      return await fetchLiveState();
    } catch {
      return { ...freshCampaignState(), serviceError: true };
    }
  },
);

/** Generic state transition — mirrors CampaignContext's `act()`, against the
 * server. */
export const campaignAct = createAsyncThunk<
  CampaignActResult, CampaignAction, { rejectValue: string }
>(
  'campaign/act',
  async (action, { dispatch, rejectWithValue }) => {
    try {
      const { data: result } = await campaignsApi.action(action);
      if (!result.success) return rejectWithValue(result.message || 'That change could not be saved. Please try again.');
      const state = result.data ?? await fetchLiveState();
      return { ...state, step: result.step, manageUrl: result.manageUrl, endsAt: result.endsAt };
    } catch (cause) {
      // 404 (stale campaign_id) / 409 (the server's own rules refuse it right
      // now) both mean: don't retry, just show the truth again — refetch so
      // the UI snaps back in sync, but still surface the error message.
      const status = axios.isAxiosError(cause) ? cause.response?.status : undefined;
      if (status === 404 || status === 409) dispatch(hydrateCampaign());
      return rejectWithValue(errorMessage(cause));
    }
  },
);

export const deleteCampaign = createAsyncThunk<
  CampaignActResult, { campaignId: string }, { rejectValue: string }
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
  CampaignActResult,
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
  CampaignActResult, { text: string; dueAt: string; remindAt: string }, { rejectValue: string }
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
      .addCase(hydrateCampaign.fulfilled, (s, a: PayloadAction<CampaignState & Partial<LiveCampaignState>>) => { s.data = a.payload; s.ready = true; })

      .addCase(campaignAct.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(campaignAct.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(campaignAct.rejected, (s, a) => { s.pending = false; s.error = a.payload ?? errorMessage(a.error); })

      .addCase(deleteCampaign.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(deleteCampaign.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(deleteCampaign.rejected, (s, a) => { s.pending = false; s.error = a.payload ?? errorMessage(a.error); })

      .addCase(commitGoal.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(commitGoal.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(commitGoal.rejected, (s, a) => { s.pending = false; s.error = a.payload ?? errorMessage(a.error); })

      .addCase(scheduleCommitment.pending, (s) => { s.pending = true; s.error = null; })
      .addCase(scheduleCommitment.fulfilled, (s, a) => { s.pending = false; s.data = a.payload; })
      .addCase(scheduleCommitment.rejected, (s, a) => { s.pending = false; s.error = a.payload ?? errorMessage(a.error); });
  },
});

export const { clearCampaignError } = campaignSlice.actions;
export default campaignSlice.reducer;
export { validState as isValidCampaignState };

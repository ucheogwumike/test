import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { planApi } from '../../api/plan';
import { sendMessage } from './intelligenceSlice';
import type { PlanDoc, PlanRemindPrefs } from '../../types/api';

interface PlanState {
  // Keyed by date (YYYY-MM-DD) — a reopened past plan (History) and today's/
  // tomorrow's live plan can all sit in cache at once without clobbering each other.
  plansByDate: Record<string, PlanDoc>;
  status: 'idle' | 'loading' | 'failed';
  error: string | null;
  confirmingTaskId: string | null;
  remindSaving: boolean;
}

const initialState: PlanState = {
  plansByDate: {},
  status: 'idle',
  error: null,
  confirmingTaskId: null,
  remindSaving: false,
};

export const fetchPlan = createAsyncThunk<{ date: string; plan: PlanDoc | null }, string | undefined>(
  'plan/fetchPlan',
  async (date, { rejectWithValue }) => {
    try {
      const { data } = await planApi.getToday(date);
      const plan = data.data ?? null;
      // The backend resolves an omitted date to the user's local today — mirror
      // that back into the cache key so a bare fetchPlan() and fetchPlan(sameDate)
      // hit the same cache entry.
      return { date: plan?.date ?? date ?? '', plan };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Could not load your plan');
    }
  },
);

export const confirmTask = createAsyncThunk<
  { date: string; task: PlanDoc['tasks'][number] },
  { date: string; task_id: string; status: 'done' | 'skipped' }
>('plan/confirmTask', async ({ date, task_id, status }, { rejectWithValue }) => {
  try {
    const { data } = await planApi.confirmTask(date, task_id, status);
    if (!data.data) return rejectWithValue(data.message || 'Failed to update that task');
    return { date, task: data.data.task };
  } catch (e: any) {
    return rejectWithValue(e.response?.data?.message ?? 'Failed to update that task');
  }
});

export const setReminder = createAsyncThunk<
  { date: string; remind: PlanRemindPrefs; tasks: PlanDoc['tasks'] },
  { date: string; prefs: PlanRemindPrefs }
>('plan/setReminder', async ({ date, prefs }, { rejectWithValue }) => {
  try {
    const { data } = await planApi.setReminder(date, prefs);
    if (!data.data) return rejectWithValue(data.message || 'Failed to save your reminder preference');
    return { date, remind: data.data.remind, tasks: data.data.tasks };
  } catch (e: any) {
    return rejectWithValue(e.response?.data?.message ?? 'Failed to save your reminder preference');
  }
});

const planSlice = createSlice({
  name: 'plan',
  initialState,
  reducers: {
    clearPlanError: (state) => { state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPlan.pending, (state) => { state.status = 'loading'; state.error = null; })
      .addCase(fetchPlan.fulfilled, (state, action) => {
        state.status = 'idle';
        if (action.payload.plan) state.plansByDate[action.payload.date] = action.payload.plan;
        else delete state.plansByDate[action.payload.date];
      })
      .addCase(fetchPlan.rejected, (state, action) => {
        state.status = 'failed';
        state.error = (action.payload as string) ?? 'Could not load your plan';
      })

      .addCase(confirmTask.pending, (state, action) => {
        state.confirmingTaskId = action.meta.arg.task_id;
        state.error = null;
      })
      .addCase(confirmTask.fulfilled, (state, action) => {
        state.confirmingTaskId = null;
        const plan = state.plansByDate[action.payload.date];
        if (!plan) return;
        const i = plan.tasks.findIndex(t => t.task_id === action.payload.task.task_id);
        if (i !== -1) plan.tasks[i] = action.payload.task;
      })
      .addCase(confirmTask.rejected, (state, action) => {
        state.confirmingTaskId = null;
        state.error = (action.payload as string) ?? 'Failed to update that task';
      })

      .addCase(setReminder.pending, (state) => { state.remindSaving = true; state.error = null; })
      .addCase(setReminder.fulfilled, (state, action) => {
        state.remindSaving = false;
        const plan = state.plansByDate[action.payload.date];
        if (!plan) return;
        plan.remind = action.payload.remind;
        plan.tasks = action.payload.tasks;
      })
      .addCase(setReminder.rejected, (state, action) => {
        state.remindSaving = false;
        state.error = (action.payload as string) ?? 'Failed to save your reminder preference';
      })

      // Every planDay chat turn's payload IS the full saved plan (see
      // day_plan.py's apply()) — replace the cached doc for that date
      // wholesale rather than trying to merge, same rule the backend itself
      // follows ("render what was stored, not what was asked").
      .addCase(sendMessage.fulfilled, (state, action) => {
        const { function: fn, payload } = action.payload;
        if (fn !== 'planDay' || !payload?.date || !payload.tasks) return;
        state.plansByDate[payload.date] = {
          date: payload.date,
          tasks: payload.tasks,
          advice: payload.advice ?? null,
          offer: payload.offer ?? null,
          remind: payload.remind,
        };
      });
  },
});

export const { clearPlanError } = planSlice.actions;
export default planSlice.reducer;

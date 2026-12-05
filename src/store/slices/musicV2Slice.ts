import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { musicV2Api } from '../../api/musicV2';
import type {
  MusicMoment, MusicV2PlayEvent, MusicV2SetupData, MusicV2SetupPatch, MusicV2TodayData,
} from '../../types/musicV2';

/**
 * Music feature V2 — see Downloads/Reviel Frontend Integration Reaction
 * Feedback and Music.docx, Part 2a-2e. Unlike the campaign feature, this has
 * a real, already-documented backend (/api/account/v2/music/*), so this
 * slice calls it directly rather than persisting locally.
 */

interface MusicV2SliceState {
  setup: MusicV2SetupData | null;
  setupStatus: 'idle' | 'loading' | 'ready' | 'error';
  setupError: string | null;
  saving: boolean;
  today: Partial<Record<MusicMoment, MusicV2TodayData>>;
  todayStatus: 'idle' | 'loading' | 'ready' | 'error';
  todayError: string | null;
}

const initialState: MusicV2SliceState = {
  setup: null,
  setupStatus: 'idle',
  setupError: null,
  saving: false,
  today: {},
  todayStatus: 'idle',
  todayError: null,
};

function errorMessage(error: unknown, fallback: string) {
  const data = (error as { response?: { data?: { message?: string } } })?.response?.data;
  return data?.message || (error instanceof Error ? error.message : fallback);
}

// The backend contract doc has no example of a brand-new/partial setup, only
// a fully-answered one — so array fields it leaves out in that state (rather
// than sending []) must be defaulted here instead of trusting the TS types.
function normalizeSetup(raw: MusicV2SetupData): MusicV2SetupData {
  const setup = raw.setup ?? ({} as MusicV2SetupData['setup']);
  return {
    ...raw,
    setup: {
      helps: setup.helps ?? null,
      moments: setup.moments ?? [],
      picks: setup.picks ?? {},
      not_sure: setup.not_sure ?? [],
      low_direction: setup.low_direction ?? null,
      avoid: setup.avoid ?? [],
      offer_mode: setup.offer_mode ?? null,
    },
  };
}

function normalizeToday(raw: MusicV2TodayData): MusicV2TodayData {
  const partial = raw as Partial<MusicV2TodayData>;
  const mix = partial.mix;
  const picks = partial.picks;
  return {
    ...raw,
    moments: raw.moments ?? [],
    mix: { title: mix?.title ?? '', moment: mix?.moment ?? raw.moment, label: mix?.label ?? '', items: mix?.items ?? [] },
    picks: { moment: picks?.moment ?? raw.moment, max: picks?.max ?? 3, chosen: picks?.chosen ?? false, not_sure: picks?.not_sure ?? false, items: picks?.items ?? [] },
    recent: raw.recent ?? [],
  };
}

export const fetchMusicV2Setup = createAsyncThunk(
  'musicV2/fetchSetup',
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await musicV2Api.getSetup();
      if (!data.data) throw new Error(data.message || 'Your music setup could not be loaded.');
      return normalizeSetup(data.data);
    } catch (error) {
      return rejectWithValue(errorMessage(error, 'Your music setup could not be loaded. Please try again.'));
    }
  },
);

export const saveMusicV2Setup = createAsyncThunk(
  'musicV2/saveSetup',
  async (patch: MusicV2SetupPatch, { rejectWithValue }) => {
    try {
      const { data } = await musicV2Api.saveSetup(patch);
      if (!data.data) throw new Error(data.message || 'That answer could not be saved.');
      return normalizeSetup(data.data);
    } catch (error) {
      return rejectWithValue(errorMessage(error, 'That did not save. Your last answer is still here, try again.'));
    }
  },
);

export const fetchMusicV2Today = createAsyncThunk(
  'musicV2/fetchToday',
  async (moment: MusicMoment | undefined, { rejectWithValue }) => {
    try {
      const { data } = await musicV2Api.today(moment);
      if (!data.data) throw new Error(data.message || 'Your music page could not be loaded.');
      return normalizeToday(data.data);
    } catch (error) {
      return rejectWithValue(errorMessage(error, 'Your music page could not be loaded. Please try again.'));
    }
  },
);

// Fire-and-forget: a failed report should never interrupt playback.
export const reportMusicV2Plays = createAsyncThunk(
  'musicV2/reportPlays',
  async (events: MusicV2PlayEvent[]) => {
    try { await musicV2Api.postPlays(events); } catch { /* best-effort */ }
  },
);

export const clearMusicV2Plays = createAsyncThunk(
  'musicV2/clearPlays',
  async (kind: 'played' | 'requested' | undefined, { rejectWithValue }) => {
    try {
      await musicV2Api.clearPlays(kind);
    } catch (error) {
      return rejectWithValue(errorMessage(error, 'Listening history could not be cleared. Please try again.'));
    }
  },
);

const musicV2Slice = createSlice({
  name: 'musicV2',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchMusicV2Setup.pending, (s) => { s.setupStatus = 'loading'; s.setupError = null; })
      .addCase(fetchMusicV2Setup.fulfilled, (s, a: PayloadAction<MusicV2SetupData>) => { s.setupStatus = 'ready'; s.setup = a.payload; })
      .addCase(fetchMusicV2Setup.rejected, (s, a) => { s.setupStatus = 'error'; s.setupError = a.payload as string; })

      .addCase(saveMusicV2Setup.pending, (s) => { s.saving = true; s.setupError = null; })
      .addCase(saveMusicV2Setup.fulfilled, (s, a: PayloadAction<MusicV2SetupData>) => { s.saving = false; s.setup = a.payload; s.setupStatus = 'ready'; })
      .addCase(saveMusicV2Setup.rejected, (s, a) => { s.saving = false; s.setupError = a.payload as string; })

      .addCase(fetchMusicV2Today.pending, (s) => { s.todayStatus = 'loading'; s.todayError = null; })
      .addCase(fetchMusicV2Today.fulfilled, (s, a: PayloadAction<MusicV2TodayData>) => {
        s.todayStatus = 'ready';
        s.today[a.payload.moment] = a.payload;
      })
      .addCase(fetchMusicV2Today.rejected, (s, a) => { s.todayStatus = 'error'; s.todayError = a.payload as string; });
  },
});

export default musicV2Slice.reducer;

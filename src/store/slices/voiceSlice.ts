import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { intelligenceApi } from '../../api/intelligence';
import type { VoiceChoice, VoiceOption, VoiceSettings } from '../../types/api';

interface VoiceState {
  /** False until the server says spoken replies are on. */
  enabled: boolean;
  voices: VoiceOption[];
  /** What the screen shows: changes at once when tapped. */
  choice: VoiceChoice;
  /** What the server last confirmed: put back if a save fails. */
  saved: VoiceChoice;
  lastSave: string | null;
  error: string | null;
}

const nothingChosen: VoiceChoice = { voice_id: '', spoken_replies: true };

const initialState: VoiceState = {
  enabled: false,
  voices: [],
  choice: nothingChosen,
  saved: nothingChosen,
  lastSave: null,
  error: null,
};

export const fetchVoiceSettings = createAsyncThunk<VoiceSettings>(
  'voice/fetchSettings',
  async () => (await intelligenceApi.getVoiceSettings()).data.data!,
);

// One save at a time, in the order tapped. Sent together, an older one could
// finish last and win.
let lastSaveDone: Promise<unknown> = Promise.resolve();

export const saveVoiceChoice = createAsyncThunk<VoiceSettings, Partial<VoiceChoice>, { rejectValue: string }>(
  'voice/saveChoice',
  async (change, { rejectWithValue }) => {
    try {
      const save = lastSaveDone.then(() => intelligenceApi.saveVoiceSettings(change));
      lastSaveDone = save.catch(() => {});
      return (await save).data.data!;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? "Couldn't save that. Please try again.");
    }
  },
);

const choiceOf = ({ voice_id, spoken_replies }: VoiceSettings): VoiceChoice => ({ voice_id, spoken_replies });

const voiceSlice = createSlice({
  name: 'voice',
  initialState,
  reducers: {
    clearVoiceError(state) { state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchVoiceSettings.fulfilled, (state, { payload }) => {
        state.enabled = payload.enabled;
        state.voices = payload.voices;
        if (state.lastSave) return; // a tap is still being saved: don't undo it
        state.saved = choiceOf(payload);
        state.choice = state.saved;
      })
      .addCase(saveVoiceChoice.pending, (state, { meta }) => {
        state.lastSave = meta.requestId;
        state.choice = { ...state.choice, ...meta.arg };
        state.error = null;
      })
      .addCase(saveVoiceChoice.fulfilled, (state, { payload, meta }) => {
        state.saved = choiceOf(payload);
        if (state.lastSave !== meta.requestId) return; // a newer tap is on its way
        state.choice = state.saved;
        state.lastSave = null;
      })
      .addCase(saveVoiceChoice.rejected, (state, { payload, meta }) => {
        if (state.lastSave !== meta.requestId) return;
        state.choice = state.saved;
        state.lastSave = null;
        state.error = payload ?? "Couldn't save that. Please try again.";
      });
  },
});

export const { clearVoiceError } = voiceSlice.actions;
export default voiceSlice.reducer;

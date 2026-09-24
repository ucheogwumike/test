import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { THEME_OPTIONS, DEFAULT_THEME_ID, type ThemeId } from '../../constants/themes';

// Kept as an alias (rather than renaming the field/thunks/AsyncStorage key
// below) so every existing caller of `state.app.backgroundTheme` and the
// background-theme thunks keeps working unchanged now that the catalog has
// grown from 5 video themes to the full nature/space/art/color set.
export type BackgroundTheme = ThemeId;

const BACKGROUND_KEY = '@reviel/backgroundTheme';

interface AppState {
  isOnboarded: boolean;
  theme: 'light' | 'dark';
  backgroundTheme: BackgroundTheme;
  backgroundLoading: boolean;
}

const initialState: AppState = {
  isOnboarded: false,
  theme: 'dark',
  backgroundTheme: DEFAULT_THEME_ID,
  backgroundLoading: false,
};

export const hydrateBackgroundTheme = createAsyncThunk(
  'app/hydrateBackgroundTheme',
  async (): Promise<BackgroundTheme> => {
    const saved = await AsyncStorage.getItem(BACKGROUND_KEY);
    if (saved && THEME_OPTIONS.some(t => t.id === saved)) return saved as BackgroundTheme;
    return DEFAULT_THEME_ID;
  }
);

export const changeBackgroundTheme = createAsyncThunk(
  'app/changeBackgroundTheme',
  async (theme: BackgroundTheme): Promise<BackgroundTheme> => {
    await AsyncStorage.setItem(BACKGROUND_KEY, theme);
    return theme;
  }
);

const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    setOnboarded: (state, action: PayloadAction<boolean>) => {
      state.isOnboarded = action.payload;
    },
    setTheme: (state, action: PayloadAction<'light' | 'dark'>) => {
      state.theme = action.payload;
    },
    setBackgroundLoading: (state, action: PayloadAction<boolean>) => {
      state.backgroundLoading = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateBackgroundTheme.fulfilled, (state, action) => {
        state.backgroundTheme = action.payload;
      })
      .addCase(changeBackgroundTheme.pending, (state) => {
        state.backgroundLoading = true;
      })
      .addCase(changeBackgroundTheme.fulfilled, (state, action) => {
        state.backgroundTheme = action.payload;
      });
  },
});

export const { setOnboarded, setTheme, setBackgroundLoading } = appSlice.actions;
export default appSlice.reducer;

import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type BackgroundTheme = 'ocean' | 'forest' | 'waterfall' | 'mountain' | 'desert';

const BACKGROUND_THEMES: BackgroundTheme[] = ['ocean', 'forest', 'waterfall', 'mountain', 'desert'];
const BACKGROUND_KEY = '@reviel/backgroundTheme';

interface AppState {
  isOnboarded: boolean;
  theme: 'light' | 'dark';
  backgroundTheme: BackgroundTheme;
}

const initialState: AppState = {
  isOnboarded: false,
  theme: 'dark',
  backgroundTheme: 'ocean',
};

export const hydrateBackgroundTheme = createAsyncThunk(
  'app/hydrateBackgroundTheme',
  async (): Promise<BackgroundTheme> => {
    const saved = await AsyncStorage.getItem(BACKGROUND_KEY);
    if (saved && BACKGROUND_THEMES.includes(saved as BackgroundTheme)) return saved as BackgroundTheme;
    return 'ocean';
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
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateBackgroundTheme.fulfilled, (state, action) => {
        state.backgroundTheme = action.payload;
      })
      .addCase(changeBackgroundTheme.fulfilled, (state, action) => {
        state.backgroundTheme = action.payload;
      });
  },
});

export const { setOnboarded, setTheme } = appSlice.actions;
export default appSlice.reducer;

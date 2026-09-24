import { useAppSelector } from './useAppSelector';
import { getThemeById, getThemeGlassTone } from '../constants/themes';
import colors from '../constants/colors';

const GLASS_SURFACE_BY_TONE = {
  ocean: colors.glassNavigationOcean,
  warm: colors.glassNavigationWarm,
  forest: colors.glassNavigationForest,
  dark: colors.glassNavigationDark,
};

/**
 * The navigation-chrome tint (tab bar, GlassHeader, …) that matches whichever
 * background theme is currently selected — mirrors the reference app's
 * getThemeGlassTone() + AppBottomNavigation/GlassHeader pattern, so the app's
 * frosted surfaces read as "of a piece" with the selected background instead
 * of always showing the ocean tint.
 */
export function useThemeGlassSurface(): string {
  const backgroundThemeId = useAppSelector(s => s.app.backgroundTheme);
  const theme = getThemeById(backgroundThemeId);
  return GLASS_SURFACE_BY_TONE[getThemeGlassTone(theme)];
}

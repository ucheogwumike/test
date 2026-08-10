import { useWindowDimensions } from 'react-native';

// Shortest-side breakpoint used by iOS/Android tablets (iPad mini portrait
// width is 744pt+, smallest Android tablets are ~600dp) — using the shorter
// side means an unlocked-orientation phone in landscape never misreads as a tablet.
const TABLET_BREAKPOINT = 600;

export interface Responsive {
  width: number;
  height: number;
  isLandscape: boolean;
  isTablet: boolean;
  /** Caps content (forms, modals, dialogs) so it doesn't stretch full-bleed on large screens. */
  contentMaxWidth: number;
}

export function useResponsive(): Responsive {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTablet = Math.min(width, height) >= TABLET_BREAKPOINT;

  return {
    width,
    height,
    isLandscape,
    isTablet,
    contentMaxWidth: isTablet ? 480 : width,
  };
}

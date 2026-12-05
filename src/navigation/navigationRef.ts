import { createNavigationContainerRef } from '@react-navigation/native';
import type { AppStackParamList } from '../types/navigation';

// A module-level ref so code outside the component tree (campaign screens'
// imperative go()/goBack() helpers — see features/campaigns/campaignNav.ts)
// can navigate without needing a `navigation` prop threaded down to them,
// the same way Expo Router's global `router` worked in the Replit export
// this feature was ported from.
export const navigationRef = createNavigationContainerRef<AppStackParamList>();

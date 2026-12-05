import { navigationRef } from '../../navigation/navigationRef';
import { store } from '../../store';
import { setPendingDeepLink } from '../../store/slices/notificationsSlice';

/** Sends the person to Settings > Choose Music App, from anywhere in the
 * Home tabs — same deep-link mechanism exitToSettings() in campaignNav.ts
 * uses, since Settings is its own modal stack opened from HomeScreen. */
export function openChooseMusicApp() {
  store.dispatch(setPendingDeepLink({ kind: 'settings', screen: 'choose-music' }));
  if (navigationRef.isReady()) navigationRef.navigate('Home');
}

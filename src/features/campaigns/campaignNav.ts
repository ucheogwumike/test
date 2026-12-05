import { StackActions } from '@react-navigation/native';
import { navigationRef } from '../../navigation/navigationRef';
import { store } from '../../store';
import { setPendingDeepLink } from '../../store/slices/notificationsSlice';
import type { CampaignStackParamList } from '../../types/navigation';
import type { SettingsScreenName } from '../../screens/app/settings/types';

type CampaignScreen = keyof CampaignStackParamList;

const CAMPAIGN_SCREEN_NAMES = new Set<CampaignScreen>([
  'CampaignOffer', 'CampaignStory', 'CampaignKnows', 'CampaignBilling',
  'CampaignCancel', 'CampaignShare', 'CampaignPreview', 'CampaignPreviewDetails',
]);

/**
 * Imperative navigation for the ported campaign screens — a drop-in for the
 * Replit export's CampaignScene.go()/goBack(), which called Expo Router's
 * global `router` object directly from anywhere, not just from a hook.
 * React Navigation has no equivalent global router, so this uses the
 * module-level navigationRef (see navigation/navigationRef.ts) instead —
 * every ported call site (`go('/campaign-story?setup=1', true)`, etc.)
 * is unchanged from the export.
 */

function parseQuery(path: string): Record<string, string> {
  const query = path.split('?')[1] ?? '';
  return Object.fromEntries(new URLSearchParams(query));
}

function campaignScreenFor(path: string): { screen: CampaignScreen; params?: Record<string, string> } | null {
  const base = path.split('?')[0];
  const params = parseQuery(path);
  const hasParams = Object.keys(params).length > 0;
  switch (base) {
    case '/campaign-offer': return { screen: 'CampaignOffer' };
    case '/campaign-story': return { screen: 'CampaignStory', params: hasParams ? params : undefined };
    case '/campaign-knows': return { screen: 'CampaignKnows' };
    case '/campaign-billing': return { screen: 'CampaignBilling' };
    case '/campaign-cancel': return { screen: 'CampaignCancel' };
    case '/campaign-share': return { screen: 'CampaignShare' };
    case '/campaign-preview': return { screen: 'CampaignPreview' };
    case '/campaign-preview-details': return { screen: 'CampaignPreviewDetails' };
    default: return null;
  }
}

/** Pops the whole Campaign screen off the stack, landing Home on a given tab. */
function exitToHome(tab: 'Presence' | 'Patterns') {
  store.dispatch(setPendingDeepLink({ kind: 'tab', tab }));
  if (navigationRef.isReady()) navigationRef.navigate('Home');
}

function exitToResource(resource: 'reachout' | 'breathing' | 'voicenotes', extra?: { duration?: number; voiceNoteId?: string }) {
  store.dispatch(setPendingDeepLink({ kind: 'resource', resource, ...extra }));
  if (navigationRef.isReady()) navigationRef.navigate('Home');
}

/** Params aren't threaded through this hop (see SettingsNavigator's
 * initialScreen prop) — "Connect screen time" lands one tap deeper, on
 * Connected Services, rather than opening that integration's detail screen
 * directly. */
function exitToSettings(screen: SettingsScreenName) {
  store.dispatch(setPendingDeepLink({ kind: 'settings', screen }));
  if (navigationRef.isReady()) navigationRef.navigate('Home');
}

export function go(path: string, replace = false) {
  if (path === '/presence') { exitToHome('Presence'); return; }
  if (path.startsWith('/patterns')) { exitToHome('Patterns'); return; }
  if (path.startsWith('/settings/subscription')) { exitToSettings('subscription'); return; }
  if (path.startsWith('/settings/connect')) { exitToSettings('connected-services'); return; }
  if (path.startsWith('/resources')) {
    const params = parseQuery(path);
    if (params.start === 'breathing') exitToResource('breathing', { duration: 60 });
    else exitToResource('reachout');
    return;
  }
  if (path.startsWith('/voice-notes')) { exitToResource('voicenotes'); return; }

  const target = campaignScreenFor(path);
  if (!target || !navigationRef.isReady()) return;
  const insideCampaignStack = CAMPAIGN_SCREEN_NAMES.has(navigationRef.getCurrentRoute()?.name as CampaignScreen);
  if (replace && insideCampaignStack) {
    navigationRef.dispatch(StackActions.replace(target.screen, target.params));
  } else {
    navigationRef.navigate('Campaign', { screen: target.screen, params: target.params } as never);
  }
}

export function goBack(_preview: boolean) {
  if (navigationRef.isReady() && navigationRef.canGoBack()) { navigationRef.goBack(); return; }
  exitToHome('Presence');
}

/** Opens the campaign feature fresh, onto a specific internal screen — used
 * by the "Try a campaign" entry points on the Patterns screen. */
export function openCampaign(screen: CampaignScreen, params?: Record<string, string>) {
  if (navigationRef.isReady()) navigationRef.navigate('Campaign', { screen, params } as never);
}

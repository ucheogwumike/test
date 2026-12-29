export type SettingsScreenName =
  | 'main'
  | 'edit-profile'
  | 'connected-services'
  | 'screen-time'
  | 'focus-mode'
  | 'check-in'
  | 'integration-detail'
  | 'integration-success'
  | 'choose-music'
  | 'choose-voice'
  | 'subscription'
  | 'change-password'
  | 'delete-account-confirm'
  | 'data-privacy'
  | 'help-support';

export interface SettingsNavProps {
  navigate: (screen: SettingsScreenName, params?: Record<string, any>) => void;
  goBack: () => void;
  // Closes the whole settings modal in one step, regardless of how deep the
  // stack is — for a screen that's the deliberate end of a flow (e.g.
  // IntegrationSuccessScreen's Done), not just "go up one level". Pass
  // returnToPresence when the thing just finished (connecting an
  // integration) belongs on the Presence tab specifically, not whichever tab
  // was underneath settings when it was opened (e.g. PatternsTab's "Connect"
  // prompt) — see HomeScreen's SettingsNavigator onClose.
  close: (opts?: { returnToPresence?: boolean }) => void;
  params?: Record<string, any>;
}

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
  | 'subscription'
  | 'change-password'
  | 'delete-account-confirm'
  | 'data-privacy'
  | 'help-support';

export interface SettingsNavProps {
  navigate: (screen: SettingsScreenName, params?: Record<string, any>) => void;
  goBack: () => void;
  params?: Record<string, any>;
}

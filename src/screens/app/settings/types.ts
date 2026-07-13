export type SettingsScreenName =
  | 'main'
  | 'edit-profile'
  | 'connected-services'
  | 'screen-time'
  | 'integration-detail'
  | 'integration-success'
  | 'choose-music'
  | 'subscription'
  | 'change-password'
  | 'data-privacy'
  | 'help-support';

export interface SettingsNavProps {
  navigate: (screen: SettingsScreenName, params?: Record<string, any>) => void;
  goBack: () => void;
  params?: Record<string, any>;
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { validState, type CampaignState } from './campaigns';

// Persists the campaign feature's local state — see campaignSlice.ts for why
// this is local-only for now (no live backend, no account scoping).
const KEY = 'reviel_campaign_state_v1';

export const campaignStore = {
  async get(): Promise<CampaignState | null> {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return validState(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  save: (state: CampaignState): Promise<void> => AsyncStorage.setItem(KEY, JSON.stringify(state)),
  clear: (): Promise<void> => AsyncStorage.removeItem(KEY),
};

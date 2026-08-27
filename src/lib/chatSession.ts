import AsyncStorage from '@react-native-async-storage/async-storage';

// Persists the active Presence-tab chat_session_id so a conversation survives
// the app being backgrounded/killed — per product rule, a chat only ends when
// the user taps the close-chat button, not when the app restarts.
const KEY = 'reviel_chat_session_id';

export const chatSessionStore = {
  get: (): Promise<string | null> => AsyncStorage.getItem(KEY),
  save: (id: string): Promise<void> => AsyncStorage.setItem(KEY, id),
  clear: (): Promise<void> => AsyncStorage.removeItem(KEY),
};

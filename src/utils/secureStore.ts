import * as SecureStore from 'expo-secure-store';
import type { User } from '../types/api';

const TOKEN_KEY   = 'reviel_token';
const USER_KEY    = 'reviel_user';
const SESSION_KEY = 'reviel_session';

export const secureStore = {
  saveToken:   (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  getToken:    ()              => SecureStore.getItemAsync(TOKEN_KEY),
  deleteToken: ()              => SecureStore.deleteItemAsync(TOKEN_KEY),

  saveUser: (user: User) =>
    SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
  getUser: async (): Promise<User | null> => {
    const raw = await SecureStore.getItemAsync(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  },
  deleteUser: () => SecureStore.deleteItemAsync(USER_KEY),

  saveSession:   (id: string) => SecureStore.setItemAsync(SESSION_KEY, id),
  getSession:    ()           => SecureStore.getItemAsync(SESSION_KEY),
  deleteSession: ()           => SecureStore.deleteItemAsync(SESSION_KEY),

  clearAuth: () =>
    Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
      SecureStore.deleteItemAsync(SESSION_KEY),
    ]),
};

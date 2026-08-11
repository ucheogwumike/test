import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../types/api';

const TOKEN_KEY    = 'reviel_token';
const USER_KEY     = 'reviel_user';
const SESSION_KEY  = 'reviel_session';
const PROVIDER_KEY = 'reviel_auth_provider';

/** How the current session authenticated — determines whether account
 * deletion re-confirms with a password or with {confirm: true}. */
export type AuthProvider = 'password' | 'google';

export const secureStore = {
  saveToken:   (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  getToken:    ()              => SecureStore.getItemAsync(TOKEN_KEY),
  deleteToken: ()              => SecureStore.deleteItemAsync(TOKEN_KEY),

  // Not a secret — just cached profile data — and meta_data (completed_resources,
  // integrations, etc.) grows unbounded, so this lives in AsyncStorage rather than
  // SecureStore, whose Keychain/Keystore backing has a ~2048 byte practical limit.
  saveUser: (user: User) =>
    AsyncStorage.setItem(USER_KEY, JSON.stringify(user)),
  getUser: async (): Promise<User | null> => {
    const raw = await AsyncStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  },
  deleteUser: () => AsyncStorage.removeItem(USER_KEY),

  saveSession:   (id: string) => SecureStore.setItemAsync(SESSION_KEY, id),
  getSession:    ()           => SecureStore.getItemAsync(SESSION_KEY),
  deleteSession: ()           => SecureStore.deleteItemAsync(SESSION_KEY),

  saveAuthProvider: (provider: AuthProvider) => SecureStore.setItemAsync(PROVIDER_KEY, provider),
  getAuthProvider:  async (): Promise<AuthProvider | null> =>
    (await SecureStore.getItemAsync(PROVIDER_KEY)) as AuthProvider | null,
  deleteAuthProvider: () => SecureStore.deleteItemAsync(PROVIDER_KEY),

  clearAuth: () =>
    Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      AsyncStorage.removeItem(USER_KEY),
      SecureStore.deleteItemAsync(SESSION_KEY),
      SecureStore.deleteItemAsync(PROVIDER_KEY),
    ]),
};

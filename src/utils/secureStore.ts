import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../types/api';

const TOKEN_KEY      = 'reviel_token';
const USER_KEY       = 'reviel_user';
const SESSION_KEY    = 'reviel_session';
const PROVIDER_KEY   = 'reviel_auth_provider';
const APPLE_USER_KEY = 'reviel_apple_user_id';

/** How the current session authenticated — determines whether account
 * deletion re-confirms with a password or with {confirm: true}. */
export type AuthProvider = 'password' | 'google' | 'apple';

/**
 * The background presence check-in (src/tasks/presenceTask.ts) reads the token
 * from a headless JS context that the OS can wake while the device is still
 * locked — often overnight, which is exactly when iOS likes to run background
 * work. SecureStore defaults to WHEN_UNLOCKED, which would make every one of
 * those runs come back with no token and silently skip.
 *
 * AFTER_FIRST_UNLOCK keeps the entry unreadable until the user has unlocked
 * the device at least once since boot, then leaves it readable while locked —
 * the standard trade for credentials a background task needs.
 */
const TOKEN_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export const secureStore = {
  saveToken:   (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token, TOKEN_OPTIONS),
  getToken:    ()              => SecureStore.getItemAsync(TOKEN_KEY),
  deleteToken: ()              => SecureStore.deleteItemAsync(TOKEN_KEY),

  /**
   * Rewrites an already-stored token so it picks up TOKEN_OPTIONS.
   *
   * Accessibility is fixed per keychain entry at write time, so sessions
   * established before this existed stay WHEN_UNLOCKED until they're written
   * again — which for a long-lived session might be never. Called once from
   * hydrateAuth to migrate them.
   */
  upgradeTokenAccessibility: async (token: string) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token, TOKEN_OPTIONS);
  },

  // Not a secret — just cached profile data — and meta_data (completed_resources,
  // integrations, etc.) grows unbounded, so this lives in AsyncStorage rather than
  // SecureStore, whose Keychain/Keystore backing has a ~2048 byte practical limit.
  saveUser: (user: User) =>
    AsyncStorage.setItem(USER_KEY, JSON.stringify(user)),
  getUser: async (): Promise<User | null> => {
    const raw = await AsyncStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      // Corrupted cache entry (e.g. a partial write from a killed process) —
      // drop it so this doesn't fail the same way on every future launch.
      await AsyncStorage.removeItem(USER_KEY).catch(() => {});
      return null;
    }
  },
  deleteUser: () => AsyncStorage.removeItem(USER_KEY),

  saveSession:   (id: string) => SecureStore.setItemAsync(SESSION_KEY, id),
  getSession:    ()           => SecureStore.getItemAsync(SESSION_KEY),
  deleteSession: ()           => SecureStore.deleteItemAsync(SESSION_KEY),

  saveAuthProvider: (provider: AuthProvider) => SecureStore.setItemAsync(PROVIDER_KEY, provider),
  getAuthProvider:  async (): Promise<AuthProvider | null> =>
    (await SecureStore.getItemAsync(PROVIDER_KEY)) as AuthProvider | null,
  deleteAuthProvider: () => SecureStore.deleteItemAsync(PROVIDER_KEY),

  // Apple's stable per-user identifier (credential.user from signInAsync) — kept
  // separately from our own user_id so RootNavigator can ask Apple whether this
  // credential is still authorized (getCredentialStateAsync) without a network call.
  saveAppleUserId: (id: string) => SecureStore.setItemAsync(APPLE_USER_KEY, id),
  getAppleUserId:  ()           => SecureStore.getItemAsync(APPLE_USER_KEY),
  deleteAppleUserId: ()         => SecureStore.deleteItemAsync(APPLE_USER_KEY),

  clearAuth: () =>
    Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      AsyncStorage.removeItem(USER_KEY),
      SecureStore.deleteItemAsync(SESSION_KEY),
      SecureStore.deleteItemAsync(PROVIDER_KEY),
      SecureStore.deleteItemAsync(APPLE_USER_KEY),
    ]),
};

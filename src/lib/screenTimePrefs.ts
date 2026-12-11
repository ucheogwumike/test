import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'screenTimePrefs.v1';

/**
 * User controls for the screen-time / doomscrolling feature. Persisted locally
 * and read by useScreenTime on every fetch. `enabled` is the master opt-in;
 * `trackedApps` is the set of package names that count toward doomscrolling.
 *
 * NOTE: we deliberately keep the default app list here (rather than importing
 * DEFAULT_FEED_APPS from 'expo-screen-time') because that module calls
 * requireNativeModule() at import time, which throws on iOS / Expo Go.
 */
export interface ScreenTimePrefs {
  enabled: boolean;
  trackedApps: string[];
  /**
   * iOS only: the opaque base64 `FamilyActivitySelection` token for the apps
   * the user picked via Apple's system picker (react-native-device-activity).
   * Unlike `trackedApps`, this never contains a bundle ID — Apple never gives
   * one to a third-party app — so it can only be replayed back into the same
   * picker/monitoring calls, never displayed or diffed in JS.
   */
  iosFeedSelection: string | null;
}

/** Common feed-style / infinite-scroll apps, pre-selected for new users. */
export const DEFAULT_TRACKED_APPS = [
  'com.google.android.youtube',
  'com.instagram.android',
  'com.zhiliaoapp.musically',   // TikTok (global)
  'com.ss.android.ugc.trill',   // TikTok (asia)
  'com.facebook.katana',
  'com.facebook.lite',
  'com.twitter.android',        // X / Twitter
  'com.reddit.frontpage',
  'com.snapchat.android',
  'com.pinterest',
  'com.linkedin.android',
  'com.google.android.apps.magazines',
];

export const DEFAULT_PREFS: ScreenTimePrefs = {
  enabled: false,               // opt-in: off until the user turns it on
  trackedApps: DEFAULT_TRACKED_APPS,
  iosFeedSelection: null,
};

type Listener = (prefs: ScreenTimePrefs) => void;
const listeners = new Set<Listener>();

export async function loadScreenTimePrefs(): Promise<ScreenTimePrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<ScreenTimePrefs>;
    return {
      enabled: parsed.enabled ?? DEFAULT_PREFS.enabled,
      trackedApps: Array.isArray(parsed.trackedApps) ? parsed.trackedApps : DEFAULT_TRACKED_APPS,
      iosFeedSelection: typeof parsed.iosFeedSelection === 'string' ? parsed.iosFeedSelection : null,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveScreenTimePrefs(prefs: ScreenTimePrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // ignore write failures — feature degrades to defaults
  }
  listeners.forEach(l => l(prefs));
}

/** Subscribe to pref changes. Returns an unsubscribe fn. */
export function subscribeScreenTimePrefs(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

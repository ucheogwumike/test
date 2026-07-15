import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'focusPrefs.v1';

/**
 * User control for Focus mode: while Reviel is in the foreground, silence other
 * apps' notifications (Android Do Not Disturb). Opt-in — off by default.
 */
export interface FocusPrefs {
  enabled: boolean;
}

export const DEFAULT_FOCUS_PREFS: FocusPrefs = { enabled: false };

type Listener = (prefs: FocusPrefs) => void;
const listeners = new Set<Listener>();

export async function loadFocusPrefs(): Promise<FocusPrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULT_FOCUS_PREFS;
    const parsed = JSON.parse(raw) as Partial<FocusPrefs>;
    return { enabled: parsed.enabled ?? DEFAULT_FOCUS_PREFS.enabled };
  } catch {
    return DEFAULT_FOCUS_PREFS;
  }
}

export async function saveFocusPrefs(prefs: FocusPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // ignore write failures — feature degrades to default (off)
  }
  listeners.forEach(l => l(prefs));
}

/** Subscribe to pref changes. Returns an unsubscribe fn. */
export function subscribeFocusPrefs(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import FocusMode from 'expo-focus-mode';
import { loadFocusPrefs, subscribeFocusPrefs } from '../lib/focusPrefs';

/**
 * Silences other apps' notifications while Reviel is in the foreground, and restores
 * the phone when it leaves. Mount once at the app root.
 *
 * Android only — on iOS the native module is absent (isSupported() === false) because
 * iOS has no API to toggle Focus/DND; that path is handled with guidance in settings.
 *
 * We only ever turn DND *off* if we were the ones who turned it on, so a Focus the
 * user set themselves is never clobbered.
 */
export function useFocusMode() {
  const enabled = useRef(false);
  const weTurnedOn = useRef(false);

  useEffect(() => {
    if (!FocusMode.isSupported()) return;

    const apply = (on: boolean) => {
      if (!FocusMode.hasDndAccess()) return;
      if (on) {
        // Don't touch it if DND is already on — that's the user's own Focus.
        if (!FocusMode.isFocusOn() && FocusMode.setFocus(true)) weTurnedOn.current = true;
      } else if (weTurnedOn.current) {
        FocusMode.setFocus(false);
        weTurnedOn.current = false;
      }
    };

    let mounted = true;
    loadFocusPrefs().then(p => {
      if (!mounted) return;
      enabled.current = p.enabled;
      if (p.enabled && AppState.currentState === 'active') apply(true);
    });

    // React immediately when the user flips the toggle in settings.
    const unsubscribe = subscribeFocusPrefs(p => {
      enabled.current = p.enabled;
      apply(p.enabled && AppState.currentState === 'active');
    });

    const sub = AppState.addEventListener('change', state => {
      if (!enabled.current) return;
      apply(state === 'active');
    });

    return () => {
      mounted = false;
      unsubscribe();
      sub.remove();
      apply(false); // never leave the phone silenced on teardown
    };
  }, []);
}

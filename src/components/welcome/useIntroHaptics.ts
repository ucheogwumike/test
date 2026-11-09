import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import { IntroHaptic, scheduleIntroHaptics } from './introHaptics';

function fireCue(kind: IntroHaptic) {
  if (Platform.OS === 'web') {
    // Web vibration is optional and often requires prior interaction. In
    // particular iOS browsers do not expose it. Visual cues remain available.
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(kind === 'heavy' ? [65, 45, 90]
          : kind === 'success' ? [35, 55, 55]
            : kind === 'medium' ? 45 : kind === 'light' ? 25 : 18);
      } catch { /* Browser policy may block vibration. */ }
    }
    return;
  }
  // The two chosen moments also use the device vibration motor. iOS uses its
  // system pulse duration; Android accepts milliseconds. Never repeat.
  if (kind === 'heavy') {
    try { Vibration.vibrate(Platform.OS === 'ios' ? 400 : 65); } catch { /* Device may not expose a motor. */ }
  }
  const result = kind === 'selection' ? Haptics.selectionAsync()
    : kind === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy
        : kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium
        : kind === 'soft' ? Haptics.ImpactFeedbackStyle.Soft : Haptics.ImpactFeedbackStyle.Light);
  void result.catch(() => undefined);
}

export function useIntroHaptics(enabled: boolean, timeScale = 1) {
  const cancellation = useRef<() => void>(() => {});
  const cancel = useCallback(() => cancellation.current(), []);

  useEffect(() => {
    if (!enabled) return;
    let active = AppState.currentState === 'active' || AppState.currentState === null;
    const stop = scheduleIntroHaptics({ fire: fireCue, isActive: () => active, timeScale });
    const stopAll = () => {
      active = false;
      stop();
      if (Platform.OS !== 'web') Vibration.cancel();
      if (Platform.OS === 'web' && typeof navigator !== 'undefined'
        && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(0); } catch { /* Not all browsers support it. */ }
      }
    };
    cancellation.current = stopAll;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stopAll();
    });
    const visibility = () => { if (document.hidden) stopAll(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', visibility);
    }
    return () => {
      stopAll();
      subscription.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', visibility);
      }
    };
  }, [enabled, timeScale]);

  return cancel;
}

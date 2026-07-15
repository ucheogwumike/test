import { requireOptionalNativeModule } from 'expo';

interface FocusModeNativeModule {
  hasDndAccess(): boolean;
  requestDndAccess(): void;
  /** Returns false when DND access hasn't been granted. */
  setFocus(on: boolean): boolean;
  isFocusOn(): boolean;
}

// Android-only (see expo-module.config.json). On iOS this is null — iOS has no API to
// toggle Focus/DND, so callers fall back to the Shortcuts guidance in the UI.
const Native = requireOptionalNativeModule<FocusModeNativeModule>('ExpoFocusMode');

/** True when the platform can silence other apps' notifications programmatically. */
export const isSupported = (): boolean => Native != null;

export const hasDndAccess = (): boolean => Native?.hasDndAccess() ?? false;
export const requestDndAccess = (): void => Native?.requestDndAccess();
export const setFocus = (on: boolean): boolean => Native?.setFocus(on) ?? false;
export const isFocusOn = (): boolean => Native?.isFocusOn() ?? false;

export default { isSupported, hasDndAccess, requestDndAccess, setFocus, isFocusOn };

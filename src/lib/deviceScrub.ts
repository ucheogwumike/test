import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import messaging from '@react-native-firebase/messaging';
import FocusMode from 'expo-focus-mode';

import * as healthConnect from '../services/healthConnect';
import { NOTIFICATION_CHANNEL_ID } from '../services/notifications';
import { secureStore } from '../utils/secureStore';
import { unregisterPresenceTask } from '../tasks/presenceTask';
import { DEFAULT_FOCUS_PREFS, saveFocusPrefs } from './focusPrefs';
import { DEFAULT_PREFS as DEFAULT_SCREEN_TIME_PREFS, saveScreenTimePrefs } from './screenTimePrefs';
import { chatSessionStore } from './chatSession';

const TAG = '[Scrub]';

/**
 * What a scrub could and couldn't reach.
 *
 * `needsManual` is the honest part: neither platform lets an app hand back a
 * runtime permission the user granted it. iOS has no revoke API at all, and on
 * Android the only one that exists (`revokeSelfPermissionsOnKill`) kills the
 * process to take effect. Health Connect is the single exception — it ships its
 * own revoke, which is why it's the only entry that ever lands in `revoked`.
 *
 * So the contract here is: stop *using* every permission, drop every byte the
 * deleted user left behind, and reset every in-app switch to its factory
 * default — then report what only the user can finish in OS Settings.
 */
export interface ScrubResult {
  /** OS-level grants actually released by this call. */
  revoked: string[];
  /** Grants that survive, and can only be withdrawn by the user in Settings. */
  needsManual: string[];
}

/** AsyncStorage keys owned by this app. Anything matching also gets swept by
 * prefix below — this list is what we clear even when the sweep can't run. */
const OWNED_KEYS = [
  'reviel_user',
  'reviel_health_source',
  'reviel_health_primary_origin',
  'reviel_chat_session_id',
  'reviel_token_accessibility_migrated',
  '@reviel:presence_tour_completed', // legacy: the tour flag now lives on the account
  '@reviel/backgroundTheme',
  'focusPrefs.v1',
  'screenTimePrefs.v1',
];

const OWNED_PREFIXES = ['reviel_', '@reviel:', '@reviel/'];

const STEP_TIMEOUT_MS = 5000;

/** Every step is independently best-effort: a device where one teardown throws
 * — or hangs, as native calls like messaging().deleteToken() have been known
 * to on some devices — must still get all the others, and finalizeAccountDeletion
 * must still reach accountDeleted() instead of leaving the session stranded. */
async function attempt(label: string, fn: () => Promise<unknown> | unknown): Promise<boolean> {
  try {
    await Promise.race([
      Promise.resolve(fn()),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('timed out')), STEP_TIMEOUT_MS)),
    ]);
    return true;
  } catch (e: any) {
    console.log(`${TAG} ${label} failed:`, e?.message ?? e);
    return false;
  }
}

// ── Steps ─────────────────────────────────────────────────────────────────────

/** Stop the hourly check-in before anything else — it reads the token straight
 * out of SecureStore, so leaving it registered while we clear storage is how
 * you get a background run firing against a half-scrubbed device. */
async function stopBackgroundWork(): Promise<void> {
  await attempt('unregister presence task', unregisterPresenceTask);
}

/**
 * The OS notification permission stays granted, but this makes it inert: no
 * queued local notifications, nothing left in the tray, no FCM token for the
 * backend (or anyone holding a stale copy of it) to target, and the Android
 * channel dropped so a re-registering user gets a fresh one instead of
 * inheriting whatever importance the previous user tuned it to.
 *
 * Exported because plain sign-out needs this too, not just account deletion:
 * without it a phone keeps the signed-out user's push token live, and
 * whoever signs in next on that device would see their notifications land.
 * See authSlice.logout.
 */
export async function tearDownNotifications(): Promise<void> {
  await attempt('cancel scheduled notifications', () =>
    Notifications.cancelAllScheduledNotificationsAsync());
  await attempt('dismiss delivered notifications', () =>
    Notifications.dismissAllNotificationsAsync());

  if (Platform.OS === 'android') {
    await attempt('delete notification channel', () =>
      Notifications.deleteNotificationChannelAsync(NOTIFICATION_CHANNEL_ID));
  }

  // Invalidates the FCM registration itself, so a push aimed at the old token
  // has nowhere to land. registerForPushNotifications() mints a new one if
  // someone signs in on this device again.
  await attempt('delete FCM token', () => messaging().deleteToken());

  if (Platform.OS === 'ios') {
    await attempt('unregister for remote notifications', () =>
      Notifications.unregisterForNotificationsAsync());
  }
}

/**
 * Health Connect is the one permission we can genuinely hand back — it has a
 * real revoke API. HealthKit does not (see services/healthKit.revokePermissions),
 * so on iOS all we can do is forget the connection locally and tell the caller
 * to point the user at Settings > Health > Data Access & Devices.
 */
async function tearDownHealth(result: ScrubResult): Promise<void> {
  if (Platform.OS === 'android') {
    const ok = await attempt('revoke Health Connect permissions', () =>
      healthConnect.revokePermissions());
    if (ok) result.revoked.push('Health Connect');
    else result.needsManual.push('Health Connect');
  } else {
    // Forget the pinned writer even on iOS — a stale origin would otherwise
    // scope the next user's reads to the previous user's device.
    await attempt('clear health primary origin', () => healthConnect.setPrimaryOrigin(null));
    result.needsManual.push('Apple Health');
  }
}

/**
 * Never leave the phone silenced by an account that no longer exists. The DND
 * *access* grant is a special-access setting we can't withdraw, but we can put
 * the phone back the way we found it and switch the feature off.
 */
function safeCall<T>(label: string, fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch (e: any) {
    console.log(`${TAG} ${label} failed:`, e?.message ?? e);
    return fallback;
  }
}

async function tearDownFocusMode(result: ScrubResult): Promise<void> {
  if (!safeCall('check Focus Mode support', () => FocusMode.isSupported(), false)) return;

  await attempt('release Do Not Disturb', () => {
    if (FocusMode.hasDndAccess() && FocusMode.isFocusOn()) FocusMode.setFocus(false);
  });

  if (safeCall('check DND access', () => FocusMode.hasDndAccess(), false)) {
    result.needsManual.push('Do Not Disturb access');
  }
}

/**
 * Every locally-persisted switch back to the value a fresh install would have.
 *
 * These write defaults rather than just deleting the keys (clearStorage does
 * that a moment later anyway) because saveFocusPrefs/saveScreenTimePrefs
 * notify their subscribers — that's what makes a mounted useFocusMode drop
 * Do Not Disturb right now instead of on next launch.
 */
async function resetPrefsToDefaults(): Promise<void> {
  await attempt('reset focus prefs', () => saveFocusPrefs(DEFAULT_FOCUS_PREFS));
  await attempt('reset screen-time prefs', () => saveScreenTimePrefs(DEFAULT_SCREEN_TIME_PREFS));
  await attempt('clear chat session', () => chatSessionStore.clear());
}

/**
 * Drops the account's stored bytes. The explicit list is the floor; the prefix
 * sweep is what catches keys added later that nobody remembered to add here.
 * Scoped to our own prefixes so we never touch another library's storage.
 */
async function clearStorage(): Promise<void> {
  await attempt('clear auth store', () => secureStore.clearAuth());
  await attempt('clear known keys', () => AsyncStorage.multiRemove(OWNED_KEYS));
  await attempt('sweep owned keys', async () => {
    const keys = await AsyncStorage.getAllKeys();
    const ours = keys.filter(k => OWNED_PREFIXES.some(p => k.startsWith(p)));
    if (ours.length) await AsyncStorage.multiRemove(ours);
  });
}

// ── Entry point ───────────────────────────────────────────────────────────────

/**
 * Returns the device to its pre-account state after the server-side delete has
 * succeeded. Safe to call more than once, and never throws — a scrub that
 * partially fails still has to let the caller finish signing the user out.
 *
 * Order matters: background work stops first (it reads the token), storage is
 * cleared last (everything above reads from it).
 */
export async function scrubDevice(): Promise<ScrubResult> {
  const result: ScrubResult = { revoked: [], needsManual: [] };

  await stopBackgroundWork();
  await tearDownNotifications();
  await tearDownHealth(result);
  await tearDownFocusMode(result);
  await resetPrefsToDefaults();
  await clearStorage();

  // Runtime grants we hold but cannot give back on either platform. Listed so
  // the UI can name them rather than sending the user to Settings blind.
  result.needsManual.push('Notifications', 'Location', 'Contacts');
  if (Platform.OS === 'android') result.needsManual.push('Usage access (screen time)');

  console.log(`${TAG} done. revoked=[${result.revoked}] manual=[${result.needsManual}]`);
  return result;
}

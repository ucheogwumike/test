import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import messaging, { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { capture } from '../lib/analytics/posthog';
import { Sentry } from '../lib/sentry';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Android channels are immutable after creation — only name/description can
// change, not sound. Bumped from 'default' because that channel is already
// live on installed devices without a sound, and nothing short of a new
// channel id makes them pick one up.
export const NOTIFICATION_CHANNEL_ID = 'default-v2';

// Passive check — never prompts. Used to reflect the OS's actual permission
// state in the Settings toggle (registerForPushNotifications() below is the
// one that requests/prompts, on an explicit user action).
export async function getPushPermissionStatus(): Promise<Notifications.PermissionStatus> {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function registerForPushNotifications(context: 'post_setup' | 'settings' = 'post_setup'): Promise<string | null> {
  if (Platform.OS === 'android') {
    // Best-effort cleanup of the old soundless channel so it doesn't linger
    // in system settings as a separate, confusing "default" entry.
    await Notifications.deleteNotificationChannelAsync('default').catch(() => {});

    await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      // Base filename of the asset registered via the expo-notifications
      // config plugin's `sounds` array in app.config.js.
      sound: 'notification_sound.wav',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    capture('notification_permission_prompted', { context });
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
    capture('notification_permission_result', { granted: finalStatus === 'granted' });
  }

  if (finalStatus !== 'granted') {
    Sentry.addBreadcrumb({
      category: 'notifications',
      message: 'Push permission not granted',
      level: 'info',
      data: { context, status: finalStatus },
    });
    return null;
  }

  try {
    // iOS: getDevicePushTokenAsync() returns a raw APNs token, which the
    // backend's firebase-admin messaging().send() can't target — it needs an
    // FCM token. @react-native-firebase wraps the APNs token into one.
    if (Platform.OS === 'ios') {
      await messaging().registerDeviceForRemoteMessages();
      return await messaging().getToken();
    }

    const token = await Notifications.getDevicePushTokenAsync();
    return token.data;
  } catch (e) {
    Sentry.captureException(e, { tags: { feature: 'notifications', step: 'get_device_token' } });
    return null;
  }
}

// Backend only ever sends `type` (category enum) + `ref_id` (opaque token) in the
// data payload — see firebase.py payload discipline. The notification's `message`
// is the OS-level alert body, which may itself be a JSON string (see
// utils/notificationMessage.ts) for structured (e.g. INAPP) notifications.
export interface NotificationTapData {
  type?: string;
  ref_id?: string;
  message?: string;
}

function extractTapData(response: Notifications.NotificationResponse): NotificationTapData {
  const data = response.notification.request.content.data as { type?: string; ref_id?: string };
  return {
    type: data?.type,
    ref_id: data?.ref_id,
    message: response.notification.request.content.body ?? undefined,
  };
}

// Fires when the user taps a notification while the app is running (foreground or backgrounded).
export function addNotificationResponseListener(callback: (data: NotificationTapData) => void) {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    callback(extractTapData(response));
  });
}

// Cold start: the tap that launched the app is not delivered to the listener above, so it must be polled once on mount.
export async function getLastNotificationResponse(): Promise<NotificationTapData | null> {
  const response = await Notifications.getLastNotificationResponseAsync();
  return response ? extractTapData(response) : null;
}

function extractFirebaseTapData(message: FirebaseMessagingTypes.RemoteMessage): NotificationTapData {
  const data = message.data as { type?: string; ref_id?: string } | undefined;
  return {
    type: data?.type,
    ref_id: data?.ref_id,
    message: message.notification?.body ?? undefined,
  };
}

// Fallback path for a notification the OS/Firebase displayed and tracked
// natively instead of through expo-notifications — which is what happens
// whenever the app was killed (not just backgrounded) when the push arrived,
// since there's no JS running at that point to run our setNotificationHandler
// and have expo-notifications build/display (and so later recognize) it.
// Firebase's own SDK is what actually delivered it in that case, on both iOS
// (APNs via FCM) and Android, so it's the one with a record of the tap.
export async function getInitialFirebaseNotification(): Promise<NotificationTapData | null> {
  const message = await messaging().getInitialNotification();
  return message ? extractFirebaseTapData(message) : null;
}

export function addFirebaseNotificationOpenedListener(callback: (data: NotificationTapData) => void) {
  return messaging().onNotificationOpenedApp((message) => {
    callback(extractFirebaseTapData(message));
  });
}

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import messaging from '@react-native-firebase/messaging';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Passive check — never prompts. Used to reflect the OS's actual permission
// state in the Settings toggle (registerForPushNotifications() below is the
// one that requests/prompts, on an explicit user action).
export async function getPushPermissionStatus(): Promise<Notifications.PermissionStatus> {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    return null;
  }

  // iOS: getDevicePushTokenAsync() returns a raw APNs token, which the
  // backend's firebase-admin messaging().send() can't target — it needs an
  // FCM token. @react-native-firebase wraps the APNs token into one.
  if (Platform.OS === 'ios') {
    await messaging().registerDeviceForRemoteMessages();
    return messaging().getToken();
  }

  const token = await Notifications.getDevicePushTokenAsync();
  return token.data;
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

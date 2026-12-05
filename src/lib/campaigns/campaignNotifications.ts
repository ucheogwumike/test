import { Platform } from 'react-native';
import type { CampaignKind } from './catalog';

/**
 * Native campaign reminders. Ported from the Replit export's
 * features/campaigns/notifications.ts — this part is genuinely functional
 * (on-device scheduling, no backend involved), so it is not stubbed like the
 * rest of the campaign feature.
 */

/** Cancel only Reviel campaign reminders, never unrelated notifications. Fail explicitly. */
export async function cancelCampaignReminders(kind: CampaignKind, campaignId: string, includeLegacy = false) {
  if (Platform.OS === 'web') return;
  const Notifications = await import('expo-notifications');
  const legacy = kind !== 'people'
    ? Array.from({ length: 7 }, (_, day) => `reviel-campaign-evening-${day}`)
    : ['reviel-campaign-commitment'];
  const ids = legacy.map(id => `${id}:${campaignId}`);
  if (includeLegacy) ids.push(...legacy);
  await Promise.all(ids.map(id => Notifications.cancelScheduledNotificationAsync(id)));
}

/** Schedule only after the person has chosen both the goal and reminder time. */
export async function scheduleGoalReminders(target: number, unit: string, time: string, campaignId: string, reminderText?: string) {
  if (Platform.OS === 'web') throw new Error('Device reminders are available in the mobile app.');
  const Notifications = await import('expo-notifications');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('campaign-commitments', {
    name: 'Chosen commitment reminders', importance: Notifications.AndroidImportance.DEFAULT,
  });
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Notifications are off. Your goal is saved; enable notifications in device Settings for reminders.');
  const ids = Array.from({ length: 7 }, (_, day) => `reviel-campaign-evening-${day}:${campaignId}`);
  await cancelCampaignReminders('evening', campaignId, true);
  const [hour, minute] = time.split(':').map(Number);
  const first = new Date();
  first.setHours(hour, minute, 0, 0);
  try {
    for (let day = 0; day < 7; day++) {
      const date = new Date(first);
      date.setDate(first.getDate() + day);
      if (date.getTime() <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: ids[day],
        content: { title: 'The moment you chose', body: reminderText ?? `Your aim tonight is ${target} ${unit} or less of evening phone use.`, data: { destination: 'campaign-story', campaignId } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'campaign-commitments' },
      });
    }
  } catch (error) {
    await Promise.all(ids.map(id => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
    throw error;
  }
}

/** One explicit reminder, never a recurring schedule or a preview side effect. */
export async function scheduleCampaignReminder(text: string, when: Date, campaignId: string) {
  if (Platform.OS === 'web') throw new Error('Device reminders are available in the mobile app.');
  const Notifications = await import('expo-notifications');
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('campaign-commitments', {
      name: 'Chosen commitment reminders', importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Notifications are off. Enable them in device Settings to schedule your reminder.');
  await cancelCampaignReminders('people', campaignId, true);
  return Notifications.scheduleNotificationAsync({
    identifier: `reviel-campaign-commitment:${campaignId}`,
    content: { title: 'A moment you chose', body: text, data: { destination: 'campaign-story', campaignId } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'campaign-commitments' },
  });
}

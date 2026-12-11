import { Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { recordIOSHistory } from '../lib/deviceActivity';

/**
 * Snapshots iOS doomscrolling/night-usage threshold crossings into local
 * history (see src/lib/deviceActivity.ts) so a quiet stretch where the app
 * never opens still gets captured before Apple's extension overwrites it.
 * Same reasoning and caveats as src/tasks/presenceTask.ts: `defineTask` must
 * run at module scope, and the OS treats `minimumInterval` as a hint it will
 * often stretch, never shrink.
 */

const TAG = '[ScreenTimeIOSTask]';

export const SCREEN_TIME_IOS_TASK = 'reviel-screen-time-ios-history';

// No point checking more often than the shortest thing we're measuring
// (late-night window closes at 6am); half a day keeps one check inside the
// day window and one inside the night window on most schedules the OS picks.
const MINIMUM_INTERVAL_MINUTES = 12 * 60;

TaskManager.defineTask(SCREEN_TIME_IOS_TASK, async () => {
  try {
    await recordIOSHistory();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (e: any) {
    console.log(`${TAG} unexpected failure:`, e?.message ?? e);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerScreenTimeIOSTask(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) {
      console.log(`${TAG} background tasks restricted — not registering`);
      return false;
    }

    if (await TaskManager.isTaskRegisteredAsync(SCREEN_TIME_IOS_TASK)) return true;

    await BackgroundTask.registerTaskAsync(SCREEN_TIME_IOS_TASK, {
      minimumInterval: MINIMUM_INTERVAL_MINUTES,
    });
    console.log(`${TAG} registered (min interval ${MINIMUM_INTERVAL_MINUTES}m)`);
    return true;
  } catch (e: any) {
    console.log(`${TAG} registration failed:`, e?.message ?? e);
    return false;
  }
}

export async function unregisterScreenTimeIOSTask(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    if (!(await TaskManager.isTaskRegisteredAsync(SCREEN_TIME_IOS_TASK))) return;
    await BackgroundTask.unregisterTaskAsync(SCREEN_TIME_IOS_TASK);
    console.log(`${TAG} unregistered`);
  } catch (e: any) {
    console.log(`${TAG} unregister failed:`, e?.message ?? e);
  }
}

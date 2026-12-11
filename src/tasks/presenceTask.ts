import { AppState } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { sendPresenceCheckIn } from '../services/presence';

/**
 * The recurring presence check-in.
 *
 * `defineTask` has to run at module scope, not inside a component: when the OS
 * wakes the app in the background it spins up the JS bundle, runs the task and
 * shuts down again without ever mounting a view, so a definition that lives in
 * a `useEffect` would simply not exist by the time the task fires. That's also
 * why this module is imported from index.ts, ahead of registerRootComponent.
 *
 * Scheduling is the OS's call, not ours. `minimumInterval` is a floor, not a
 * promise — Android's WorkManager enforces a 15-minute minimum, and iOS treats
 * the value as a hint, often batching work into windows it picks based on
 * battery, network and how the app is actually used (frequently overnight).
 * The backend composes hourly on its own anyway, so a missed window costs
 * nothing beyond a gap in the device buffer.
 */

const TAG = '[PresenceTask]';

export const PRESENCE_TASK = 'reviel-presence-check-in';

/** One hour, matching the backend's own hourly compose cadence. The OS will
 * usually run it less often than this; it will never run it more often. */
const MINIMUM_INTERVAL_MINUTES = 60;

TaskManager.defineTask(PRESENCE_TASK, async () => {
  try {
    const outcome = await sendPresenceCheckIn({ interval: 'hourly', source: 'background_check_in' });

    // A signed-out device has nothing to send — that's a successful no-op, not
    // a failure. Reporting Failed would just invite the OS to back off from
    // scheduling a task that's working exactly as intended.
    if (outcome.status === 'failed') return BackgroundTask.BackgroundTaskResult.Failed;
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (e: any) {
    // sendPresenceCheckIn already swallows its own errors, so reaching here
    // means something unexpected — never let it throw out of the task body.
    console.log(`${TAG} unexpected failure:`, e?.message ?? e);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/**
 * Registers the check-in if it isn't already registered. Safe to call on every
 * launch: registrations are persisted by the OS and survive restarts and
 * reboots, so re-registering each time would just churn the schedule.
 */
export async function registerPresenceTask(): Promise<boolean> {
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) {
      // Background execution is off at the OS level (Low Power Mode, a managed
      // device policy, or Background App Refresh turned off).
      console.log(`${TAG} background tasks restricted — not registering`);
      return false;
    }

    if (await TaskManager.isTaskRegisteredAsync(PRESENCE_TASK)) return true;

    await BackgroundTask.registerTaskAsync(PRESENCE_TASK, {
      minimumInterval: MINIMUM_INTERVAL_MINUTES,
    });
    console.log(`${TAG} registered (min interval ${MINIMUM_INTERVAL_MINUTES}m)`);
    return true;
  } catch (e: any) {
    console.log(`${TAG} registration failed:`, e?.message ?? e);
    return false;
  }
}

/**
 * Stops the check-in. Called on sign-out — the task would otherwise keep
 * waking up and finding no session, and a device that's been handed to someone
 * else shouldn't be reporting presence at all.
 */
export async function unregisterPresenceTask(): Promise<void> {
  try {
    if (!(await TaskManager.isTaskRegisteredAsync(PRESENCE_TASK))) return;
    await BackgroundTask.unregisterTaskAsync(PRESENCE_TASK);
    console.log(`${TAG} unregistered`);
  } catch (e: any) {
    console.log(`${TAG} unregister failed:`, e?.message ?? e);
  }
}

/** Floor on how often a foreground reopen will retry — matches the OS's own
 * minimum interval, so this can't out-pace the schedule it's filling gaps in. */
const FOREGROUND_RETRY_COOLDOWN_MS = MINIMUM_INTERVAL_MINUTES * 60 * 1000;

let lastForegroundAttempt = 0;

/**
 * Retries the check-in the moment the app comes back to the foreground.
 *
 * This covers the gap the background task itself can't: Android often wakes
 * it while network access for backgrounded apps is still cut off, so the
 * POST never reaches the server for that hour (see services/presence.ts's
 * isBackgroundTask requests, and reportApiFailure in lib/sentry.ts, which
 * knows not to treat that as an incident). The restriction lifts as soon as
 * the app is foreground again, so reopening is the cheapest moment to pick
 * the hour back up — an ordinary foreground sync, not a special case.
 */
export function startPresenceForegroundRetry(): () => void {
  const sub = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    const now = Date.now();
    if (now - lastForegroundAttempt < FOREGROUND_RETRY_COOLDOWN_MS) return;
    lastForegroundAttempt = now;
    sendPresenceCheckIn({ interval: 'hourly', source: 'foreground_retry' }).catch((e: any) => {
      console.log(`${TAG} foreground retry failed:`, e?.message ?? e);
    });
  });
  return () => sub.remove();
}

/**
 * Dev-only: runs the registered background tasks immediately instead of
 * waiting for the OS. No-op in release builds — the native method only exists
 * in debug. Useful for verifying the check-in end to end without waiting on a
 * scheduling window that may not arrive for hours.
 */
export async function triggerPresenceTaskForTesting(): Promise<void> {
  if (!__DEV__) return;
  try {
    await BackgroundTask.triggerTaskWorkerForTestingAsync();
  } catch (e: any) {
    console.log(`${TAG} manual trigger failed:`, e?.message ?? e);
  }
}

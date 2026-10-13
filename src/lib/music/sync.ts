import { musicApi } from '../../api/account';
import { clearQueuedSummary, getQueuedSummaries } from './aggregation';

/**
 * Drains the local sync queue (plan Section 13) against the now-live
 * POST /api/account/v2/music/sync. Each date is idempotent server-side
 * (upsert on userId + date), so this can run on every poll: today's summary
 * gets re-sent as it changes through the day, and anything left over from a
 * stretch offline just stays queued to retry here rather than being lost.
 */
export async function flushQueuedSummaries(): Promise<void> {
  const queued = await getQueuedSummaries();
  console.log('[DEBUG-SYNC] queue', JSON.stringify(queued));
  for (const summary of queued) {
    try {
      const { data } = await musicApi.sync(summary);
      console.log('[DEBUG-SYNC] response', JSON.stringify(data));
      await clearQueuedSummary(summary.date);
    } catch (e: any) {
      console.log('[DEBUG-SYNC] error', JSON.stringify(e?.response?.data ?? e?.message ?? e));
      console.log('[MusicEngine] sync failed for', summary.date, e);
    }
  }
}

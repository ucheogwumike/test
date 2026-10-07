import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { spotifyApi } from '../../api/account';
import { useAppSelector } from '../../hooks/useAppSelector';
import { buildAndQueueTodaySummary } from './aggregation';
import { diffAndRecordSnapshot, pruneEventsOlderThan } from './snapshotStore';
import type { MusicContext } from './types';

const RAW_EVENT_RETENTION_DAYS = 30;

/**
 * Polls the existing (backend-mediated) Spotify listening snapshot on mount
 * and app foreground, diffs it into local events, and refreshes today's
 * queued DailyMusicSummary. Mount this once, high enough in the tree to stay
 * alive (e.g. alongside the other AppState-driven integration refreshes in
 * ConnectedServicesScreen), and pass the user's currently active context mode.
 *
 * This does not call Spotify directly — see the conversation's architecture
 * decision to build on spotifyApi.getListeningData() rather than a new
 * on-device OAuth flow, since the backend already calls Spotify's Web API
 * itself and the device never holds a token.
 */
export function useMusicEngineSync(context: MusicContext = 'GENERAL') {
  const connected = useAppSelector(s => s.integrations.spotify.connected);
  const contextRef = useRef(context);
  contextRef.current = context;

  const sync = useCallback(async () => {
    if (!connected) return;
    try {
      const { data } = await spotifyApi.getListeningData();
      const listening = data.data ?? null;
      if (!listening) return;
      await diffAndRecordSnapshot(listening, contextRef.current);
      await buildAndQueueTodaySummary(listening);
      await pruneEventsOlderThan(RAW_EVENT_RETENTION_DAYS);
    } catch (e) {
      console.log('[MusicEngine] sync failed', e);
    }
  }, [connected]);

  useEffect(() => {
    sync();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') sync();
    });
    return () => sub.remove();
  }, [sync]);
}

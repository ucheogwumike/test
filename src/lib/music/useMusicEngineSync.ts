import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { spotifyApi, itunesApi } from '../../api/account';
import { useAppSelector } from '../../hooks/useAppSelector';
import { buildAndQueueTodaySummary } from './aggregation';
import { resolveActiveProvider, fromSpotifyListeningData, fromAppleMusicListeningData, emptyProviderData } from './providers';
import { diffAndRecordSnapshot, pruneEventsOlderThan } from './snapshotStore';
import { flushQueuedSummaries } from './sync';
import type { MusicContext, ProviderListeningData } from './types';

const RAW_EVENT_RETENTION_DAYS = 30;

/**
 * Polls whichever music provider is actually connected (Spotify, Apple Music,
 * or just a connected-with-nothing-to-poll YouTube Music — see providers.ts)
 * on mount and app foreground, diffs it into local events, refreshes today's
 * DailyMusicSummary, and flushes the local sync queue to the now-live
 * POST /api/account/v2/music/sync. Mount this once, high enough in the tree
 * to stay alive (e.g. alongside the other AppState-driven integration
 * refreshes in ConnectedServicesScreen), and pass the user's currently
 * active context mode.
 *
 * Only one provider feeds the engine at a time (resolveActiveProvider's
 * priority order) — this does not call any provider's SDK directly, only the
 * backend's own proxied listening endpoints, same as the original Spotify-only
 * version this was generalized from.
 */
export function useMusicEngineSync(context: MusicContext = 'GENERAL') {
  const integrations = useAppSelector(s => ({
    spotify: { connected: s.integrations.spotify.connected },
    itunes: { connected: s.integrations.itunes.connected },
    youtubeMusic: { connected: s.integrations.youtubeMusic.connected },
  }));
  const contextRef = useRef(context);
  contextRef.current = context;

  const sync = useCallback(async () => {
    const provider = resolveActiveProvider(integrations);
    if (!provider) return;

    try {
      let listening: ProviderListeningData;
      if (provider === 'spotify') {
        const { data } = await spotifyApi.getListeningData();
        if (!data.data) return;
        listening = fromSpotifyListeningData(data.data);
      } else if (provider === 'apple_music') {
        const { data } = await itunesApi.getListeningData();
        if (!data.data) return;
        listening = fromAppleMusicListeningData(data.data);
      } else {
        // YouTube Music: connected, but no listening-history API at all —
        // nothing to diff events from here. music/sync still gets whatever
        // the queue already has (e.g. from a provider switch earlier today).
        listening = emptyProviderData(provider);
      }

      await diffAndRecordSnapshot(listening, contextRef.current);
      await buildAndQueueTodaySummary(listening);
      await flushQueuedSummaries();
      await pruneEventsOlderThan(RAW_EVENT_RETENTION_DAYS);
    } catch (e) {
      console.log('[MusicEngine] sync failed', e);
    }
  }, [integrations.spotify.connected, integrations.itunes.connected, integrations.youtubeMusic.connected]);

  useEffect(() => {
    sync();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') sync();
    });
    return () => sub.remove();
  }, [sync]);
}

import { useEffect } from 'react';
import { useAppSelector } from '../../hooks/useAppSelector';
import { startMusicV2PlaysReporter } from './backgroundPlays';

/**
 * Mounts the passive plays reporter (docx Part 2e) for as long as some music
 * app is connected — same connected-provider gate useMusicEngineSync uses.
 * Mount this once, high enough in the tree to stay alive across tabs (see
 * HomeScreen.tsx), not inside the Resources tab/Music screens, since it's
 * meant to keep watching in the background, not just while Music V2 is open.
 */
export function useMusicV2PlaysReporter() {
  const spotifyConnected = useAppSelector((s) => s.integrations.spotify.connected);
  const itunesConnected = useAppSelector((s) => s.integrations.itunes.connected);
  const youtubeMusicConnected = useAppSelector((s) => s.integrations.youtubeMusic.connected);
  const connected = spotifyConnected || itunesConnected || youtubeMusicConnected;

  useEffect(() => {
    if (!connected) return;
    return startMusicV2PlaysReporter();
  }, [connected]);
}

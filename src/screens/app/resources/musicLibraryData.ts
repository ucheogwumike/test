import { computeRecommendationMix, type ProviderListeningData, type RecommendationCandidate } from '../../../lib/music';

export type MusicLibraryTab = 'favorites' | 'recommended' | 'playlists';

// "Recommended" = the on-device recommendation engine's real output (plan
// Section 10) — multi-day listening history, scored and bucketed into
// familiar/adjacent/discovery — not static editorial copy. Works off
// whichever provider is actually connected (see providers.ts).
export function getRecommendedArtists(listening: ProviderListeningData | null): Promise<RecommendationCandidate[]> {
  if (!listening) return Promise.resolve([]);
  return computeRecommendationMix(listening);
}

// Recovers a real Spotify id from a recommendation candidate's artistKey
// (see snapshotStore.ts's artistKeyFor) when one is available, so a
// recommended artist can be played in-app instead of only search-opened.
export function artistIdFromKey(artistKey: string): string | null {
  return artistKey.startsWith('id:') ? artistKey.slice(3) : null;
}

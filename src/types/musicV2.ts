// Types for the "Music feature V2" backend contract — see
// Downloads/Reviel Frontend Integration Reaction Feedback and Music.docx,
// Part 2a–2e. Routes live under /api/account/v2/music/*, distinct from the
// older on-device listening-history engine in src/lib/music.

export type MusicMoment = 'sleep' | 'wound_up' | 'low' | 'focus' | 'switch_off';

export const MUSIC_V2_MOMENTS: MusicMoment[] = ['sleep', 'wound_up', 'low', 'focus', 'switch_off'];

export const MUSIC_V2_MOMENT_LABELS: Record<MusicMoment, string> = {
  sleep: 'Wind down',
  wound_up: 'Wound up',
  low: 'Low',
  focus: 'Focus',
  switch_off: 'Switch off',
};

export type MusicV2Provider = 'spotify' | 'apple_music' | 'youtube_music';

export type MusicV2Helps = 'yes' | 'sometimes' | 'no';
export type MusicV2LowDirection = 'sit' | 'lift';
export type MusicV2OfferMode = 'offer' | 'ask';

export interface MusicV2Source {
  catalog: string;
  id: string;
  isrc?: string;
  url?: string;
  storefront?: string;
}

// A row from /music/search. Picks and avoid are sent back to /music/setup
// exactly as received here — the backend owns the shape, the app is opaque to it.
export interface MusicV2Row {
  kind: 'artist' | 'playlist' | 'song' | 'album';
  name: string;
  subtitle?: string;
  artist?: string;
  artwork_url?: string | null;
  own?: boolean;
  source: MusicV2Source;
  preview_url?: string | null;
}

export type MusicV2MappedStatus = 'ok' | 'pending' | 'not_found' | 'name_only' | 'failed' | 'no_provider';

export interface MusicV2SetupPickRow extends MusicV2Row {
  mapped?: {
    provider: string;
    status: MusicV2MappedStatus;
    id_field?: string;
    id?: string;
    via?: string;
    alt_version?: boolean;
  };
}

export interface MusicV2SearchGroup {
  type: 'artists' | 'playlists' | 'songs' | 'albums';
  kind: 'artist' | 'playlist' | 'song' | 'album';
  title: string;
  items: MusicV2Row[];
}

export interface MusicV2SearchData {
  query: string;
  storefront: string;
  provider: MusicV2Provider;
  groups: MusicV2SearchGroup[];
}

export interface MusicV2Setup {
  helps: MusicV2Helps | null;
  moments: MusicMoment[];
  picks: Partial<Record<MusicMoment, MusicV2SetupPickRow[]>>;
  not_sure: MusicMoment[];
  low_direction?: MusicV2LowDirection | null;
  avoid: MusicV2SetupPickRow[];
  offer_mode: MusicV2OfferMode | null;
}

export interface MusicV2SetupData {
  provider: MusicV2Provider | null;
  complete: boolean;
  conversion?: { pending: number; counts: { ok: number; not_found: number } };
  setup: MusicV2Setup;
}

// What a save sends — only the keys that changed.
export interface MusicV2SetupPatch {
  helps?: MusicV2Helps;
  moments?: MusicMoment[];
  picks?: Partial<Record<MusicMoment, MusicV2Row[]>>;
  not_sure?: MusicMoment[];
  low_direction?: MusicV2LowDirection;
  avoid?: MusicV2Row[];
  offer_mode?: MusicV2OfferMode;
  complete?: boolean;
}

export type MusicV2PlayTarget = {
  provider: MusicV2Provider | string;
  spotify_uri?: string;
  apple_catalog_id?: string;
  apple_library_id?: string;
  external_url?: string;
  search?: boolean;
} | null;

export interface MusicV2TodayItem {
  title: string;
  artist: string | null;
  kind: 'song' | 'album' | 'playlist';
  origin: string;
  artwork_url?: string | null;
  play: MusicV2PlayTarget;
  preview_url?: string | null;
}

export interface MusicV2RecentItem extends MusicV2TodayItem {
  heard_at: string;
  moment: MusicMoment;
  moment_label: string | null;
}

export interface MusicV2TodayData {
  provider: MusicV2Provider | null;
  moment: MusicMoment;
  default_moment: MusicMoment;
  moments: { key: MusicMoment; label: string; chosen: boolean }[];
  mix: { title: string; moment: MusicMoment; label: string; items: MusicV2TodayItem[] };
  picks: { moment: MusicMoment; items: MusicV2Row[]; max: number; chosen: boolean; not_sure: boolean };
  recent: MusicV2RecentItem[];
  previews_enabled: boolean;
}

export interface MusicV2PlayEvent {
  title: string;
  startedAt: string;
  artist?: string;
  album?: string;
  app?: 'spotify' | 'apple_music' | 'youtube_music' | 'other';
  durationMs?: number;
  listenedMs?: number;
  completed?: boolean;
  skipped?: boolean;
  viaReviel?: boolean;
  trackId?: string;
}

export interface MusicV2PlaysSubmitResult {
  accepted: number;
  duplicates: number;
  rejected: { index: number; reason: string }[];
}

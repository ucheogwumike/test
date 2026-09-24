// Full background-theme catalog, ported from the Reviel-Mobile-App-Latest
// reference app's constants/themes.ts. Video ids are kept identical to the
// ones this app already used ('ocean' | 'forest' | 'waterfall' | 'mountain' |
// 'desert') so existing saved selections (AsyncStorage) keep working — only
// the new nature/space/art/color categories are additions.

export type ThemeCategory = 'video' | 'nature' | 'space' | 'art' | 'color';
export type ThemeKind = 'video' | 'image' | 'color';

export type ThemeId =
  | 'ocean' | 'forest' | 'waterfall' | 'mountain' | 'desert'
  | 'waterfall-valley' | 'misty-lake' | 'forest-lake' | 'mountain-lake'
  | 'milky-way' | 'crescent-moon' | 'mountain-clouds'
  | 'cloud-wash' | 'blue-horizon' | 'deep-movement' | 'blue-stillness'
  | 'deep-teal' | 'quiet-plum' | 'warm-sand';

export interface ThemeOption {
  id: ThemeId;
  category: ThemeCategory;
  kind: ThemeKind;
  title: string;
  description: string;
  /** kind === 'image' only — a bundled require() id. */
  image?: number;
  /** kind === 'color' only. */
  color?: string;
  /** kind === 'video' only — a still frame for the picker's preview tile. */
  poster?: number;
}

export const THEME_CATEGORIES: { id: ThemeCategory; label: string; description: string }[] = [
  { id: 'video', label: 'Video',   description: 'Gentle moving scenes' },
  { id: 'nature', label: 'Nature', description: 'Earth and open air' },
  { id: 'space', label: 'Space',   description: 'A little more distance' },
  { id: 'art', label: 'Artwork',   description: 'Soft visual texture' },
  { id: 'color', label: 'Color',   description: 'Quiet, no imagery' },
];

export const THEME_OPTIONS: ThemeOption[] = [
  // ── Video (backed by the app's existing remote/cached background videos —
  // see components/AppBackground.tsx) ──
  { id: 'ocean',     category: 'video', kind: 'video', title: 'Ocean',      description: 'The original Reviel tide', poster: require('../../assets/themes/video-ocean-poster.jpg') },
  { id: 'forest',    category: 'video', kind: 'video', title: 'Forest path', description: 'A slow walk through green', poster: require('../../assets/themes/video-forest-poster.jpg') },
  { id: 'waterfall', category: 'video', kind: 'video', title: 'Waterfall',  description: 'A steady, clear flow', poster: require('../../assets/themes/video-waterfall-poster.jpg') },
  { id: 'mountain',  category: 'video', kind: 'video', title: 'Alpine air', description: 'Open hills and soft cloud', poster: require('../../assets/themes/video-mountain-poster.jpg') },
  { id: 'desert',    category: 'video', kind: 'video', title: 'Desert light', description: 'Warm, wide, and still', poster: require('../../assets/themes/video-desert-poster.jpg') },

  // ── Nature ──
  { id: 'waterfall-valley', category: 'nature', kind: 'image', title: 'Waterfall valley', description: 'Cool water, held by green', image: require('../../assets/themes/nature-waterfall-valley.jpg') },
  { id: 'misty-lake',       category: 'nature', kind: 'image', title: 'Misty lake',       description: 'Blue distance after rain',   image: require('../../assets/themes/nature-misty-lake.jpg') },
  { id: 'forest-lake',      category: 'nature', kind: 'image', title: 'Forest mirror',    description: 'Pines, mist, and still water', image: require('../../assets/themes/nature-forest-lake.jpg') },
  { id: 'mountain-lake',    category: 'nature', kind: 'image', title: 'Mountain lake',    description: 'Quiet air beneath the ridge', image: require('../../assets/themes/nature-mountain-lake.jpg') },

  // ── Space ──
  { id: 'milky-way',       category: 'space', kind: 'image', title: 'Milky Way',      description: 'A wide, star filled pause',  image: require('../../assets/themes/space-milky-way.jpg') },
  { id: 'crescent-moon',   category: 'space', kind: 'image', title: 'Crescent moon',  description: 'A small light in the dark',  image: require('../../assets/themes/space-crescent-moon.jpg') },
  { id: 'mountain-clouds', category: 'space', kind: 'image', title: 'Mountain night', description: 'Blue distance and low clouds', image: require('../../assets/themes/space-mountain-clouds.jpg') },

  // ── Artwork ──
  { id: 'cloud-wash',     category: 'art', kind: 'image', title: 'Cloud wash',    description: 'Light, soft, and spacious', image: require('../../assets/themes/art-blue-white.jpg') },
  { id: 'blue-horizon',   category: 'art', kind: 'image', title: 'Blue horizon',  description: 'Slow waves in pigment',     image: require('../../assets/themes/art-blue-yellow-waves.jpg') },
  { id: 'deep-movement',  category: 'art', kind: 'image', title: 'Deep movement', description: 'A darker, fluid rhythm',    image: require('../../assets/themes/art-deep-abstract.jpg') },
  { id: 'blue-stillness', category: 'art', kind: 'image', title: 'Blue stillness', description: 'Cool texture, quiet edges', image: require('../../assets/themes/art-blue-black.jpg') },

  // ── Color ──
  { id: 'deep-teal',  category: 'color', kind: 'color', title: 'Deep teal',  description: 'Steady and spacious',       color: '#183E4A' },
  { id: 'quiet-plum', category: 'color', kind: 'color', title: 'Quiet plum', description: 'Low light, gentle depth',   color: '#302A4A' },
  { id: 'warm-sand',  category: 'color', kind: 'color', title: 'Warm sand',  description: 'Soft warmth, no distraction', color: '#67513D' },
];

export const DEFAULT_THEME_ID: ThemeId = 'ocean';

export function getThemeById(id: string | null | undefined): ThemeOption {
  return THEME_OPTIONS.find(option => option.id === id) ?? THEME_OPTIONS[0];
}

// ─── Glass tone ─────────────────────────────────────────────────────────────
// Which of the app's four navigation-chrome tints (see colors.glassNavigation*)
// reads best over a given background — ported from the reference app's
// getThemeGlassTone(). Curated per theme rather than derived, same as there;
// anything not called out below defaults to 'dark', which reads fine over
// every theme.

export type ThemeGlassTone = 'ocean' | 'warm' | 'forest' | 'dark';

const GLASS_TONE_BY_ID: Partial<Record<ThemeId, ThemeGlassTone>> = {
  ocean: 'ocean',
  waterfall: 'forest',
  forest: 'forest',
  desert: 'warm',
  'waterfall-valley': 'forest',
  'misty-lake': 'ocean',
  'forest-lake': 'forest',
  'mountain-lake': 'forest',
  'cloud-wash': 'ocean',
  'blue-horizon': 'ocean',
  'deep-teal': 'ocean',
  'warm-sand': 'warm',
};

export function getThemeGlassTone(theme: ThemeOption): ThemeGlassTone {
  return GLASS_TONE_BY_ID[theme.id] ?? 'dark';
}

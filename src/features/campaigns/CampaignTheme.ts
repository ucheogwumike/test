import colors from '../../constants/colors';
import { hexAlpha } from '../../constants/accentColors';
import { Archivo, CanelaText } from '../../constants/fonts';

/**
 * Campaign tokens mapped onto this app's existing design system
 * (constants/colors.ts) — ported from the Replit export's CampaignTheme.ts,
 * which did the same mapping against its own (light/dark-themed) palette.
 * This app's colors.ts is flat, so these read straight off it.
 */
export const CAMP = {
  skyTop: colors.ink,
  sky: colors.ink,
  skyLow: colors.ink,
  lilac: colors.cloud,
  lilacDeep: colors.frostText,
  plum: colors.seaDeep,
  cobalt: colors.ink,
  indigo: colors.paper,
  ink: colors.ink,
  inkSoft: colors.cloud,
  muted: colors.frostText,
  apricot: colors.sand,
  apricotDeep: colors.sand,
  apricotInk: colors.sand,
  cream: colors.paper,
  cushion: colors.glassSea,
  raised: colors.frostOption,
  line: hexAlpha(colors.paper, 0.16),
  lineStrong: hexAlpha(colors.paper, 0.34),
  creamSoft: hexAlpha(colors.paper, 0.84),
  creamLine: hexAlpha(colors.paper, 0.22),
  danger: colors.notificationDanger,
  dangerSurface: colors.notificationDangerSurface,
  backdrop: colors.modalBackdrop,
  sea: colors.sea,
  gold: colors.sand,
  goldSoft: colors.secondary,
} as const;

export const FONT = {
  display: CanelaText.Medium,
  body: Archivo.Regular,
  medium: Archivo.Medium,
  semi: Archivo.SemiBold,
  bold: Archivo.Bold,
} as const;

/**
 * Shared design tokens — ported from the Figma-matched reference app
 * (Reviel-Mobile-App-Latest) so both apps share one visual identity.
 */

const colors = {
  // Legacy aliases (kept for backward compatibility)
  text: '#121212',
  tint: '#243E4F',

  // Core surfaces
  background: '#FAFAFA',
  foreground: '#121212',

  // Cards / elevated surfaces
  card: '#EDF2F5',
  cardForeground: '#121212',

  // Primary action color (buttons, links, active states)
  primary: '#243E4F',
  primaryForeground: '#FAFAFA',

  // Secondary / less-emphasis interactive surfaces
  secondary: '#EBD9B1',
  secondaryForeground: '#243E4F',

  // Muted / subdued elements (dividers, timestamps, placeholders)
  muted: '#E1E1E1',
  mutedForeground: '#97989A',

  // Accent highlights (badges, selected items, focus rings)
  accent: '#D6B363',
  accentForeground: '#243E4F',

  // Destructive actions (delete, error states)
  destructive: '#806B3B',
  destructiveForeground: '#FAFAFA',

  // Borders and input outlines
  border: '#C8D8E2',
  input: '#C8D8E2',

  // Reviel-specific atmosphere tokens
  ink: '#243E4F',
  paper: '#FAFAFA',
  sea: '#487C9E',
  seaDeep: '#243E4F',
  cloud: '#C8D8E2',
  sand: '#D6B363',
  frost: 'rgba(0, 0, 0, 0.20)',
  frostOption: 'rgba(64, 112, 142, 0.58)',
  frostBorder: 'rgba(232, 233, 233, 0.64)',
  frostText: '#A4BECF',
  glass: 'rgba(255, 255, 255, 0.10)',
  glassStrong: 'rgba(255, 255, 255, 0.20)',
  glassBorder: 'rgba(255, 255, 255, 0.38)',
  glassChrome: 'rgba(14, 43, 60, 0.66)',
  glassChromeBorder: 'rgba(237, 247, 250, 0.42)',
  glassSea: 'rgba(72, 124, 158, 0.40)',
  glassSeaBorder: 'rgba(232, 233, 233, 0.20)',
  glassSeaStrong: 'rgba(255, 255, 255, 0.40)',
  glassNavigationOcean: 'rgba(38, 82, 103, 0.64)',
  glassNavigationWarm: 'rgba(83, 59, 43, 0.64)',
  glassNavigationForest: 'rgba(39, 67, 57, 0.64)',
  glassNavigationDark: 'rgba(12, 19, 25, 0.68)',
  glassNavigationBorder: 'rgba(255, 255, 255, 0.24)',
  frostHistory: 'rgba(0, 0, 0, 0.34)',

  // Onboarding answer "carry" tones — visual associations, not scores
  carryWork: '#D9AA67',
  carryMoney: '#92B7A9',
  carryFamily: '#DEA397',
  carrySleep: '#8EABC4',
  carryDeadlines: '#C39CCB',
  carryHealth: '#8FC1AF',
  carryCare: '#D3A78E',
  carryRelationship: '#B3A2D0',
  carryResponsibility: '#CDB96D',
  carryEverything: '#9FB5C3',
  modalBackdrop: 'rgba(0, 0, 0, 0.56)',
  dangerAction: '#F24141',
  notificationPanel: 'rgba(0, 0, 0, 0.40)',
  notificationHeader: 'rgba(0, 0, 0, 0.20)',
  notificationAction: 'rgba(255, 255, 255, 0.30)',
  notificationDivider: 'rgba(232, 233, 233, 0.30)',
  notificationInfo: '#73CBF2',
  notificationInfoSurface: 'rgba(115, 203, 242, 0.30)',
  notificationDanger: '#C25745',
  notificationDangerSurface: 'rgba(194, 87, 69, 0.30)',
  notificationBlue: '#007AFF',
  notificationBlueSurface: 'rgba(0, 122, 255, 0.30)',

  // Google brand mark colors
  googleBlue: '#4285F4',
  googleGreen: '#34A853',
  googleYellow: '#FBBC05',
  googleRed: '#EA4335',

  // Positive confirmation states
  success: '#36B778',
  successForeground: '#FAFAFA',

  // Border radius (px). Applies to cards, buttons, inputs, and modals.
  radius: 8,
} as const;

export default colors;

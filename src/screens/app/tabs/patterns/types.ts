import type React from 'react';

export type SignalTone = 'steady' | 'watch' | 'support';

export type SignalIcon = React.ComponentType<{
  size?: number;
  color?: string;
  weight?: 'regular' | 'bold' | 'fill' | 'duotone';
}>;

/**
 * Whether the "your usual" comparison is backed by real history:
 *  - 'real'     compared against the person's own recent data
 *  - 'learning' no baseline yet (backend has no history for it) — copy stays
 *               factual and the rail says the usual is still being learned
 *  - 'fact'     no comparison applies (e.g. weather), shown as a fact
 */
export type BaselineKind = 'real' | 'learning' | 'fact';

export type SignalVisualData =
  | { kind: 'trend'; title: string; values: number[]; usual: number; unit: string; preview: boolean }
  | { kind: 'sleep'; values: number[]; labels: string[]; usualLow: number; usualHigh: number; usualLabel: string; lastLabel: string; preview: boolean }
  | { kind: 'steps'; eyebrow: string; title: string; values: number[]; labels: string[]; usual: number | null; usualCaption: string; valueLabel: string; timing: string; preview: boolean }
  | { kind: 'calendar'; title: string; blocks: { x: number; width: number; after: boolean }[]; afterHours: boolean; workdayEndLabel: string | null }
  | { kind: 'screen'; usualMinutes: number; todayMinutes: number; preview: boolean }
  | { kind: 'night'; usualMinutes: number; lastMinutes: number; preview: boolean }
  | { kind: 'scrolling'; count: number; sessions: { label: string; minutes: number }[]; note: string }
  | { kind: 'weather'; temp: string; condition: string; uv: number; uvBand: string };

export interface DailySignal {
  id: string;
  label: string;
  value: string;
  timing: string;
  comparison: string;
  comparisonTone: SignalTone;
  /** 0–100 position of today's value along the "your usual" rail; null → no rail marker. */
  comparisonPosition: number | null;
  baseline: BaselineKind;
  source: string;
  headline: string;
  meaning: string;
  guidance: string;
  /** Short imperative used in Reflections' "make the rest of today easier" list. */
  stepTitle: string;
  Icon: SignalIcon;
  visual: SignalVisualData;
}

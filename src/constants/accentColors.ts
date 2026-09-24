// Shared per-option accent colours used across onboarding and patterns screens.

export const AMBER = '#E8A030';
export const ENERGY_LOW = '#DC2626';
export const ENERGY_MID = AMBER;
export const ENERGY_HIGH = '#16A34A';

function interpolateChannel(start: number, end: number, progress: number): number {
  return Math.round(start + (end - start) * progress);
}

function interpolateHex(start: string, end: string, progress: number): string {
  const normalized = Math.max(0, Math.min(progress, 1));
  const startChannels = [
    parseInt(start.slice(1, 3), 16),
    parseInt(start.slice(3, 5), 16),
    parseInt(start.slice(5, 7), 16),
  ];
  const endChannels = [
    parseInt(end.slice(1, 3), 16),
    parseInt(end.slice(3, 5), 16),
    parseInt(end.slice(5, 7), 16),
  ];

  return `#${startChannels
    .map((channel, index) =>
      interpolateChannel(channel, endChannels[index], normalized).toString(16).padStart(2, '0'),
    )
    .join('')}`;
}

export function getEnergyColor(value: number): string {
  const energy = Math.max(0, Math.min(100, value));
  return energy <= 50
    ? interpolateHex(ENERGY_LOW, ENERGY_MID, energy / 50)
    : interpolateHex(ENERGY_MID, ENERGY_HIGH, (energy - 50) / 50);
}

export const FEELING_COLOR: Record<string, string> = {
  'Overwhelmed':    '#C94040', // deep red: pressure and intensity
  'Anxious':        '#D97706', // amber: nervous energy
  'Tired':          '#6366F1', // soft indigo: heavy and drowsy
  'Numb':           '#64748B', // slate grey: flat and disconnected
  'Okay':           '#0891B2', // calm teal: balanced
  'Good':           '#16A34A', // warm green: alive and positive
  'Something else': '#9333EA', // violet: complex and open
};

export const SLEEP_COLOR: Record<string, string> = {
  'Well':   '#16A34A',
  'Okay':   '#E8A030',
  'Poorly': '#EA580C',
  'Barely': '#DC2626',
};

export const STRESSOR_COLOR: Record<string, string> = {
  'Work':                   '#3B82F6',
  'Caregiving':             '#EA580C',
  'Health':                 '#DC2626',
  'Relationships':          '#EC4899',
  'Money':                  '#16A34A',
  "Something I can't name": '#9333EA',
};

export const WORK_COLOR = ['#0891B2', '#3B82F6', '#EA580C', '#8B5CF6'];

// Utility: hex colour → rgba with given alpha
export function hexAlpha(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

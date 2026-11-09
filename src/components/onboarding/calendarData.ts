export type WeekDay = {
  key: string;
  label: string;
  date: number;
  isToday: boolean;
};

export type LocalWeek = { monthLabel: string; days: WeekDay[] };

/** Device-local calendar dates. Calendar arithmetic, not 24-hour UTC increments, preserves DST. */
export function localWeek(date: Date = new Date()): LocalWeek {
  if (!Number.isFinite(date.getTime())) throw new RangeError('A valid local date is required.');
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const monday = new Date(today);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const dates = Array.from({ length: 7 }, (_, i) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
  );
  const first = dates[0];
  const last = dates[6];
  const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
  const monthLabel = first.getFullYear() !== last.getFullYear()
    ? `${month(first)} ${first.getFullYear()} / ${month(last)} ${last.getFullYear()}`
    : first.getMonth() !== last.getMonth()
      ? `${month(first)} / ${month(last)} ${first.getFullYear()}`
      : `${month(first)} ${first.getFullYear()}`;
  return {
    monthLabel,
    days: dates.map((d) => ({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      date: d.getDate(),
      isToday: d.getTime() === today.getTime(),
    })),
  };
}

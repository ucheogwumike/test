// Local-calendar date helpers. The app used to build "YYYY-MM-DD" strings with
// `toISOString().split('T')[0]`, which is the *UTC* date — in the evening for
// anyone west of UTC (or the early morning east of it) that is a different
// calendar day than the one the person is actually in. Parsing those strings
// back with `new Date('YYYY-MM-DD')` had the mirror-image bug: a date-only
// string is read as UTC midnight, which is the previous evening locally.

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day as "YYYY-MM-DD". */
export function localDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses "YYYY-MM-DD" as local midnight; anything else falls through to Date. */
export function parseLocalDate(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

export function startOfLocalDay(d: Date = new Date()): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

export function addLocalDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

/** Monday–Sunday of the current local week as day keys. */
export function localWeekBounds(now: Date = new Date()): { start: string; end: string } {
  const monday = addLocalDays(startOfLocalDay(now), -((now.getDay() + 6) % 7));
  return { start: localDateKey(monday), end: localDateKey(addLocalDays(monday, 6)) };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

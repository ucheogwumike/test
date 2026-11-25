import { localDateKey, parseLocalDate, startOfLocalDay, addLocalDays, localWeekBounds, median } from './dates';

describe('localDateKey', () => {
  it('formats a local date as YYYY-MM-DD, zero-padded', () => {
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localDateKey(new Date(2026, 10, 25))).toBe('2026-11-25');
  });

  it('uses local fields, not UTC — the bug this module exists to avoid', () => {
    // 11pm local time still reads as the same local calendar day, even
    // though toISOString() would already have rolled over to the next
    // UTC day for anyone west of UTC.
    const lateEvening = new Date(2026, 5, 14, 23, 30);
    expect(localDateKey(lateEvening)).toBe('2026-06-14');
  });
});

describe('parseLocalDate', () => {
  it('parses YYYY-MM-DD as local midnight, not UTC midnight', () => {
    const d = parseLocalDate('2026-03-10');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(2);
    expect(d.getDate()).toBe(10);
    expect(d.getHours()).toBe(0);
  });

  it('round-trips with localDateKey', () => {
    expect(localDateKey(parseLocalDate('2026-12-31'))).toBe('2026-12-31');
  });
});

describe('startOfLocalDay', () => {
  it('zeroes out the time but keeps the local date', () => {
    const d = startOfLocalDay(new Date(2026, 4, 1, 17, 45, 30));
    expect(d.getHours()).toBe(0);
    expect(d.getMinutes()).toBe(0);
    expect(d.getSeconds()).toBe(0);
    expect(d.getDate()).toBe(1);
  });
});

describe('addLocalDays', () => {
  it('adds days without mutating the input', () => {
    const base = new Date(2026, 0, 30);
    const result = addLocalDays(base, 3);
    expect(localDateKey(result)).toBe('2026-02-02');
    expect(localDateKey(base)).toBe('2026-01-30');
  });

  it('supports negative offsets', () => {
    expect(localDateKey(addLocalDays(new Date(2026, 0, 1), -1))).toBe('2025-12-31');
  });
});

describe('localWeekBounds', () => {
  it('returns Monday–Sunday for a mid-week date', () => {
    // 2026-11-25 is a Wednesday.
    expect(localWeekBounds(new Date(2026, 10, 25))).toEqual({
      start: '2026-11-23',
      end: '2026-11-29',
    });
  });

  it('treats Sunday as the end of the current week, not the start of the next', () => {
    // 2026-11-29 is a Sunday.
    expect(localWeekBounds(new Date(2026, 10, 29))).toEqual({
      start: '2026-11-23',
      end: '2026-11-29',
    });
  });

  it('treats Monday as the start of a new week', () => {
    expect(localWeekBounds(new Date(2026, 10, 30))).toEqual({
      start: '2026-11-30',
      end: '2026-12-06',
    });
  });
});

describe('median', () => {
  it('returns null for an empty array', () => {
    expect(median([])).toBeNull();
  });

  it('returns the middle value for an odd-length array', () => {
    expect(median([5, 1, 3])).toBe(3);
  });

  it('averages the two middle values for an even-length array', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it('does not mutate the input array', () => {
    const input = [3, 1, 2];
    median(input);
    expect(input).toEqual([3, 1, 2]);
  });
});

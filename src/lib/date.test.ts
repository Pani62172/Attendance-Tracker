import { describe, expect, it } from 'vitest';
import { formatDisplayDate, getLocalTodayISO, isValidISODate } from './date';

describe('date helpers', () => {
  it('formats local today date as YYYY-MM-DD', () => {
    const localNoon = new Date(2026, 11, 10, 23, 45, 0);
    expect(getLocalTodayISO(localNoon)).toBe('2026-12-10');
  });

  it('validates real calendar dates strictly', () => {
    expect(isValidISODate('2026-12-10')).toBe(true);
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(isValidISODate('12-10-2026')).toBe(false);
  });

  it('labels Today and Yesterday relative to local date', () => {
    const now = new Date(2026, 11, 10, 12, 0, 0);
    expect(formatDisplayDate('2026-12-10', now)).toBe('Today (2026-12-10)');
    expect(formatDisplayDate('2026-12-09', now)).toBe('Yesterday (2026-12-09)');
    expect(formatDisplayDate('2026-12-08', now)).toContain('Dec 8, 2026');
  });
});

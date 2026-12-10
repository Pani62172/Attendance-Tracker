/**
 * Returns today's date in YYYY-MM-DD using the user's local timezone
 * (avoiding UTC day-shift bugs near midnight).
 */
export function getLocalTodayISO(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Validates that a string is a real calendar date in YYYY-MM-DD format.
 */
export function isValidISODate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Formats YYYY-MM-DD for display, labeling Today and Yesterday when applicable.
 */
export function formatDisplayDate(isoDate: string, now: Date = new Date()): string {
  const today = getLocalTodayISO(now);
  if (isoDate === today) return `Today (${isoDate})`;

  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  if (isoDate === getLocalTodayISO(yesterdayDate)) {
    return `Yesterday (${isoDate})`;
  }

  if (!isValidISODate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  return utcDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

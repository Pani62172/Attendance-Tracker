import type { AttendanceLog, AttendanceStatus, Subject } from '../types/attendance';

export interface CalendarCell {
  isoDate: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
}

export interface DaySubjectBadge {
  subjectId: string;
  subjectName: string;
  subjectCode: string | null;
  status: AttendanceStatus;
  count: number;
}

export interface DaySummary {
  isoDate: string;
  badges: DaySubjectBadge[];
  logs: AttendanceLog[];
  attendedCount: number;
  missedCount: number;
  cancelledCount: number;
}

export function formatYearMonth(year: number, monthIndex: number): string {
  return new Date(Date.UTC(year, monthIndex, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function toISODateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Builds a Monday-first 6-week (or 5-week) calendar grid for a given year and 0-based month.
 */
export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const lastOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0));

  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const daysInMonth = lastOfMonth.getUTCDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayDate = new Date(Date.UTC(year, monthIndex, 1 - startOffset + i));
    cells.push({
      isoDate: toISODateUTC(dayDate),
      dayOfMonth: dayDate.getUTCDate(),
      inCurrentMonth:
        dayDate.getUTCFullYear() === year &&
        dayDate.getUTCMonth() === monthIndex,
    });
  }

  return cells;
}

const STATUS_ORDER: Record<AttendanceStatus, number> = {
  attended: 0,
  missed: 1,
  cancelled: 2,
};

/**
 * Groups logs by session_date and aggregates per (subject, status) badges so
 * multiple classes of the same subject on one day render cleanly (e.g. "OS ×2").
 */
export function buildDaySummaries(
  logs: AttendanceLog[],
  subjects: Subject[],
): Record<string, DaySummary> {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const summaries: Record<string, DaySummary> = {};

  for (const log of logs) {
    const summary = (summaries[log.session_date] ??= {
      isoDate: log.session_date,
      badges: [],
      logs: [],
      attendedCount: 0,
      missedCount: 0,
      cancelledCount: 0,
    });

    summary.logs.push(log);
    if (log.status === 'attended') summary.attendedCount += 1;
    else if (log.status === 'missed') summary.missedCount += 1;
    else summary.cancelledCount += 1;
  }

  for (const summary of Object.values(summaries)) {
    summary.logs.sort((a, b) => b.created_at.localeCompare(a.created_at));

    const badgeMap = new Map<string, DaySubjectBadge>();
    for (const log of summary.logs) {
      const key = `${log.subject_id}:${log.status}`;
      const existing = badgeMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        const subject = subjectMap.get(log.subject_id);
        badgeMap.set(key, {
          subjectId: log.subject_id,
          subjectName: subject?.name ?? 'Deleted subject',
          subjectCode: subject?.code ?? null,
          status: log.status,
          count: 1,
        });
      }
    }

    summary.badges = Array.from(badgeMap.values()).sort((a, b) => {
      if (STATUS_ORDER[a.status] !== STATUS_ORDER[b.status]) {
        return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      }
      return a.subjectName.localeCompare(b.subjectName);
    });
  }

  return summaries;
}

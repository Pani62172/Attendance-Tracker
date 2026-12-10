import { describe, expect, it } from 'vitest';
import { buildDaySummaries, buildMonthGrid, formatYearMonth } from './calendar';
import type { AttendanceLog, Subject } from '../types/attendance';

function makeSubject(id: string, name: string, code: string | null = null): Subject {
  return {
    id,
    user_id: 'user-1',
    name,
    code,
    target_percentage: 75,
    initial_attended: 0,
    initial_missed: 0,
    is_archived: false,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };
}

function makeLog(
  id: string,
  subjectId: string,
  sessionDate: string,
  status: AttendanceLog['status'],
): AttendanceLog {
  return {
    id,
    user_id: 'user-1',
    subject_id: subjectId,
    session_date: sessionDate,
    status,
    note: null,
    created_at: '2026-12-10T10:00:00Z',
  };
}

describe('calendar helpers', () => {
  it('formats month and year cleanly', () => {
    expect(formatYearMonth(2026, 11)).toBe('December 2026');
  });

  it('builds a Monday-first calendar grid aligned to week rows', () => {
    // Dec 1, 2026 is a Tuesday => Monday Nov 30 should be first cell
    const grid = buildMonthGrid(2026, 11);
    expect(grid.length % 7).toBe(0);
    expect(grid[0]).toEqual({
      isoDate: '2026-11-30',
      dayOfMonth: 30,
      inCurrentMonth: false,
    });
    expect(grid[1]).toEqual({
      isoDate: '2026-12-01',
      dayOfMonth: 1,
      inCurrentMonth: true,
    });
    expect(grid.some((c) => c.isoDate === '2026-12-31' && c.inCurrentMonth)).toBe(
      true,
    );
  });

  it('aggregates multiple logs per subject & status into day badges', () => {
    const subjects = [
      makeSubject('sub-1', 'Data Structures', 'CS201'),
      makeSubject('sub-2', 'Linear Algebra', 'MA102'),
    ];
    const logs = [
      makeLog('1', 'sub-1', '2026-12-10', 'attended'),
      makeLog('2', 'sub-1', '2026-12-10', 'attended'),
      makeLog('3', 'sub-2', '2026-12-10', 'missed'),
      makeLog('4', 'sub-1', '2026-12-10', 'missed'),
    ];

    const summaries = buildDaySummaries(logs, subjects);
    const dec10 = summaries['2026-12-10'];

    expect(dec10.attendedCount).toBe(2);
    expect(dec10.missedCount).toBe(2);
    expect(dec10.badges).toEqual([
      {
        subjectId: 'sub-1',
        subjectName: 'Data Structures',
        subjectCode: 'CS201',
        status: 'attended',
        count: 2,
      },
      {
        subjectId: 'sub-1',
        subjectName: 'Data Structures',
        subjectCode: 'CS201',
        status: 'missed',
        count: 1,
      },
      {
        subjectId: 'sub-2',
        subjectName: 'Linear Algebra',
        subjectCode: 'MA102',
        status: 'missed',
        count: 1,
      },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildSubjectStatsFromAggregate,
  calculateOverallStats,
  calculateSubjectStats,
  getCountsBySubjectForDate,
  groupLogsByDate,
} from './attendanceMath';
import type { AttendanceLog, Subject } from '../types/attendance';

function makeSubject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: 'sub-1',
    user_id: 'user-1',
    name: 'Algorithms',
    code: 'CS301',
    target_percentage: 75,
    initial_attended: 0,
    initial_missed: 0,
    is_archived: false,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function makeLog(overrides: Partial<AttendanceLog> = {}): AttendanceLog {
  return {
    id: 'log-1',
    user_id: 'user-1',
    subject_id: 'sub-1',
    session_date: '2026-12-10',
    status: 'attended',
    note: null,
    created_at: '2026-12-10T10:00:00Z',
    ...overrides,
  };
}

describe('calculateSubjectStats', () => {
  it('returns no_classes when zero attended and zero missed', () => {
    const stats = calculateSubjectStats(makeSubject(), [
      makeLog({ status: 'cancelled' }),
    ]);

    expect(stats.conducted).toBe(0);
    expect(stats.cancelled).toBe(1);
    expect(stats.percentage).toBeNull();
    expect(stats.standing).toBe('no_classes');
    expect(stats.canSkip).toBe(0);
    expect(stats.mustAttend).toBe(0);
  });

  it('ignores logs for other subjects and excludes cancelled from conducted', () => {
    const stats = calculateSubjectStats(makeSubject({ id: 'sub-1' }), [
      makeLog({ id: '1', subject_id: 'sub-1', status: 'attended' }),
      makeLog({ id: '2', subject_id: 'sub-1', status: 'attended' }),
      makeLog({ id: '3', subject_id: 'sub-1', status: 'attended' }),
      makeLog({ id: '4', subject_id: 'sub-1', status: 'missed' }),
      makeLog({ id: '5', subject_id: 'sub-1', status: 'cancelled' }),
      makeLog({ id: '6', subject_id: 'sub-2', status: 'missed' }),
    ]);

    expect(stats.attended).toBe(3);
    expect(stats.missed).toBe(1);
    expect(stats.cancelled).toBe(1);
    expect(stats.conducted).toBe(4);
    expect(stats.percentage).toBe(75);
    expect(stats.standing).toBe('borderline');
    expect(stats.canSkip).toBe(0);
    expect(stats.mustAttend).toBe(0);
  });

  it('computes exact canSkip when above target', () => {
    // 8 attended, 0 missed => 8/10 = 80% >= 75%, 8/11 = 72.7% < 75% => canSkip = 2
    const stats = calculateSubjectStats(
      makeSubject({ initial_attended: 8, initial_missed: 0, target_percentage: 75 }),
      [],
    );

    expect(stats.percentage).toBe(100);
    expect(stats.standing).toBe('safe');
    expect(stats.canSkip).toBe(2);
    expect(stats.mustAttend).toBe(0);
  });

  it('marks borderline when >= target but skipping 1 drops below target', () => {
    // 4 attended, 1 missed => 80%, skipping 1 => 4/6 = 66.7% < 75%
    const stats = calculateSubjectStats(
      makeSubject({ initial_attended: 4, initial_missed: 1, target_percentage: 75 }),
      [],
    );

    expect(stats.percentage).toBe(80);
    expect(stats.standing).toBe('borderline');
    expect(stats.canSkip).toBe(0);
  });

  it('computes exact mustAttend when below target', () => {
    // 2 attended, 2 missed => 50%. To hit 75%: (2+4)/(4+4) = 6/8 = 75% => mustAttend = 4
    const stats = calculateSubjectStats(
      makeSubject({ initial_attended: 2, initial_missed: 2, target_percentage: 75 }),
      [],
    );

    expect(stats.percentage).toBe(50);
    expect(stats.standing).toBe('below_target');
    expect(stats.canSkip).toBe(0);
    expect(stats.mustAttend).toBe(4);
    expect(stats.isTargetReachable).toBe(true);
  });

  it('handles unreachable 100% target after missing a class', () => {
    const stats = calculateSubjectStats(
      makeSubject({ initial_attended: 5, initial_missed: 1, target_percentage: 100 }),
      [],
    );

    expect(stats.standing).toBe('below_target');
    expect(stats.mustAttend).toBeNull();
    expect(stats.isTargetReachable).toBe(false);
  });

  it('supports multiple sessions of the same subject on the same day', () => {
    const stats = calculateSubjectStats(makeSubject(), [
      makeLog({ id: '1', session_date: '2026-12-10', status: 'attended' }),
      makeLog({ id: '2', session_date: '2026-12-10', status: 'attended' }),
      makeLog({ id: '3', session_date: '2026-12-10', status: 'missed' }),
    ]);

    expect(stats.attended).toBe(2);
    expect(stats.missed).toBe(1);
    expect(stats.conducted).toBe(3);
    expect(stats.percentage).toBe(66.67);
    expect(stats.mustAttend).toBe(1);
  });
});

describe('buildSubjectStatsFromAggregate', () => {
  it('computes canSkip and mustAttend from server-aggregated counts without raw logs', () => {
    const safe = buildSubjectStatsFromAggregate({
      subject_id: 'sub-safe',
      attended: 18,
      missed: 2,
      cancelled: 4,
      conducted: 20,
      target_percentage: 75,
      percentage: 90,
    });

    expect(safe.standing).toBe('safe');
    expect(safe.canSkip).toBe(4); // 18/24 = 75%, 18/25 = 72%
    expect(safe.mustAttend).toBe(0);
    expect(safe.cancelled).toBe(4);
    expect(safe.percentage).toBe(90);

    const short = buildSubjectStatsFromAggregate({
      subject_id: 'sub-short',
      attended: 5,
      missed: 5,
      cancelled: 1,
      conducted: 10,
      target_percentage: 75,
      percentage: 50,
    });

    expect(short.standing).toBe('below_target');
    expect(short.canSkip).toBe(0);
    expect(short.mustAttend).toBe(10); // (5+10)/(10+10) = 15/20 = 75%
  });
});

describe('calculateOverallStats', () => {
  it('aggregates across all subjects', () => {
    const s1 = calculateSubjectStats(
      makeSubject({ id: 'sub-1', initial_attended: 6, initial_missed: 2 }),
      [],
    );
    const s2 = calculateSubjectStats(
      makeSubject({ id: 'sub-2', initial_attended: 2, initial_missed: 2 }),
      [],
    );

    const overall = calculateOverallStats([s1, s2]);
    expect(overall.totalSubjects).toBe(2);
    expect(overall.subjectsBelowTarget).toBe(1);
    expect(overall.attended).toBe(8);
    expect(overall.missed).toBe(4);
    expect(overall.conducted).toBe(12);
    expect(overall.percentage).toBe(66.67);
  });
});

describe('getCountsBySubjectForDate & groupLogsByDate', () => {
  it('counts multiple logs per subject on a specific date', () => {
    const logs = [
      makeLog({ id: '1', subject_id: 'sub-1', session_date: '2026-12-10', status: 'attended' }),
      makeLog({ id: '2', subject_id: 'sub-1', session_date: '2026-12-10', status: 'attended' }),
      makeLog({ id: '3', subject_id: 'sub-1', session_date: '2026-12-10', status: 'missed' }),
      makeLog({ id: '4', subject_id: 'sub-1', session_date: '2026-12-09', status: 'missed' }),
    ];

    expect(getCountsBySubjectForDate(logs, '2026-12-10')).toEqual({
      'sub-1': { attended: 2, missed: 1, cancelled: 0 },
    });

    const grouped = groupLogsByDate(logs);
    expect(grouped.map((g) => g.date)).toEqual(['2026-12-10', '2026-12-09']);
    expect(grouped[0].logs).toHaveLength(3);
  });
});

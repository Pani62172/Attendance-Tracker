import type {
  AttendanceLog,
  OverallStats,
  Subject,
  SubjectAttendanceAggregate,
  SubjectStats,
} from '../types/attendance';

function clampNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

export function clampTargetPercentage(value: number): number {
  if (!Number.isFinite(value)) return 75;
  return Math.min(100, Math.max(1, Math.round(value)));
}

/**
 * Computes standing, safe-to-skip (`canSkip`), and recovery (`mustAttend`)
 * margins from pre-aggregated subject counts (e.g. returned by Postgres RPC).
 */
export function buildSubjectStatsFromAggregate(
  aggregate: SubjectAttendanceAggregate,
): SubjectStats {
  const target = clampTargetPercentage(aggregate.target_percentage);
  const attended = clampNonNegativeInt(aggregate.attended);
  const missed = clampNonNegativeInt(aggregate.missed);
  const cancelled = clampNonNegativeInt(aggregate.cancelled);
  const conducted = attended + missed;

  if (conducted === 0) {
    return {
      subjectId: aggregate.subject_id,
      attended: 0,
      missed: 0,
      cancelled,
      conducted: 0,
      targetPercentage: target,
      percentage: null,
      standing: 'no_classes',
      canSkip: 0,
      mustAttend: 0,
      isTargetReachable: true,
    };
  }

  const percentage =
    aggregate.percentage !== null && Number.isFinite(aggregate.percentage)
      ? Math.round(aggregate.percentage * 100) / 100
      : Math.round((attended / conducted) * 10000) / 100;

  // Use exact cross-multiplication to avoid floating-point drift at exact boundaries.
  if (attended * 100 >= target * conducted) {
    let canSkip = Math.floor((100 * attended - target * conducted) / target);
    while (canSkip > 0 && attended * 100 < target * (conducted + canSkip)) {
      canSkip -= 1;
    }

    return {
      subjectId: aggregate.subject_id,
      attended,
      missed,
      cancelled,
      conducted,
      targetPercentage: target,
      percentage,
      standing: canSkip > 0 ? 'safe' : 'borderline',
      canSkip,
      mustAttend: 0,
      isTargetReachable: true,
    };
  }

  if (target >= 100) {
    return {
      subjectId: aggregate.subject_id,
      attended,
      missed,
      cancelled,
      conducted,
      targetPercentage: target,
      percentage,
      standing: 'below_target',
      canSkip: 0,
      mustAttend: null,
      isTargetReachable: false,
    };
  }

  let mustAttend = Math.ceil((target * conducted - 100 * attended) / (100 - target));
  while ((attended + mustAttend) * 100 < target * (conducted + mustAttend)) {
    mustAttend += 1;
  }

  return {
    subjectId: aggregate.subject_id,
    attended,
    missed,
    cancelled,
    conducted,
    targetPercentage: target,
    percentage,
    standing: 'below_target',
    canSkip: 0,
    mustAttend,
    isTargetReachable: true,
  };
}

/**
 * Calculates attendance statistics and safe-bunk / recovery counts from raw logs.
 * Kept as a pure helper for unit tests and local benchmarking; production stats
 * are aggregated server-side via `get_subject_attendance_stats`.
 */
export function calculateSubjectStats(
  subject: Pick<
    Subject,
    'id' | 'target_percentage' | 'initial_attended' | 'initial_missed'
  >,
  logs: Array<Pick<AttendanceLog, 'subject_id' | 'status'>>,
): SubjectStats {
  const target = clampTargetPercentage(subject.target_percentage);
  let loggedAttended = 0;
  let loggedMissed = 0;
  let cancelled = 0;

  for (const log of logs) {
    if (log.subject_id !== subject.id) continue;
    if (log.status === 'attended') loggedAttended += 1;
    else if (log.status === 'missed') loggedMissed += 1;
    else if (log.status === 'cancelled') cancelled += 1;
  }

  const attended = clampNonNegativeInt(subject.initial_attended) + loggedAttended;
  const missed = clampNonNegativeInt(subject.initial_missed) + loggedMissed;
  const conducted = attended + missed;
  const percentage =
    conducted === 0 ? null : Math.round((attended / conducted) * 10000) / 100;

  return buildSubjectStatsFromAggregate({
    subject_id: subject.id,
    attended,
    missed,
    cancelled,
    conducted,
    target_percentage: target,
    percentage,
  });
}

export function calculateOverallStats(subjectStats: SubjectStats[]): OverallStats {
  let attended = 0;
  let missed = 0;
  let cancelled = 0;
  let subjectsBelowTarget = 0;

  for (const stat of subjectStats) {
    attended += stat.attended;
    missed += stat.missed;
    cancelled += stat.cancelled;
    if (stat.standing === 'below_target') {
      subjectsBelowTarget += 1;
    }
  }

  const conducted = attended + missed;
  const percentage =
    conducted === 0 ? null : Math.round((attended / conducted) * 10000) / 100;

  return {
    totalSubjects: subjectStats.length,
    subjectsBelowTarget,
    attended,
    missed,
    cancelled,
    conducted,
    percentage,
  };
}

export function getCountsBySubjectForDate(
  logs: AttendanceLog[],
  isoDate: string,
): Record<string, { attended: number; missed: number; cancelled: number }> {
  const counts: Record<
    string,
    { attended: number; missed: number; cancelled: number }
  > = {};

  for (const log of logs) {
    if (log.session_date !== isoDate) continue;
    const entry = (counts[log.subject_id] ??= {
      attended: 0,
      missed: 0,
      cancelled: 0,
    });
    entry[log.status] += 1;
  }

  return counts;
}

export function groupLogsByDate(
  logs: AttendanceLog[],
): Array<{ date: string; logs: AttendanceLog[] }> {
  const byDate = new Map<string, AttendanceLog[]>();

  const sorted = [...logs].sort((a, b) => {
    if (a.session_date !== b.session_date) {
      return b.session_date.localeCompare(a.session_date);
    }
    return b.created_at.localeCompare(a.created_at);
  });

  for (const log of sorted) {
    const existing = byDate.get(log.session_date);
    if (existing) {
      existing.push(log);
    } else {
      byDate.set(log.session_date, [log]);
    }
  }

  return Array.from(byDate.entries()).map(([date, dateLogs]) => ({
    date,
    logs: dateLogs,
  }));
}

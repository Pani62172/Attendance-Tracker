import { Check, Minus, Pencil, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type {
  AttendanceStatus,
  StandingStatus,
  Subject,
  SubjectStats,
  UpdateSubjectInput,
} from '../types/attendance';

interface SubjectCardProps {
  subject: Subject;
  stats: SubjectStats;
  selectedDate: string;
  dateCounts: { attended: number; missed: number; cancelled: number };
  busyKey: string | null;
  onLog: (subjectId: string, status: AttendanceStatus) => Promise<void>;
  onEdit: (subjectId: string, input: UpdateSubjectInput) => Promise<void>;
  onDelete: (subjectId: string) => Promise<void>;
}

const STANDING_LABELS: Record<StandingStatus, string> = {
  no_classes: 'Unmarked',
  safe: 'Safe',
  borderline: 'Borderline',
  below_target: 'Short',
};

function getGuidanceText(stats: SubjectStats): string {
  if (stats.standing === 'no_classes') {
    return `Target ${stats.targetPercentage}% — mark your first class.`;
  }
  if (stats.standing === 'safe') {
    const unit = stats.canSkip === 1 ? 'class' : 'classes';
    return `Margin: may miss ${stats.canSkip} more ${unit} and hold ≥ ${stats.targetPercentage}%.`;
  }
  if (stats.standing === 'borderline') {
    return `On the line — attend the next class to hold ≥ ${stats.targetPercentage}%.`;
  }
  if (!stats.isTargetReachable || stats.mustAttend === null) {
    return `Cannot reach 100% after a missed class.`;
  }
  const unit = stats.mustAttend === 1 ? 'class' : 'classes';
  return `Needs ${stats.mustAttend} consecutive ${unit} to reach ${stats.targetPercentage}%.`;
}

export function SubjectCard({
  subject,
  stats,
  selectedDate,
  dateCounts,
  busyKey,
  onLog,
  onEdit,
  onDelete,
}: SubjectCardProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(subject.name);
  const [code, setCode] = useState(subject.code ?? '');
  const [target, setTarget] = useState(String(subject.target_percentage));
  const [initialAttended, setInitialAttended] = useState(
    String(subject.initial_attended),
  );
  const [initialMissed, setInitialMissed] = useState(
    String(subject.initial_missed),
  );

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await onEdit(subject.id, {
        name,
        code: code || null,
        target_percentage: Number(target) || 75,
        initial_attended: Number(initialAttended) || 0,
        initial_missed: Number(initialMissed) || 0,
      });
      setEditing(false);
    } catch {
      // Error banner is surfaced by useAttendanceData.
    }
  };

  const isBusy = busyKey !== null && busyKey.includes(subject.id);
  const progressPct =
    stats.percentage === null ? 0 : Math.min(100, stats.percentage);
  const hasDateMarks =
    dateCounts.attended > 0 ||
    dateCounts.missed > 0 ||
    dateCounts.cancelled > 0;

  return (
    <article className={`register-row standing-${stats.standing}`}>
      <div className="register-row-grid">
        <div className="register-col-subject">
          <div className="subject-title-row">
            <h3>{subject.name}</h3>
            {subject.code ? <span className="code-tag">{subject.code}</span> : null}
            <span className={`standing-stamp stamp-${stats.standing}`}>
              {STANDING_LABELS[stats.standing]}
            </span>
          </div>

          <div
            className="progress-track"
            aria-label={`Attendance ${stats.percentage ?? 0}% against ${stats.targetPercentage}% target`}
          >
            <div
              className={`progress-fill progress-${stats.standing}`}
              style={{ width: `${progressPct}%` }}
            />
            <span
              className="progress-target-marker"
              style={{ left: `${stats.targetPercentage}%` }}
              title={`Target: ${stats.targetPercentage}%`}
            />
          </div>

          <p className="guidance-text">{getGuidanceText(stats)}</p>
        </div>

        <div className="register-col-tally">
          <div className="tally-pct tabular">
            {stats.percentage === null ? '—' : `${stats.percentage.toFixed(1)}%`}
          </div>
          <div className="tally-ratio tabular">
            {stats.attended} / {stats.conducted} conducted
            <span className="muted"> · req {stats.targetPercentage}%</span>
          </div>
          {hasDateMarks && (
            <div className="date-mark-line tabular">
              On {selectedDate}: {dateCounts.attended}P · {dateCounts.missed}A
              {dateCounts.cancelled > 0 ? ` · ${dateCounts.cancelled}C` : ''}
            </div>
          )}
        </div>

        <div className="register-col-actions">
          <div className="quick-log-bar">
            <button
              type="button"
              className="btn btn-attended"
              disabled={isBusy}
              onClick={() => void onLog(subject.id, 'attended')}
            >
              <Check size={14} strokeWidth={2.25} />
              Attended
            </button>
            <button
              type="button"
              className="btn btn-missed"
              disabled={isBusy}
              onClick={() => void onLog(subject.id, 'missed')}
            >
              <X size={14} strokeWidth={2.25} />
              Missed
            </button>
            <button
              type="button"
              className="btn btn-cancelled"
              disabled={isBusy}
              onClick={() => void onLog(subject.id, 'cancelled')}
              title="Mark cancelled class (excluded from total)"
            >
              <Minus size={14} strokeWidth={2.25} />
              Cancelled
            </button>
          </div>

          <div className="row-utility-actions">
            <button
              type="button"
              className="btn-inline"
              onClick={() => setEditing((prev) => !prev)}
              aria-label={`Edit ${subject.name}`}
            >
              <Pencil size={13} strokeWidth={1.9} />
              {editing ? 'Close' : 'Edit'}
            </button>
            <button
              type="button"
              className="btn-inline danger"
              disabled={isBusy}
              onClick={() => {
                if (
                  window.confirm(
                    `Delete "${subject.name}" and all its attendance logs?`,
                  )
                ) {
                  void onDelete(subject.id);
                }
              }}
              aria-label={`Delete ${subject.name}`}
            >
              <Trash2 size={13} strokeWidth={1.9} />
              Delete
            </button>
          </div>
        </div>
      </div>

      {editing && (
        <form className="edit-subject-form" onSubmit={(e) => void handleSave(e)}>
          <div className="form-row">
            <label>
              Subject Name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <label>
              Course Code
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <label>
              Target %
              <input
                type="number"
                min={1}
                max={100}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                required
              />
            </label>
            <label>
              Initial Attended
              <input
                type="number"
                min={0}
                value={initialAttended}
                onChange={(e) => setInitialAttended(e.target.value)}
              />
            </label>
            <label>
              Initial Missed
              <input
                type="number"
                min={0}
                value={initialMissed}
                onChange={(e) => setInitialMissed(e.target.value)}
              />
            </label>
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={isBusy}>
            Save Changes
          </button>
        </form>
      )}
    </article>
  );
}

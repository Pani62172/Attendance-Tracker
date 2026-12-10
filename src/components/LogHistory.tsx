import { RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { groupLogsByDate } from '../lib/attendanceMath';
import { formatDisplayDate } from '../lib/date';
import type { AttendanceLog, Subject } from '../types/attendance';

interface LogHistoryProps {
  logs: AttendanceLog[];
  subjects: Subject[];
  busyKey: string | null;
  onDeleteLog: (logId: string) => Promise<void>;
}

export function LogHistory({
  logs,
  subjects,
  busyKey,
  onDeleteLog,
}: LogHistoryProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');

  const subjectById = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject])),
    [subjects],
  );

  const filteredLogs = useMemo(() => {
    if (subjectFilter === 'all') return logs;
    return logs.filter((log) => log.subject_id === subjectFilter);
  }, [logs, subjectFilter]);

  const grouped = useMemo(() => groupLogsByDate(filteredLogs), [filteredLogs]);

  return (
    <section id="history-section" className="register-section">
      <div className="section-rule-header">
        <div>
          <h2>Session Log</h2>
          <p className="muted small">
            {filteredLogs.length}{' '}
            {filteredLogs.length === 1 ? 'entry' : 'entries'} recorded
          </p>
        </div>
        <select
          aria-label="Filter logs by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
        >
          <option value="all">All subjects</option>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </select>
      </div>

      {grouped.length === 0 ? (
        <p className="muted empty-note">
          No classes recorded yet. Use Attended or Missed in the register above.
        </p>
      ) : (
        <div className="history-days">
          {grouped.map((group) => (
            <div key={group.date} className="history-day">
              <h3 className="history-date-heading">
                {formatDisplayDate(group.date)}
              </h3>
              <ul className="log-list">
                {group.logs.map((log) => {
                  const subject = subjectById.get(log.subject_id);
                  const isDeleting = busyKey === `delete-log-${log.id}`;
                  return (
                    <li key={log.id} className="log-item">
                      <div className="log-item-main">
                        <span className={`status-pill status-${log.status}`}>
                          {log.status}
                        </span>
                        <span className="log-subject-name">
                          {subject?.name ?? 'Deleted subject'}
                        </span>
                        {log.note ? (
                          <span className="muted">— {log.note}</span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="btn-inline danger"
                        disabled={isDeleting}
                        onClick={() => void onDeleteLog(log.id)}
                      >
                        <RotateCcw size={13} strokeWidth={1.9} />
                        Undo
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

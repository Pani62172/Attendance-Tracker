import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildDaySummaries,
  buildMonthGrid,
  formatYearMonth,
} from '../lib/calendar';
import { formatDisplayDate, getLocalTodayISO } from '../lib/date';
import type { AttendanceLog, Subject } from '../types/attendance';

interface AttendanceCalendarProps {
  logs: AttendanceLog[];
  subjects: Subject[];
  selectedLoggerDate: string;
  busyKey: string | null;
  onSelectLoggerDate: (isoDate: string) => void;
  onDeleteLog: (logId: string) => Promise<void>;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_VISIBLE_BADGES = 3;

export function AttendanceCalendar({
  logs,
  subjects,
  selectedLoggerDate,
  busyKey,
  onSelectLoggerDate,
  onDeleteLog,
}: AttendanceCalendarProps) {
  const todayISO = getLocalTodayISO();
  const initialDate = new Date();

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [inspectedDate, setInspectedDate] = useState<string>(todayISO);

  const subjectById = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject])),
    [subjects],
  );

  const filteredLogs = useMemo(() => {
    if (subjectFilter === 'all') return logs;
    return logs.filter((log) => log.subject_id === subjectFilter);
  }, [logs, subjectFilter]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const daySummaries = useMemo(
    () => buildDaySummaries(filteredLogs, subjects),
    [filteredLogs, subjects],
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setInspectedDate(getLocalTodayISO(now));
  };

  const inspectedSummary = daySummaries[inspectedDate];

  return (
    <section id="calendar-section" className="register-section">
      <div className="section-rule-header">
        <div>
          <h2>Monthly Register Sheet</h2>
          <div className="calendar-legend">
            <span className="legend-item">
              <span className="legend-swatch swatch-attended" /> Attended
            </span>
            <span className="legend-item">
              <span className="legend-swatch swatch-missed" /> Missed
            </span>
            <span className="legend-item">
              <span className="legend-swatch swatch-cancelled" /> Cancelled
            </span>
          </div>
        </div>

        <div className="calendar-controls">
          <select
            aria-label="Filter calendar by subject"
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

          <div className="month-nav">
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={goPrevMonth}
              aria-label="Previous month"
            >
              <ChevronLeft size={15} strokeWidth={2} />
            </button>
            <strong className="month-label">
              {formatYearMonth(viewYear, viewMonth)}
            </strong>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={goNextMonth}
              aria-label="Next month"
            >
              <ChevronRight size={15} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={goToday}
            >
              Today
            </button>
          </div>
        </div>
      </div>

      <div className="calendar-layout">
        <div className="calendar-grid-wrapper">
          <div className="calendar-sheet">
            <div className="calendar-weekdays">
              {WEEKDAYS.map((day) => (
                <div key={day} className="calendar-weekday">
                  {day}
                </div>
              ))}
            </div>

            <div className="calendar-grid">
              {cells.map((cell) => {
                const summary = daySummaries[cell.isoDate];
                const badges = summary?.badges ?? [];
                const visibleBadges = badges.slice(0, MAX_VISIBLE_BADGES);
                const overflowCount = Math.max(
                  0,
                  badges.length - MAX_VISIBLE_BADGES,
                );
                const isToday = cell.isoDate === todayISO;
                const isSelected = cell.isoDate === inspectedDate;

                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    onClick={() => setInspectedDate(cell.isoDate)}
                    className={[
                      'calendar-cell',
                      cell.inCurrentMonth ? '' : 'is-outside',
                      isToday ? 'is-today' : '',
                      isSelected ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <div className="calendar-cell-header">
                      <span className="calendar-day-num">{cell.dayOfMonth}</span>
                      {summary && (
                        <span className="calendar-day-dots tabular">
                          {summary.attendedCount > 0 && (
                            <span className="mini-attended">
                              +{summary.attendedCount}
                            </span>
                          )}
                          {summary.missedCount > 0 && (
                            <span className="mini-missed">
                              -{summary.missedCount}
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="calendar-badges">
                      {visibleBadges.map((badge) => (
                        <span
                          key={`${badge.subjectId}-${badge.status}`}
                          title={`${badge.subjectName} — ${badge.status}${badge.count > 1 ? ` (×${badge.count})` : ''}`}
                          className={`cal-badge cal-badge-${badge.status}`}
                        >
                          <span className="cal-badge-name">
                            {badge.subjectName}
                          </span>
                          {badge.count > 1 && (
                            <span className="cal-badge-mult">
                              ×{badge.count}
                            </span>
                          )}
                        </span>
                      ))}
                      {overflowCount > 0 && (
                        <span className="cal-badge-more">
                          +{overflowCount} more
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="calendar-day-detail">
          <div className="calendar-detail-header">
            <div className="detail-kicker">
              <Calendar size={14} strokeWidth={1.9} />
              <span>Selected Date</span>
            </div>
            <h3>{formatDisplayDate(inspectedDate)}</h3>
            <p className="muted small">
              {inspectedSummary
                ? `${inspectedSummary.attendedCount} attended, ${inspectedSummary.missedCount} missed${
                    inspectedSummary.cancelledCount > 0
                      ? `, ${inspectedSummary.cancelledCount} cancelled`
                      : ''
                  }`
                : 'No entries recorded on this date.'}
            </p>
          </div>

          {selectedLoggerDate !== inspectedDate && (
            <button
              type="button"
              className="btn btn-secondary btn-sm detail-jump-btn"
              onClick={() => onSelectLoggerDate(inspectedDate)}
            >
              Mark classes for this date
            </button>
          )}

          {inspectedSummary && inspectedSummary.logs.length > 0 && (
            <ul className="log-list">
              {inspectedSummary.logs.map((log) => {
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
                      {log.note && <span className="muted">— {log.note}</span>}
                    </div>
                    <button
                      type="button"
                      className="btn-inline danger"
                      disabled={isDeleting}
                      onClick={() => void onDeleteLog(log.id)}
                      aria-label="Undo log entry"
                    >
                      <RotateCcw size={13} strokeWidth={1.9} />
                      Undo
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}

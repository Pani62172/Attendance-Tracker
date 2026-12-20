import { AlertCircle, BookOpen, Calendar, LogOut, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AttendanceCalendar } from './components/AttendanceCalendar';
import { AuthView } from './components/AuthView';
import { LogHistory } from './components/LogHistory';
import { SubjectCard } from './components/SubjectCard';
import { SubjectForm } from './components/SubjectForm';
import { useAttendanceData } from './hooks/useAttendanceData';
import { useAuth } from './hooks/useAuth';
import {
  buildSubjectStatsFromAggregate,
  calculateOverallStats,
  getCountsBySubjectForDate,
} from './lib/attendanceMath';
import { getLocalTodayISO } from './lib/date';
import { isSupabaseConfigured } from './lib/supabase';

const NAV_SECTIONS = [
  { id: 'subjects-section', label: 'Subjects' },
  { id: 'calendar-section', label: 'Calendar' },
  { id: 'history-section', label: 'Session Log' },
] as const;

function SetupNotice() {
  return (
    <main className="auth-page">
      <section className="auth-sheet">
        <h1>Supabase Setup Required</h1>
        <p className="auth-copy">
          Create a <code>.env.local</code> file in the project root (copy{' '}
          <code>.env.example</code>) and set:
        </p>
        <pre className="code-block">
          {`VITE_SUPABASE_URL=https://your-project-id.supabase.co\nVITE_SUPABASE_ANON_KEY=your-supabase-anon-key`}
        </pre>
        <p className="muted small">
          Also run <code>supabase/migrations/001_initial_schema.sql</code> and{' '}
          <code>supabase/migrations/002_server_stats_indexes_security.sql</code>{' '}
          in your Supabase SQL Editor and enable Google OAuth under Authentication
          → Providers → Google.
        </p>
      </section>
    </main>
  );
}

export function App() {
  const { user, loading: authLoading, authError, loginWithGoogle, logout } =
    useAuth();
  const {
    subjects,
    subjectStats,
    logs,
    loading: dataLoading,
    busyKey,
    error: dataError,
    addSubject,
    editSubject,
    removeSubject,
    addLog,
    removeLog,
  } = useAttendanceData(user?.id);

  const todayISO = getLocalTodayISO();
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [sessionNote, setSessionNote] = useState<string>('');
  const [showAddSubject, setShowAddSubject] = useState<boolean>(false);
  const [activeSection, setActiveSection] = useState<string>(
    NAV_SECTIONS[0].id,
  );

  useEffect(() => {
    if (!user || typeof IntersectionObserver === 'undefined') return;

    const sectionElements = NAV_SECTIONS.map(({ id }) =>
      document.getElementById(id),
    ).filter((el): el is HTMLElement => el !== null);

    if (sectionElements.length === 0) return;

    const visibleRatios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRatios.set(
            entry.target.id,
            entry.isIntersecting ? entry.intersectionRatio : 0,
          );
        }

        let bestId: string | null = null;
        let bestRatio = 0;
        for (const { id } of NAV_SECTIONS) {
          const ratio = visibleRatios.get(id) ?? 0;
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }
        if (bestId) setActiveSection(bestId);
      },
      {
        rootMargin: '-96px 0px -45% 0px',
        threshold: [0, 0.15, 0.4, 0.7],
      },
    );

    for (const el of sectionElements) observer.observe(el);
    return () => observer.disconnect();
  }, [user]);

  const subjectStatsList = useMemo(() => {
    const serverBySubjectId = new Map(
      subjectStats.map((row) => [row.subject_id, row]),
    );
    return subjects.map((subject) => {
      const aggregate = serverBySubjectId.get(subject.id) ?? {
        subject_id: subject.id,
        attended: subject.initial_attended,
        missed: subject.initial_missed,
        cancelled: 0,
        conducted: subject.initial_attended + subject.initial_missed,
        target_percentage: subject.target_percentage,
        percentage: null,
      };
      return buildSubjectStatsFromAggregate(aggregate);
    });
  }, [subjects, subjectStats]);

  const statsBySubjectId = useMemo(
    () => new Map(subjectStatsList.map((stat) => [stat.subjectId, stat])),
    [subjectStatsList],
  );

  const overall = useMemo(
    () => calculateOverallStats(subjectStatsList),
    [subjectStatsList],
  );

  const dateCounts = useMemo(
    () => getCountsBySubjectForDate(logs, selectedDate),
    [logs, selectedDate],
  );

  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  if (authLoading) {
    return (
      <main className="auth-page">
        <p className="muted">Opening attendance register...</p>
      </main>
    );
  }

  if (!user) {
    return <AuthView onGoogleLogin={loginWithGoogle} error={authError} />;
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined) ??
    user.email ??
    'Student';
  const avatarUrl = user.user_metadata?.avatar_url as string | undefined;
  const initials = displayName.trim().slice(0, 1).toUpperCase();
  const isLoggingPastDate = selectedDate !== todayISO;

  return (
    <div className="app-shell">
      <a href="#subjects-section" className="skip-link">
        Skip to register
      </a>
      <header className="masthead">
        <div className="container masthead-inner">
          <div className="brand-group">
            <div className="masthead-mark" aria-hidden="true">
              <BookOpen size={18} strokeWidth={1.85} />
            </div>
            <h1>Attendance Register</h1>
          </div>

          <nav className="section-nav" aria-label="Register sections">
            {NAV_SECTIONS.map(({ id, label }) => {
              const isActive = activeSection === id;
              return (
                <a
                  key={id}
                  href={`#${id}`}
                  className={isActive ? 'is-active' : undefined}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={() => setActiveSection(id)}
                >
                  {label}
                </a>
              );
            })}
          </nav>

          <div className="user-controls">
            <div className="user-chip" title={displayName}>
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt=""
                  className="user-avatar"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="user-avatar-fallback" aria-hidden="true">
                  {initials}
                </span>
              )}
              <span className="user-name">{displayName}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void logout()}
            >
              <LogOut size={14} strokeWidth={1.9} />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="container main-content">
        {(authError || dataError) && (
          <p className="error-banner">
            <AlertCircle size={16} strokeWidth={1.85} />
            <span>{authError ?? dataError}</span>
          </p>
        )}

        <section className="ledger-summary" aria-label="Overall register totals">
          <div className="ledger-stat ledger-stat-primary">
            <span className="stat-label">Overall Attendance</span>
            <div className="stat-primary-row">
              <strong className="stat-figure-lg tabular">
                {overall.percentage === null
                  ? '—'
                  : `${overall.percentage.toFixed(1)}%`}
              </strong>
              <div className="progress-track compact">
                <div
                  className={`progress-fill ${
                    overall.percentage !== null && overall.percentage >= 75
                      ? 'progress-safe'
                      : 'progress-below_target'
                  }`}
                  style={{ width: `${overall.percentage ?? 0}%` }}
                />
              </div>
            </div>
          </div>

          <div className="ledger-stat">
            <span className="stat-label">Classes Recorded</span>
            <strong className="stat-figure tabular">
              {overall.attended} / {overall.conducted}
            </strong>
            <span className="muted small">
              {overall.missed} missed
              {overall.cancelled > 0 ? ` · ${overall.cancelled} cancelled` : ''}
            </span>
          </div>

          <div className="ledger-stat">
            <span className="stat-label">Subjects On Target</span>
            <strong className="stat-figure tabular">
              {overall.totalSubjects - overall.subjectsBelowTarget} /{' '}
              {overall.totalSubjects}
            </strong>
            <span className="muted small">
              {overall.subjectsBelowTarget === 0
                ? 'All subjects meeting target'
                : `${overall.subjectsBelowTarget} below target`}
            </span>
          </div>
        </section>

        <section
          className={`date-strip ${isLoggingPastDate ? 'is-backdating' : ''}`}
          aria-label="Date and note controls"
        >
          <label className="date-field">
            <span className="field-label-row">
              <Calendar size={13} strokeWidth={1.9} />
              Marking date
            </span>
            <div className="inline-group">
              <input
                type="date"
                value={selectedDate}
                max={todayISO}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
              {isLoggingPastDate && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedDate(todayISO)}
                >
                  Today
                </button>
              )}
            </div>
          </label>

          <label className="note-input">
            Session note (optional, applies to next mark)
            <input
              type="text"
              placeholder="e.g. Extra afternoon lecture"
              value={sessionNote}
              maxLength={280}
              onChange={(e) => setSessionNote(e.target.value)}
            />
          </label>
        </section>

        <section id="subjects-section" className="register-section">
          <div className="section-rule-header">
            <div>
              <h2>Subject Register</h2>
              <p className="muted small">
                Mark each lecture as Attended, Missed, or Cancelled on{' '}
                <span className="tabular">{selectedDate}</span>.
              </p>
            </div>
            {subjects.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowAddSubject((prev) => !prev)}
              >
                <Plus size={14} strokeWidth={2.2} />
                {showAddSubject ? 'Cancel' : 'Add Subject'}
              </button>
            )}
          </div>

          {(showAddSubject || subjects.length === 0) && (
            <SubjectForm
              onCreate={addSubject}
              onCancel={
                subjects.length > 0 ? () => setShowAddSubject(false) : undefined
              }
              busy={busyKey === 'add-subject'}
            />
          )}

          {dataLoading ? (
            <p className="muted empty-note">Loading register entries...</p>
          ) : subjects.length === 0 ? (
            <p className="muted empty-note">
              Add your first subject above to begin marking attendance.
            </p>
          ) : (
            <div className="register-ledger">
              <div className="register-table-head" aria-hidden="true">
                <span>Subject & Margin</span>
                <span>Tally</span>
                <span>Mark Class</span>
              </div>
              {subjects.map((subject) => {
                const stats = statsBySubjectId.get(subject.id)!;
                const counts = dateCounts[subject.id] ?? {
                  attended: 0,
                  missed: 0,
                  cancelled: 0,
                };

                return (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    stats={stats}
                    selectedDate={selectedDate}
                    dateCounts={counts}
                    busyKey={busyKey}
                    onLog={async (subjectId, status) => {
                      await addLog(
                        subjectId,
                        selectedDate,
                        status,
                        sessionNote || undefined,
                      );
                      if (sessionNote) setSessionNote('');
                    }}
                    onEdit={editSubject}
                    onDelete={removeSubject}
                  />
                );
              })}
            </div>
          )}
        </section>

        <AttendanceCalendar
          logs={logs}
          subjects={subjects}
          selectedLoggerDate={selectedDate}
          busyKey={busyKey}
          onSelectLoggerDate={(isoDate) => {
            setSelectedDate(isoDate);
            document
              .getElementById('subjects-section')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onDeleteLog={removeLog}
        />

        <LogHistory
          logs={logs}
          subjects={subjects}
          busyKey={busyKey}
          onDeleteLog={removeLog}
        />
      </main>

      <footer className="container app-footer">
        <a href="/privacy.html">Privacy Policy</a>
        <span aria-hidden="true">·</span>
        <a href="/terms.html">Terms of Service</a>
      </footer>
    </div>
  );
}

export default App;

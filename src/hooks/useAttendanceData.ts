import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import {
  createSubject,
  deleteAttendanceLog,
  deleteSubject,
  fetchAttendanceLogs,
  fetchSubjectStats,
  fetchSubjects,
  logAttendance,
  updateSubject,
} from '../services/attendanceService';
import type {
  AttendanceLog,
  AttendanceStatus,
  CreateSubjectInput,
  Subject,
  SubjectAttendanceAggregate,
  UpdateSubjectInput,
} from '../types/attendance';

export function useAttendanceData(userId: string | undefined) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectStats, setSubjectStats] = useState<SubjectAttendanceAggregate[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshStats = useCallback(async () => {
    if (!userId) {
      setSubjectStats([]);
      return;
    }
    const fetchedStats = await fetchSubjectStats(getSupabaseClient(), false);
    setSubjectStats(fetchedStats);
  }, [userId]);

  const reload = useCallback(async () => {
    if (!userId) {
      setSubjects([]);
      setSubjectStats([]);
      setLogs([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const client = getSupabaseClient();
      const [fetchedSubjects, fetchedStats, fetchedLogs] = await Promise.all([
        fetchSubjects(client, false),
        fetchSubjectStats(client, false),
        fetchAttendanceLogs(client),
      ]);
      setSubjects(fetchedSubjects);
      setSubjectStats(fetchedStats);
      setLogs(fetchedLogs);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load attendance data.'));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addSubject = async (input: CreateSubjectInput) => {
    if (!userId) return;
    setBusyKey('add-subject');
    setError(null);
    try {
      const created = await createSubject(getSupabaseClient(), userId, input);
      setSubjects((prev) => [...prev, created]);
      await refreshStats();
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to create subject.');
      setError(message);
      throw err;
    } finally {
      setBusyKey(null);
    }
  };

  const editSubject = async (subjectId: string, input: UpdateSubjectInput) => {
    setBusyKey(`edit-subject-${subjectId}`);
    setError(null);
    try {
      const updated = await updateSubject(getSupabaseClient(), subjectId, input);
      setSubjects((prev) =>
        prev.map((item) => (item.id === subjectId ? updated : item)),
      );
      await refreshStats();
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to update subject.');
      setError(message);
      throw err;
    } finally {
      setBusyKey(null);
    }
  };

  const removeSubject = async (subjectId: string) => {
    setBusyKey(`delete-subject-${subjectId}`);
    setError(null);
    try {
      await deleteSubject(getSupabaseClient(), subjectId);
      setSubjects((prev) => prev.filter((item) => item.id !== subjectId));
      setSubjectStats((prev) =>
        prev.filter((item) => item.subject_id !== subjectId),
      );
      setLogs((prev) => prev.filter((log) => log.subject_id !== subjectId));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete subject.'));
    } finally {
      setBusyKey(null);
    }
  };

  const addLog = async (
    subjectId: string,
    sessionDate: string,
    status: AttendanceStatus,
    note?: string,
  ) => {
    if (!userId) return;
    setBusyKey(`log-${subjectId}-${status}`);
    setError(null);
    try {
      const created = await logAttendance(getSupabaseClient(), userId, {
        subject_id: subjectId,
        session_date: sessionDate,
        status,
        note,
      });
      setLogs((prev) => [created, ...prev]);
      await refreshStats();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to log attendance.'));
    } finally {
      setBusyKey(null);
    }
  };

  const removeLog = async (logId: string) => {
    setBusyKey(`delete-log-${logId}`);
    setError(null);
    try {
      await deleteAttendanceLog(getSupabaseClient(), logId);
      setLogs((prev) => prev.filter((log) => log.id !== logId));
      await refreshStats();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete log.'));
    } finally {
      setBusyKey(null);
    }
  };

  return {
    subjects,
    subjectStats,
    logs,
    loading,
    busyKey,
    error,
    reload,
    addSubject,
    editSubject,
    removeSubject,
    addLog,
    removeLog,
  };
}

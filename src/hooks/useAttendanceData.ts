import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import {
  createSubject,
  deleteAttendanceLog,
  deleteSubject,
  fetchAttendanceLogs,
  fetchSubjects,
  logAttendance,
  updateSubject,
} from '../services/attendanceService';
import type {
  AttendanceLog,
  AttendanceStatus,
  CreateSubjectInput,
  Subject,
  UpdateSubjectInput,
} from '../types/attendance';

export function useAttendanceData(userId: string | undefined) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) {
      setSubjects([]);
      setLogs([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const client = getSupabaseClient();
      const [fetchedSubjects, fetchedLogs] = await Promise.all([
        fetchSubjects(client, false),
        fetchAttendanceLogs(client),
      ]);
      setSubjects(fetchedSubjects);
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
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete log.'));
    } finally {
      setBusyKey(null);
    }
  };

  return {
    subjects,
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

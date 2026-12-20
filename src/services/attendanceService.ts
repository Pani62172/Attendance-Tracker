import type { SupabaseClient, User } from '@supabase/supabase-js';
import { clampTargetPercentage } from '../lib/attendanceMath';
import { getLocalTodayISO, isValidISODate } from '../lib/date';
import { toError } from '../lib/errors';
import type {
  AttendanceLog,
  CreateLogInput,
  CreateSubjectInput,
  Profile,
  Subject,
  SubjectAttendanceAggregate,
  UpdateSubjectInput,
} from '../types/attendance';

export const MAX_NOTE_LENGTH = 280;

export async function signInWithGoogle(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) throw error;
}

export async function signOut(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function ensureProfile(
  client: SupabaseClient,
  user: User,
): Promise<Profile> {
  const metadata = user.user_metadata ?? {};
  const fullName =
    typeof metadata.full_name === 'string'
      ? metadata.full_name
      : typeof metadata.name === 'string'
        ? metadata.name
        : null;
  const avatarUrl =
    typeof metadata.avatar_url === 'string' ? metadata.avatar_url : null;

  const { data: existing, error: selectError } = await client
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (selectError) throw toError(selectError, 'Failed to load profile.');
  if (existing) return existing as Profile;

  const { data: inserted, error: insertError } = await client
    .from('profiles')
    .insert({
      id: user.id,
      email: user.email ?? null,
      full_name: fullName,
      avatar_url: avatarUrl,
    })
    .select('*')
    .single();

  if (insertError) throw toError(insertError, 'Failed to create profile.');
  return inserted as Profile;
}

export async function fetchSubjects(
  client: SupabaseClient,
  includeArchived = false,
): Promise<Subject[]> {
  let query = client
    .from('subjects')
    .select('*')
    .order('created_at', { ascending: true });

  if (!includeArchived) {
    query = query.eq('is_archived', false);
  }

  const { data, error } = await query;
  if (error) throw toError(error, 'Failed to load subjects.');
  return (data ?? []) as Subject[];
}

export async function createSubject(
  client: SupabaseClient,
  userId: string,
  input: CreateSubjectInput,
): Promise<Subject> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Subject name is required.');
  }

  const trimmedCode = input.code?.trim() || null;
  const targetPercentage = clampTargetPercentage(input.target_percentage ?? 75);
  const initialAttended = Math.max(0, Math.floor(input.initial_attended ?? 0));
  const initialMissed = Math.max(0, Math.floor(input.initial_missed ?? 0));

  const { data, error } = await client
    .from('subjects')
    .insert({
      user_id: userId,
      name: trimmedName,
      code: trimmedCode,
      target_percentage: targetPercentage,
      initial_attended: initialAttended,
      initial_missed: initialMissed,
    })
    .select('*')
    .single();

  if (error) throw toError(error, 'Failed to create subject.');
  return data as Subject;
}

export async function updateSubject(
  client: SupabaseClient,
  subjectId: string,
  input: UpdateSubjectInput,
): Promise<Subject> {
  const payload: Record<string, unknown> = {};

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) throw new Error('Subject name cannot be empty.');
    payload.name = trimmed;
  }
  if (input.code !== undefined) {
    payload.code = input.code?.trim() || null;
  }
  if (input.target_percentage !== undefined) {
    payload.target_percentage = clampTargetPercentage(input.target_percentage);
  }
  if (input.initial_attended !== undefined) {
    payload.initial_attended = Math.max(0, Math.floor(input.initial_attended));
  }
  if (input.initial_missed !== undefined) {
    payload.initial_missed = Math.max(0, Math.floor(input.initial_missed));
  }
  if (input.is_archived !== undefined) {
    payload.is_archived = input.is_archived;
  }

  const { data, error } = await client
    .from('subjects')
    .update(payload)
    .eq('id', subjectId)
    .select('*')
    .single();

  if (error) throw toError(error, 'Failed to update subject.');
  return data as Subject;
}

export async function deleteSubject(
  client: SupabaseClient,
  subjectId: string,
): Promise<void> {
  const { error } = await client.from('subjects').delete().eq('id', subjectId);
  if (error) throw toError(error, 'Failed to delete subject.');
}

export async function fetchSubjectStats(
  client: SupabaseClient,
  includeArchived = false,
): Promise<SubjectAttendanceAggregate[]> {
  const { data, error } = await client.rpc('get_subject_attendance_stats', {
    p_include_archived: includeArchived,
  });

  if (error) {
    throw toError(error, 'Failed to load attendance statistics.');
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    subject_id: String(row.subject_id),
    attended: Number(row.attended ?? 0),
    missed: Number(row.missed ?? 0),
    cancelled: Number(row.cancelled ?? 0),
    conducted: Number(row.conducted ?? 0),
    target_percentage: Number(row.target_percentage ?? 75),
    percentage:
      row.percentage === null || row.percentage === undefined
        ? null
        : Number(row.percentage),
  }));
}

export async function fetchAttendanceLogs(
  client: SupabaseClient,
): Promise<AttendanceLog[]> {
  const { data, error } = await client
    .from('attendance_logs')
    .select('*')
    .order('session_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw toError(error, 'Failed to load attendance logs.');
  return (data ?? []) as AttendanceLog[];
}

export async function logAttendance(
  client: SupabaseClient,
  userId: string,
  input: CreateLogInput,
): Promise<AttendanceLog> {
  if (!isValidISODate(input.session_date)) {
    throw new Error('Please choose a valid date (YYYY-MM-DD).');
  }
  if (input.session_date > getLocalTodayISO()) {
    throw new Error('Cannot log attendance for a future date.');
  }

  const note = input.note?.trim() || null;
  if (note && note.length > MAX_NOTE_LENGTH) {
    throw new Error(`Note must be ${MAX_NOTE_LENGTH} characters or fewer.`);
  }

  const { data, error } = await client
    .from('attendance_logs')
    .insert({
      user_id: userId,
      subject_id: input.subject_id,
      session_date: input.session_date,
      status: input.status,
      note,
    })
    .select('*')
    .single();

  if (error) throw toError(error, 'Failed to log attendance.');
  return data as AttendanceLog;
}

export async function deleteAttendanceLog(
  client: SupabaseClient,
  logId: string,
): Promise<void> {
  const { error } = await client
    .from('attendance_logs')
    .delete()
    .eq('id', logId);
  if (error) throw toError(error, 'Failed to delete attendance log.');
}

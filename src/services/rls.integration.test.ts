import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {};

const url = env.TEST_SUPABASE_URL;
const anonKey = env.TEST_SUPABASE_ANON_KEY;
const userAEmail = env.TEST_USER_A_EMAIL;
const userAPassword = env.TEST_USER_A_PASSWORD;
const userBEmail = env.TEST_USER_B_EMAIL;
const userBPassword = env.TEST_USER_B_PASSWORD;

const hasLiveTestEnv = Boolean(
  url &&
    anonKey &&
    userAEmail &&
    userAPassword &&
    userBEmail &&
    userBPassword,
);

describe.skipIf(!hasLiveTestEnv)('RLS isolation (live Supabase)', () => {
  let clientA: SupabaseClient;
  let clientB: SupabaseClient;
  let userAId = '';
  let userBId = '';
  let subjectAId = '';
  let subjectBId = '';
  let logBId = '';

  const todayUTC = new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    clientA = createClient(url!, anonKey!, { auth: { persistSession: false } });
    clientB = createClient(url!, anonKey!, { auth: { persistSession: false } });

    const [signInA, signInB] = await Promise.all([
      clientA.auth.signInWithPassword({
        email: userAEmail!,
        password: userAPassword!,
      }),
      clientB.auth.signInWithPassword({
        email: userBEmail!,
        password: userBPassword!,
      }),
    ]);

    if (signInA.error || !signInA.data.user) {
      throw signInA.error ?? new Error('Failed to sign in User A');
    }
    if (signInB.error || !signInB.data.user) {
      throw signInB.error ?? new Error('Failed to sign in User B');
    }

    userAId = signInA.data.user.id;
    userBId = signInB.data.user.id;

    const { data: subjA, error: subjAErr } = await clientA
      .from('subjects')
      .insert({ user_id: userAId, name: 'RLS Test Subject A' })
      .select('id')
      .single();
    if (subjAErr) throw subjAErr;
    subjectAId = subjA.id;

    const { data: subjB, error: subjBErr } = await clientB
      .from('subjects')
      .insert({ user_id: userBId, name: 'RLS Test Subject B' })
      .select('id')
      .single();
    if (subjBErr) throw subjBErr;
    subjectBId = subjB.id;

    const { data: logB, error: logBErr } = await clientB
      .from('attendance_logs')
      .insert({
        user_id: userBId,
        subject_id: subjectBId,
        session_date: todayUTC,
        status: 'missed',
        note: 'Private B note',
      })
      .select('id')
      .single();
    if (logBErr) throw logBErr;
    logBId = logB.id;
  });

  afterAll(async () => {
    if (subjectAId) await clientA.from('subjects').delete().eq('id', subjectAId);
    if (subjectBId) await clientB.from('subjects').delete().eq('id', subjectBId);
    await Promise.all([clientA.auth.signOut(), clientB.auth.signOut()]);
  });

  it('prevents User A from reading User B subjects, logs, or stats', async () => {
    const [subjectsRes, logsRes, rpcRes] = await Promise.all([
      clientA.from('subjects').select('id').eq('id', subjectBId),
      clientA.from('attendance_logs').select('id').eq('id', logBId),
      clientA.rpc('get_subject_attendance_stats', { p_include_archived: true }),
    ]);

    expect(subjectsRes.error).toBeNull();
    expect(subjectsRes.data).toEqual([]);
    expect(logsRes.error).toBeNull();
    expect(logsRes.data).toEqual([]);
    expect(rpcRes.error).toBeNull();
    const leaked = (rpcRes.data ?? []).some(
      (row: { subject_id: string }) => row.subject_id === subjectBId,
    );
    expect(leaked).toBe(false);
  });

  it('blocks User A from inserting rows with User B user_id or subject_id', async () => {
    const forgedSubject = await clientA
      .from('subjects')
      .insert({ user_id: userBId, name: 'Forged' });
    expect(forgedSubject.error).not.toBeNull();

    const forgedLogUser = await clientA.from('attendance_logs').insert({
      user_id: userBId,
      subject_id: subjectBId,
      session_date: todayUTC,
      status: 'attended',
    });
    expect(forgedLogUser.error).not.toBeNull();

    const forgedLogSubject = await clientA.from('attendance_logs').insert({
      user_id: userAId,
      subject_id: subjectBId,
      session_date: todayUTC,
      status: 'attended',
    });
    expect(forgedLogSubject.error).not.toBeNull();
  });

  it('prevents User A from updating or deleting User B rows', async () => {
    const updateRes = await clientA
      .from('attendance_logs')
      .update({ note: 'Tampered' })
      .eq('id', logBId)
      .select('id');
    expect(updateRes.data ?? []).toEqual([]);

    const reassignRes = await clientA
      .from('subjects')
      .update({ user_id: userBId })
      .eq('id', subjectAId);
    expect(reassignRes.error).not.toBeNull();

    const deleteRes = await clientA
      .from('subjects')
      .delete()
      .eq('id', subjectBId)
      .select('id');
    expect(deleteRes.data ?? []).toEqual([]);

    const verifyB = await clientB
      .from('attendance_logs')
      .select('note')
      .eq('id', logBId)
      .single();
    expect(verifyB.data?.note).toBe('Private B note');
  });

  it('enforces DB constraints on status, future date, and note length', async () => {
    const badStatus = await clientA.from('attendance_logs').insert({
      user_id: userAId,
      subject_id: subjectAId,
      session_date: todayUTC,
      status: 'excused',
    });
    expect(badStatus.error).not.toBeNull();

    const futureDate = new Date();
    futureDate.setUTCDate(futureDate.getUTCDate() + 5);
    const badDate = await clientA.from('attendance_logs').insert({
      user_id: userAId,
      subject_id: subjectAId,
      session_date: futureDate.toISOString().slice(0, 10),
      status: 'attended',
    });
    expect(badDate.error).not.toBeNull();

    const badNote = await clientA.from('attendance_logs').insert({
      user_id: userAId,
      subject_id: subjectAId,
      session_date: todayUTC,
      status: 'attended',
      note: 'x'.repeat(281),
    });
    expect(badNote.error).not.toBeNull();
  });
});

-- RLS Isolation & DB Constraint Test Suite
-- Run in Supabase SQL Editor (or psql). All writes occur inside BEGIN ... ROLLBACK.

begin;

-- Setup two test users as migration/owner role
insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000aaa1', 'authenticated', 'authenticated', 'rls-user-a@example.invalid'),
  ('00000000-0000-0000-0000-00000000bbb2', 'authenticated', 'authenticated', 'rls-user-b@example.invalid')
on conflict (id) do nothing;

insert into public.subjects (id, user_id, name, target_percentage)
values
  ('20000000-0000-0000-0000-00000000aaa1', '00000000-0000-0000-0000-00000000aaa1', 'User A Subject', 75),
  ('20000000-0000-0000-0000-00000000bbb2', '00000000-0000-0000-0000-00000000bbb2', 'User B Subject', 80);

insert into public.attendance_logs (id, user_id, subject_id, session_date, status, note)
values
  ('30000000-0000-0000-0000-00000000aaa1', '00000000-0000-0000-0000-00000000aaa1', '20000000-0000-0000-0000-00000000aaa1', current_date, 'attended', 'User A note'),
  ('30000000-0000-0000-0000-00000000bbb2', '00000000-0000-0000-0000-00000000bbb2', '20000000-0000-0000-0000-00000000bbb2', current_date, 'missed', 'User B secret note');

-- Sign in as User A
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', '00000000-0000-0000-0000-00000000aaa1',
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;

do $$
declare
  user_a uuid := '00000000-0000-0000-0000-00000000aaa1';
  user_b uuid := '00000000-0000-0000-0000-00000000bbb2';
  subj_a uuid := '20000000-0000-0000-0000-00000000aaa1';
  subj_b uuid := '20000000-0000-0000-0000-00000000bbb2';
  log_b  uuid := '30000000-0000-0000-0000-00000000bbb2';
  cnt integer;
  affected integer;
begin
  -- 1. SELECT isolation
  select count(*) into cnt from public.profiles where id = user_b;
  if cnt <> 0 then raise exception 'FAIL: User A read User B profile'; end if;

  select count(*) into cnt from public.subjects where user_id = user_b;
  if cnt <> 0 then raise exception 'FAIL: User A read User B subjects'; end if;

  select count(*) into cnt from public.attendance_logs where user_id = user_b;
  if cnt <> 0 then raise exception 'FAIL: User A read User B attendance logs'; end if;

  select count(*) into cnt from public.get_subject_attendance_stats(true) where subject_id = subj_b;
  if cnt <> 0 then raise exception 'FAIL: User A RPC leaked User B subject stats'; end if;

  -- 2. INSERT WITH CHECK isolation
  begin
    insert into public.subjects (user_id, name) values (user_b, 'Forged Subject');
    raise exception 'FAIL: User A inserted subject for User B';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.attendance_logs (user_id, subject_id, session_date, status)
    values (user_b, subj_b, current_date, 'attended');
    raise exception 'FAIL: User A inserted log for User B';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.attendance_logs (user_id, subject_id, session_date, status)
    values (user_a, subj_b, current_date, 'attended');
    raise exception 'FAIL: User A inserted log referencing User B subject';
  exception when insufficient_privilege then
    null;
  end;

  -- 3. UPDATE isolation & WITH CHECK
  update public.subjects set name = 'Hacked' where id = subj_b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: User A updated User B subject'; end if;

  update public.attendance_logs set note = 'Hacked' where id = log_b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: User A updated User B log'; end if;

  begin
    update public.subjects set user_id = user_b where id = subj_a;
    raise exception 'FAIL: User A reassigned own subject to User B';
  exception when insufficient_privilege then
    null;
  end;

  -- 4. DELETE isolation
  delete from public.subjects where id = subj_b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: User A deleted User B subject'; end if;

  delete from public.attendance_logs where id = log_b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: User A deleted User B log'; end if;

  -- 5. DB constraint checks
  begin
    insert into public.attendance_logs (user_id, subject_id, session_date, status)
    values (user_a, subj_a, current_date, 'excused');
    raise exception 'FAIL: invalid status was accepted';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.attendance_logs (user_id, subject_id, session_date, status)
    values (user_a, subj_a, current_date + 5, 'attended');
    raise exception 'FAIL: future date was accepted';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.attendance_logs (user_id, subject_id, session_date, status, note)
    values (user_a, subj_a, current_date, 'attended', repeat('x', 281));
    raise exception 'FAIL: note > 280 chars was accepted';
  exception when check_violation then
    null;
  end;
end;
$$;

-- Verify User B data remained untouched
reset role;
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', '00000000-0000-0000-0000-00000000bbb2',
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;

do $$
declare
  cnt integer;
begin
  select count(*) into cnt from public.attendance_logs where id = '30000000-0000-0000-0000-00000000bbb2' and note = 'User B secret note';
  if cnt <> 1 then raise exception 'FAIL: User B log was modified or deleted'; end if;
end;
$$;

select 'PASS: all RLS isolation and constraint assertions succeeded' as result;

rollback;

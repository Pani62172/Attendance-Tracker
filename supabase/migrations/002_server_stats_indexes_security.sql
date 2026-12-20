-- College Attendance Tracker: Server-Side Aggregation, Composite Index & Security Pass
-- Run this AFTER 001_initial_schema.sql in your Supabase SQL Editor.

-- ============================================================================
-- 1. Composite covering index for per-user / per-subject / date-range queries
-- ============================================================================
-- Note: The date column in public.attendance_logs is `session_date`.
-- Including `status` enables Index-Only Scans for attendance aggregations.
create index if not exists idx_attendance_logs_user_subject_date
  on public.attendance_logs (user_id, subject_id, session_date desc)
  include (status);

-- ============================================================================
-- 2. Explicit database constraints
-- ============================================================================
-- 001_initial_schema.sql added inline checks for status and note length;
-- we add explicit named constraints idempotently, plus a no-future-dates check.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'attendance_logs_status_valid'
      and conrelid = 'public.attendance_logs'::regclass
  ) then
    alter table public.attendance_logs
      add constraint attendance_logs_status_valid
      check (status in ('attended', 'missed', 'cancelled'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'attendance_logs_note_length'
      and conrelid = 'public.attendance_logs'::regclass
  ) then
    alter table public.attendance_logs
      add constraint attendance_logs_note_length
      check (note is null or char_length(note) <= 280);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'attendance_logs_no_future_dates'
      and conrelid = 'public.attendance_logs'::regclass
  ) then
    -- Allow +1 day buffer over UTC `current_date` so students in UTC+ timezones
    -- (e.g. IST UTC+05:30 between 00:00 and 05:30 local time) can log "today".
    -- Tighten to `<= current_date` if strict UTC dates are preferred.
    alter table public.attendance_logs
      add constraint attendance_logs_no_future_dates
      check (session_date <= (current_date + 1));
  end if;
end;
$$;

-- ============================================================================
-- 3. Lock down privileges & enforce complete RLS on every operation
-- ============================================================================
revoke all on table public.profiles from public, anon;
revoke all on table public.subjects from public, anon;
revoke all on table public.attendance_logs from public, anon;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.subjects to authenticated;
grant select, insert, update, delete on table public.attendance_logs to authenticated;

-- 3a. public.profiles
alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can delete own profile" on public.profiles;
create policy "Users can delete own profile"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- 3b. public.subjects
alter table public.subjects enable row level security;

drop policy if exists "Users can view own subjects" on public.subjects;
create policy "Users can view own subjects"
  on public.subjects for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create own subjects" on public.subjects;
create policy "Users can create own subjects"
  on public.subjects for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own subjects" on public.subjects;
create policy "Users can update own subjects"
  on public.subjects for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own subjects" on public.subjects;
create policy "Users can delete own subjects"
  on public.subjects for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3c. public.attendance_logs
alter table public.attendance_logs enable row level security;

drop policy if exists "Users can view own attendance logs" on public.attendance_logs;
create policy "Users can view own attendance logs"
  on public.attendance_logs for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own attendance logs" on public.attendance_logs;
create policy "Users can insert own attendance logs"
  on public.attendance_logs for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.subjects s
      where s.id = subject_id
        and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update own attendance logs" on public.attendance_logs;
create policy "Users can update own attendance logs"
  on public.attendance_logs for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.subjects s
      where s.id = subject_id
        and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete own attendance logs" on public.attendance_logs;
create policy "Users can delete own attendance logs"
  on public.attendance_logs for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 4. Server-side aggregation view & RPC (SECURITY INVOKER respects RLS)
-- ============================================================================
create or replace view public.subject_attendance_stats
with (security_invoker = true)
as
select
  s.id as subject_id,
  s.user_id,
  s.is_archived,
  s.target_percentage,
  (s.initial_attended + count(l.id) filter (where l.status = 'attended'))::integer as attended,
  (s.initial_missed + count(l.id) filter (where l.status = 'missed'))::integer as missed,
  (count(l.id) filter (where l.status = 'cancelled'))::integer as cancelled,
  (
    s.initial_attended
    + s.initial_missed
    + count(l.id) filter (where l.status in ('attended', 'missed'))
  )::integer as conducted,
  case
    when (
      s.initial_attended
      + s.initial_missed
      + count(l.id) filter (where l.status in ('attended', 'missed'))
    ) = 0 then null::numeric(5, 2)
    else round(
      (
        (s.initial_attended + count(l.id) filter (where l.status = 'attended'))::numeric
        / (
          s.initial_attended
          + s.initial_missed
          + count(l.id) filter (where l.status in ('attended', 'missed'))
        )::numeric
      ) * 100,
      2
    )
  end as percentage
from public.subjects s
left join public.attendance_logs l
  on l.subject_id = s.id
 and l.user_id = s.user_id
group by
  s.id,
  s.user_id,
  s.is_archived,
  s.target_percentage,
  s.initial_attended,
  s.initial_missed;

revoke all on table public.subject_attendance_stats from public, anon;
grant select on table public.subject_attendance_stats to authenticated;

create or replace function public.get_subject_attendance_stats(
  p_include_archived boolean default false
)
returns table (
  subject_id uuid,
  attended integer,
  missed integer,
  cancelled integer,
  conducted integer,
  target_percentage integer,
  percentage numeric(5, 2)
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    stats.subject_id,
    stats.attended,
    stats.missed,
    stats.cancelled,
    stats.conducted,
    stats.target_percentage,
    stats.percentage
  from public.subject_attendance_stats stats
  where stats.user_id = auth.uid()
    and (p_include_archived or not stats.is_archived)
  order by stats.subject_id;
$$;

revoke execute on function public.get_subject_attendance_stats(boolean) from public, anon;
grant execute on function public.get_subject_attendance_stats(boolean) to authenticated;

-- Benchmark: 50,000 attendance_logs rows (Before vs After server-side aggregation & composite index)
-- Run in Supabase SQL Editor (or psql). Everything is wrapped in a transaction and ROLLED BACK
-- so zero benchmark rows persist in your database.

begin;

-- 1. Create an isolated benchmark user & 5 subjects
insert into auth.users (id, aud, role, email)
values (
  '00000000-0000-0000-0000-00000000b31c',
  'authenticated',
  'authenticated',
  'bench-50k@example.invalid'
)
on conflict (id) do nothing;

insert into public.subjects (id, user_id, name, code, target_percentage, initial_attended, initial_missed)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000b31c', 'Algorithms', 'CS301', 75, 0, 0),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000b31c', 'Operating Systems', 'CS302', 75, 0, 0),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000b31c', 'Databases', 'CS303', 80, 0, 0),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000b31c', 'Networks', 'CS304', 75, 0, 0),
  ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000b31c', 'Compilers', 'CS305', 75, 0, 0);

-- 2. Seed 50,000 rows evenly across the 5 subjects over the past 365 days
insert into public.attendance_logs (user_id, subject_id, session_date, status, note)
select
  '00000000-0000-0000-0000-00000000b31c'::uuid,
  ('10000000-0000-0000-0000-00000000000' || ((g % 5) + 1))::uuid,
  current_date - (g % 365),
  case
    when (g % 10) < 7 then 'attended'
    when (g % 10) < 9 then 'missed'
    else 'cancelled'
  end,
  case when (g % 25) = 0 then 'Seeded benchmark lecture note' else null end
from generate_series(1, 50000) as g;

analyze public.subjects;
analyze public.attendance_logs;

-- 3. Simulate authenticated request context for the benchmark user
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', '00000000-0000-0000-0000-00000000b31c',
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;

-- 4. BEFORE: Full raw-row scan (what the browser previously downloaded)
-- Run with index scans disabled to reflect the pre-index baseline.
set local enable_indexscan = off;
set local enable_indexonlyscan = off;
set local enable_bitmapscan = off;

explain (analyze, buffers)
select id, user_id, subject_id, session_date, status, note, created_at
from public.attendance_logs
where user_id = auth.uid()
order by session_date desc, created_at desc;

-- 5. AFTER: Server-side aggregation RPC using composite covering index
set local enable_indexscan = on;
set local enable_indexonlyscan = on;
set local enable_bitmapscan = on;

explain (analyze, buffers)
select *
from public.get_subject_attendance_stats(false);

-- 6. Payload size comparison (approximate JSON bytes returned over the wire)
select
  'before_raw_50k_rows' as mode,
  count(*) as rows_returned,
  sum(octet_length(row_to_json(l)::text)) as json_bytes
from public.attendance_logs l
where l.user_id = auth.uid()
union all
select
  'after_rpc_aggregated' as mode,
  count(*) as rows_returned,
  sum(octet_length(row_to_json(s)::text)) as json_bytes
from public.get_subject_attendance_stats(false) s;

rollback;

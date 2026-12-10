-- College Attendance Tracker: Initial Schema & Row Level Security
-- Run this in your Supabase project's SQL Editor (or via Supabase CLI).

create extension if not exists pgcrypto;

grant usage on schema public to anon, authenticated;

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. User Profiles (populated automatically on Google sign-up)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  default_target_percentage integer not null default 75
    check (default_target_percentage between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

grant select, insert, update on public.profiles to authenticated;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Subjects / Courses
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  code text check (code is null or char_length(trim(code)) <= 32),
  target_percentage integer not null default 75
    check (target_percentage between 1 and 100),
  initial_attended integer not null default 0 check (initial_attended >= 0),
  initial_missed integer not null default 0 check (initial_missed >= 0),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subjects_user_archived
  on public.subjects (user_id, is_archived, created_at);

drop trigger if exists subjects_set_updated_at on public.subjects;
create trigger subjects_set_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

alter table public.subjects enable row level security;

grant select, insert, update, delete on public.subjects to authenticated;

drop policy if exists "Users can view own subjects" on public.subjects;
create policy "Users can view own subjects"
  on public.subjects for select
  using (auth.uid() = user_id);

drop policy if exists "Users can create own subjects" on public.subjects;
create policy "Users can create own subjects"
  on public.subjects for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own subjects" on public.subjects;
create policy "Users can update own subjects"
  on public.subjects for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own subjects" on public.subjects;
create policy "Users can delete own subjects"
  on public.subjects for delete
  using (auth.uid() = user_id);

-- 3. Manual Attendance Logs (multiple logs per subject per day allowed)
create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  session_date date not null default current_date,
  status text not null check (status in ('attended', 'missed', 'cancelled')),
  note text check (note is null or char_length(note) <= 280),
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_logs_user_date
  on public.attendance_logs (user_id, session_date desc, created_at desc);

create index if not exists idx_attendance_logs_subject_date
  on public.attendance_logs (subject_id, session_date desc);

alter table public.attendance_logs enable row level security;

grant select, insert, update, delete on public.attendance_logs to authenticated;

drop policy if exists "Users can view own attendance logs" on public.attendance_logs;
create policy "Users can view own attendance logs"
  on public.attendance_logs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own attendance logs" on public.attendance_logs;
create policy "Users can insert own attendance logs"
  on public.attendance_logs for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update own attendance logs" on public.attendance_logs;
create policy "Users can update own attendance logs"
  on public.attendance_logs for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete own attendance logs" on public.attendance_logs;
create policy "Users can delete own attendance logs"
  on public.attendance_logs for delete
  using (auth.uid() = user_id);

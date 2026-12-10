# College Attendance Tracker

Manual college attendance tracker built with React, TypeScript, and Supabase (PostgreSQL + Row Level Security + Google Sign-In).

Designed for classes that don't follow a fixed timetable: log each class you actually **attended**, **missed**, or had **cancelled** on any date (including multiple sessions of the same subject on one day).

## Features Implemented (Logic First)

- **Multi-user Google Sign-In** via Supabase Auth (`signInWithOAuth({ provider: 'google' })`).
- **Strict per-user data isolation** via Supabase PostgreSQL Row Level Security (`auth.uid() = user_id`).
- **Manual daily logging** for Today or any past date, supporting multiple classes of the same subject on the same day and optional notes.
- **Exact attendance math & guidance**:
  - Current percentage (`attended / (attended + missed)`, excluding cancelled sessions).
  - Optional baseline counts (`initial_attended`, `initial_missed`) for starting mid-semester.
  - Safe-to-skip count (`canSkip`) when at or above target, or consecutive classes needed (`mustAttend`) when below target.

## Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase dashboard and run [supabase/migrations/001_initial_schema.sql](./supabase/migrations/001_initial_schema.sql).
3. Enable **Google OAuth**:
   - In Google Cloud Console, create an **OAuth 2.0 Client ID** (Web application) and add your Supabase callback URL (`https://<your-project-ref>.supabase.co/auth/v1/callback`) as an authorized redirect URI.
   - In Supabase Dashboard → **Authentication → Providers → Google**, enable Google and paste your Client ID and Client Secret.
   - In Supabase Dashboard → **Authentication → URL Configuration**, add `http://localhost:5173` (and your production URL) to **Redirect URLs**.
4. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Local Development

```bash
npm install
npm test
npm run dev
```

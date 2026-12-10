# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

College students (the creator and their classmates/friends at college) who need to track attendance across irregular, non-timetable class schedules where professors hold or cancel lectures ad hoc.

## Product Purpose

Provide a fast, reliable manual attendance register where students mark the classes they actually attended, missed, or had cancelled on any date, and immediately see whether they are safe to miss a class or how many consecutive classes they must attend to meet their subject targets.

## Positioning

Unlike timetable-driven attendance trackers that pre-populate scheduled lectures onto a calendar, this register treats every class as an explicit manual entry—supporting ad hoc extra lectures, multiple sessions of the same subject on the same day, and mid-semester starting counts.

## Operating Context

- Multi-user web app accessed via Google Sign-In (Supabase Auth) with strict per-user data isolation in PostgreSQL via Row Level Security.
- Used daily or retroactively to mark `attended`, `missed`, or `cancelled` sessions, inspect the Monthly Register Sheet calendar (green for attended, red for missed), and review or undo entries in the Session Log.
- Focuses strictly on fast daily logging, accurate bunk/recovery math, and the monthly register calendar without timetable automation or unrelated workflow bloat.

## Capabilities and Constraints

- Each subject supports a custom target percentage (default 75%), optional course code, and optional prior `initial_attended` / `initial_missed` baseline counts.
- Multiple sessions for the same subject on the same date are first-class (`attendance_logs` has no per-day uniqueness restriction).
- `cancelled` classes are preserved in history and the calendar but excluded from conducted totals and percentage math.
- Tech stack: React 19, TypeScript, Vite, Supabase (`@supabase/supabase-js`), Vitest.

## Brand Commitments

- Name: College Attendance Register (`Attendance Register`).
- Binding visual direction volunteered by the user: College register aesthetic using `Fraunces` (headings) + `IBM Plex Sans` (body), off-white paper, ink-blue text, and thin ruled lines, with `lucide-react` icons.

## Evidence on Hand

- Existing implementation in `src/`, `supabase/migrations/001_initial_schema.sql`, and unit tests in `src/**/*.test.ts`.
- No external logo or marketing testimonials exist; do not invent any.

## Product Principles

1. Reality over timetable assumptions: never auto-schedule or assume classes occurred without explicit user logging.
2. Fast daily marking: recording an attended, missed, or cancelled session takes a single action, including backdated or repeated same-day sessions.
3. Exact, transparent math: show conducted totals, target thresholds, and exact skip margin or recovery count with zero rounding ambiguity.
4. Keep scope focused: prioritize daily logging speed, bunk math, and monthly calendar clarity over secondary feature creep.

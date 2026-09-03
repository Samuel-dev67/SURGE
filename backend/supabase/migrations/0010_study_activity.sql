-- Sprint 8-7: Study Activity & Lightweight Progress Tracking
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0009 to already be applied.
--
-- What this does:
-- Adds a single append-only event log, `study_activity`, so "recently
-- studied," "quizzes completed," and "flashcard sessions completed" are
-- backed by real persisted events instead of localStorage or a heuristic
-- over unrelated tables (chat_conversations.updated_at, etc).
--
-- One row per event. Four event types for this sprint's scope:
--   - material_viewed              logged when a student opens a Material
--                                   Study Hub page (materialId, subjectId)
--   - summary_generated            logged when an AI summary succeeds
--                                   (materialId, subjectId)
--   - quiz_completed                logged when a student reaches the quiz
--                                   results screen (materialId, subjectId,
--                                   score, score_total — the REAL score the
--                                   student got, never invented)
--   - flashcard_session_completed  logged when a student finishes a
--                                   flashcard deck (materialId, subjectId,
--                                   item_count — the real card count)
--
-- Deliberately NOT here (out of scope for "lightweight"):
-- - No streaks, XP, levels, or leaderboard columns — Sprint 8-7's brief
--   explicitly forbids fake gamification not backed by real data, and
--   nothing in this app currently tracks daily-use streaks.
-- - No UPDATE/DELETE policies — this is an append-only log, matching how
--   it's used (insert an event, read events back). If a material or
--   subject is later deleted, `on delete cascade` removes its history
--   with it rather than leaving orphaned rows.
-- - No foreign key uniqueness/upsert behavior — repeat views of the same
--   material intentionally create multiple rows; "most recent per
--   material" is computed by the service layer (ORDER BY + dedupe), the
--   same way search-service.js already dedupes chat results in JS rather
--   than in SQL.

create table if not exists public.study_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete cascade,
  material_id uuid references public.study_materials (id) on delete cascade,
  activity_type text not null
    check (activity_type in ('material_viewed', 'summary_generated', 'quiz_completed', 'flashcard_session_completed')),
  score integer,
  score_total integer,
  item_count integer,
  created_at timestamptz not null default now()
);

create index if not exists study_activity_user_id_idx on public.study_activity (user_id);
create index if not exists study_activity_material_id_idx on public.study_activity (material_id);
create index if not exists study_activity_subject_id_idx on public.study_activity (subject_id);
create index if not exists study_activity_user_created_idx on public.study_activity (user_id, created_at desc);

alter table public.study_activity enable row level security;

create policy "Users can view their own study activity"
  on public.study_activity for select
  using (auth.uid() = user_id);

create policy "Users can insert their own study activity"
  on public.study_activity for insert
  with check (auth.uid() = user_id);

-- No update/delete policy — append-only by design (see note above). The
-- backend's service-role client can still delete via cascade when a
-- parent subject/material is removed; direct client access has no path
-- to mutate or erase history it doesn't like.

-- Sprint 8-12: Smart Study
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0011 to already be applied.
--
-- What this does:
-- Extends study_activity.activity_type's check constraint (migration 0010)
-- with one new value, 'study_session_completed', logged when a student
-- exits a Smart Study session having answered at least one interactive
-- question. This is the ONLY schema change Sprint 8-12 makes — inspection
-- (see SPRINT_8-12_REPORT.md) found that every other Smart Study need
-- (topics, chunks, notes, citations) is already served by existing tables.
--
-- Why a new type, not a reuse of 'quiz_completed':
-- A Smart Study session (explain -> example -> question -> feedback,
-- repeated across concepts, then exit) is a genuinely different real
-- event from a one-shot multiple-choice quiz attempt — same reasoning
-- migration 0010 itself gives for having four distinct types instead of
-- one generic 'activity' row. Reusing 'quiz_completed' would make the
-- Study Progress panel and Recent Activity feed report a real quiz
-- attempt that never happened.
--
-- No new table: score/score_total (interactive questions answered
-- correctly / total answered) and item_count (concepts covered) already
-- exist as columns on study_activity and are reused as-is, matching
-- quiz_completed/flashcard_session_completed's existing use of those same
-- columns.

alter table public.study_activity drop constraint if exists study_activity_activity_type_check;

alter table public.study_activity
  add constraint study_activity_activity_type_check
  check (activity_type in (
    'material_viewed',
    'summary_generated',
    'quiz_completed',
    'flashcard_session_completed',
    'study_session_completed'
  ));

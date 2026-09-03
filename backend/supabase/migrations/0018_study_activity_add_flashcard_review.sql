-- Sprint 8-21: FSRS Spaced Repetition (part 2)
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0017 to already be applied.
--
-- What this does:
-- Extends study_activity.activity_type's check constraint (migration 0010,
-- already extended by 0012/0014) with one new value,
-- 'flashcard_review_session_completed', logged when a student empties
-- their due queue in a real FSRS review session (see
-- flashcard-review-service.js). item_count reuses the existing column,
-- holding the real number of cards reviewed that session.
--
-- Why a new type, not a reuse of 'flashcard_session_completed':
-- 'flashcard_session_completed' already means "finished studying a
-- freshly-generated, disposable deck front-to-back" (flashcards.jsx,
-- Sprint 8-7) — a genuinely different real event from "cleared the FSRS
-- due queue," which has actual per-card ratings and scheduling behind it.
-- Reusing the old type would make Progress/Recent Activity report a
-- plain study pass when what really happened was a graded spaced-
-- repetition review — same reasoning migrations 0012 and 0014 already
-- gave for their own new types instead of overloading an existing one.
--
-- No new table, no new columns on study_activity: score/score_total are
-- left null (a review session isn't graded pass/fail the way a quiz is),
-- item_count holds the real reviewed-card count, matching
-- 'flashcard_session_completed's existing use of that column.

alter table public.study_activity drop constraint if exists study_activity_activity_type_check;

alter table public.study_activity
  add constraint study_activity_activity_type_check
  check (activity_type in (
    'material_viewed',
    'summary_generated',
    'quiz_completed',
    'flashcard_session_completed',
    'study_session_completed',
    'visual_generated',
    'flashcard_review_session_completed'
  ));

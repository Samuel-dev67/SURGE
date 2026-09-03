-- Sprint 8-15: Visual Learning
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0013 to already be applied.
--
-- What this does:
-- Extends study_activity.activity_type's check constraint (migration 0010,
-- already extended once by migration 0012) with one new value,
-- 'visual_generated', logged when a student successfully generates a
-- Visual Explanation for a material. This is the ONLY schema change
-- Sprint 8-15 makes — per Phase 0 inspection (see SPRINT_HISTORY.md),
-- every other need (grounding, citations, AI client, ownership/processing
-- checks) is already served by existing infrastructure, and generated
-- visuals themselves are deliberately not persisted (same "generated on
-- demand, no natural existing table for it" reasoning quiz-service.js/
-- smart-study-service.js already document for their own output).
--
-- Why a new type, not a reuse of 'summary_generated':
-- A generated visual is a genuinely different real event from a text
-- summary — same reasoning migration 0012 gives for 'study_session_completed'
-- not reusing 'quiz_completed'. Reusing 'summary_generated' would make the
-- Study Progress panel and Recent Activity feed report a summary that was
-- never actually generated.
--
-- No new table, no new columns: this event has no score/item_count of its
-- own (a visual isn't scored, and "how many nodes" isn't a meaningful
-- progress metric) — score/score_total/item_count are simply left null
-- for this activity_type, exactly like 'material_viewed'/'summary_generated'
-- already do.

alter table public.study_activity drop constraint if exists study_activity_activity_type_check;

alter table public.study_activity
  add constraint study_activity_activity_type_check
  check (activity_type in (
    'material_viewed',
    'summary_generated',
    'quiz_completed',
    'flashcard_session_completed',
    'study_session_completed',
    'visual_generated'
  ));

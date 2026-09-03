-- Sprint 7D-2: Citation Persistence
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0008 to already be applied.
--
-- What this does:
-- Extends the EXISTING chat_messages table (no new table) with a single
-- nullable `citations` column so the citation metadata produced by
-- conversation-service.js's sendMessage() (Sprint 7C-4/7D-1) survives a
-- reload instead of only living on the one-off streamed response.
--
-- Shape stored per row (assistant messages only; see below):
--   [{ excerptNumber, materialId, materialName, subjectId, chunkIndex, similarity }, ...]
--
-- Nullable, no default: every existing row becomes valid the instant this
-- runs, with citations = null. User messages never get citations (only
-- assistant replies cite study material) and are also left null. null and
-- an empty array both mean "nothing to show" to the frontend, so no
-- backfill is required or attempted.
--
-- What this deliberately does NOT do:
-- - No new table, no foreign keys to document_chunks/study_materials —
--   citations are a point-in-time snapshot of what the model was shown,
--   not a live reference (a chunk or material can later be edited/deleted
--   without invalidating a past citation's record of what was cited then).
-- - No index — this column is never filtered or sorted on, only read back
--   alongside the row it belongs to.

alter table public.chat_messages
  add column if not exists citations jsonb;

-- Existing RLS policies on chat_messages (from migration 0004) already
-- cover this new column — RLS is row-level, not column-level, so no
-- policy changes are needed here.

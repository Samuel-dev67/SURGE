-- Sprint 8-19: Audio + Transcription
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0015 to already be applied.
--
-- What this does:
-- Extends the EXISTING study_materials table's source_type check
-- constraint (migration 0015) to add 'audio', following the exact same
-- "extend, don't duplicate" convention 0015 established for 'youtube'.
-- No new table, no new columns beyond widening the existing check —
-- source_url/source_metadata (already added in 0015) are reused as-is:
--
--   source_type     — now 'upload' | 'youtube' | 'audio'.
--   source_url      — stays null for 'audio' (there is no external URL;
--                      unlike a YouTube import, the audio file itself
--                      IS the upload).
--   source_metadata — for 'audio', a small jsonb bag holding only
--                      provider-observed, non-fabricated fields:
--                      duration_seconds, transcript_truncated,
--                      transcription_model. See
--                      transcription-service.js/materials-service.js for
--                      what is actually ever written here.
--
-- Unlike a YouTube material (whose transcript is written to storage
-- *instead of* the source), an audio material's storage_path/mime_type
-- continue to reference the REAL uploaded audio file (audio/mpeg,
-- audio/wav, ...) — so the original recording stays downloadable/
-- playable. The transcript produced from it is stored in the existing
-- extracted_text column (migration 0005), exactly like a PDF's
-- extracted text — same column, same processing_status lifecycle, same
-- chunking/embedding continuation in document-processing-service.js.
-- This is the only schema change required for Sprint 8-19 — no second
-- materials table, no second chunks table, no new processing_status
-- values.
--
-- Postgres requires dropping and recreating a check constraint to widen
-- it (there's no ALTER ... ADD VALUE for a plain check, unlike an enum
-- type) — matching how 0012/0014 widened study_activity's activity_type
-- check. The constraint is dropped and recreated by its exact original
-- name from 0015 so this stays a pure widen, not a rename.

alter table public.study_materials
  drop constraint if exists study_materials_source_type_check;

alter table public.study_materials
  add constraint study_materials_source_type_check
    check (source_type in ('upload', 'youtube', 'audio'));

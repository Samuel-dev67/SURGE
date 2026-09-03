-- Sprint 8-18: YouTube Sources
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0014 to already be applied.
--
-- What this does:
-- Extends the EXISTING study_materials table (no new/parallel materials
-- table) with three nullable/defaulted columns so a material can
-- optionally record where it came from:
--
--   source_type     — 'upload' (default, matches every existing row) or
--                      'youtube'. A check constraint keeps this a closed
--                      set, same convention as processing_status/
--                      embedding_status in migrations 0005/0007.
--   source_url      — the original YouTube URL for a 'youtube' material.
--                      Null for uploads.
--   source_metadata — small jsonb bag for provider-supplied, non-
--                      fabricated fields only (video id, channel/author,
--                      duration, thumbnail) — see
--                      youtube-service.js/materials-service.js for what
--                      is actually ever written here. Null for uploads.
--
-- Every existing row becomes valid the instant this runs (source_type
-- defaults to 'upload', source_url/source_metadata stay null) — no
-- backfill needed. storage_path/mime_type/file_size remain NOT NULL and
-- unchanged: a YouTube material still gets a real storage object (its
-- transcript, stored as a text/plain file) and flows through the exact
-- same document-processing-service.js / chunking / embeddings /
-- retrieval / citation pipeline as an uploaded file. This is the only
-- schema change required for Sprint 8-18 — no second materials table,
-- no second chunks table.
--
-- Existing RLS policies on study_materials (migration 0003) already
-- cover these new columns — RLS is row-level, not column-level, so no
-- policy changes are needed here.

alter table public.study_materials
  add column if not exists source_type text not null default 'upload'
    check (source_type in ('upload', 'youtube')),
  add column if not exists source_url text,
  add column if not exists source_metadata jsonb;

-- Supports the duplicate-import check in materials-service.js
-- (findYoutubeMaterialByUrl: same subject + same source_url) without a
-- full-table scan. Partial index — only 'youtube' rows have a
-- meaningful source_url, so there's no reason to index every 'upload'
-- row's null value.
create index if not exists study_materials_youtube_source_idx
  on public.study_materials (subject_id, source_url)
  where source_type = 'youtube';

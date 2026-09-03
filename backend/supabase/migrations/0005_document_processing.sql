-- Sprint 7A: Document Processing Foundation
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0004 to already be applied.
--
-- What this does:
-- Extends the existing study_materials table (does NOT create a second
-- materials table) with columns to track document text-extraction status.
-- No embeddings, no vector storage — that's explicitly a later sprint.
-- Existing RLS policies on study_materials already cover these new
-- columns (RLS is row-level, not column-level), so no policy changes
-- are needed here.

alter table public.study_materials
  add column if not exists processing_status text not null default 'pending'
    check (processing_status in ('pending', 'processing', 'completed', 'failed')),
  add column if not exists processing_error text,
  add column if not exists extracted_text text,
  add column if not exists processed_at timestamptz;

create index if not exists study_materials_processing_status_idx
  on public.study_materials (processing_status);

-- Sprint 7B-2: Embedding Foundation
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0006 to already be applied.
--
-- What this does:
-- 1. Enables the pgvector extension (included in Supabase's Postgres
--    distribution — this just turns it on for this project).
-- 2. Extends the EXISTING document_chunks table (no new/duplicate chunks
--    table) with embedding storage and status-tracking columns.
--
-- What this deliberately does NOT do (out of scope for this sprint):
-- - No vector index (ivfflat/hnsw) — premature before Sprint 7C's actual
--   retrieval pattern is known; an index tuned for the wrong query
--   pattern is worse than no index.
-- - No similarity-search RPC function — that's retrieval, which is
--   Sprint 7C, not this sprint.
-- - No pipeline wiring — document-processing-service.js is untouched;
--   these columns exist but nothing populates them yet (Sprint 7B-3).

create extension if not exists vector;

alter table public.document_chunks
  add column if not exists embedding vector(3072),
  add column if not exists embedding_status text not null default 'pending'
    check (embedding_status in ('pending', 'processing', 'completed', 'failed')),
  add column if not exists embedding_error text,
  add column if not exists embedded_at timestamptz,
  add column if not exists embedding_model text;

create index if not exists document_chunks_embedding_status_idx
  on public.document_chunks (embedding_status);

-- Existing RLS policies on document_chunks (from migration 0006) already
-- cover these new columns — RLS is row-level, not column-level, so no
-- policy changes are needed here.

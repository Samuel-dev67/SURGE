-- Sprint 7C-1: Semantic Retrieval Foundation
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0007 to already be applied (uses the
-- document_chunks.embedding column from 0007).
--
-- What this does:
-- Adds match_document_chunks(), a read-only Postgres function performing
-- cosine-similarity search over document_chunks.embedding via pgvector's
-- <=> (cosine distance) operator, where similarity = 1 - distance.
-- Only chunks with a completed embedding are considered. Supports
-- optional filtering by subject_id and/or user_id. Never returns the
-- embedding vector itself — only chunk identity, content, and score.
--
-- No RLS changes: the backend calls this via the service-role client and
-- enforces ownership itself by always passing filter_user_id (mirroring
-- how every other service in this app scopes service-role queries
-- explicitly rather than relying on RLS alone for backend-issued calls).

create or replace function public.match_document_chunks(
  query_embedding vector(3072),
  match_count integer default 10,
  filter_subject_id uuid default null,
  filter_user_id uuid default null
)
returns table (
  id uuid,
  material_id uuid,
  subject_id uuid,
  chunk_index integer,
  content text,
  similarity float
)
language sql
stable
as $$
  select
    dc.id,
    dc.material_id,
    dc.subject_id,
    dc.chunk_index,
    dc.content,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.document_chunks dc
  where dc.embedding is not null
    and dc.embedding_status = 'completed'
    and (filter_subject_id is null or dc.subject_id = filter_subject_id)
    and (filter_user_id is null or dc.user_id = filter_user_id)
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

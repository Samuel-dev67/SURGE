-- Sprint 7B-1: Document Chunking
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0005 to already be applied (reuses the
-- set_updated_at() function from 0002).
--
-- What this does:
-- Creates document_chunks — one row per chunk of a processed material's
-- extracted text. No embedding/vector columns yet (Sprint 7B-2). A
-- unique (material_id, chunk_index) constraint plus the delete-then-
-- insert pattern used by chunking-service.js's replaceChunksForMaterial()
-- guarantees reprocessing never accumulates duplicate chunk sets.

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.study_materials (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  character_count integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (material_id, chunk_index)
);

create index if not exists document_chunks_material_id_idx on public.document_chunks (material_id);
create index if not exists document_chunks_user_id_idx on public.document_chunks (user_id);
create index if not exists document_chunks_subject_id_idx on public.document_chunks (subject_id);

alter table public.document_chunks enable row level security;

create policy "Users can view their own document chunks"
  on public.document_chunks for select
  using (auth.uid() = user_id);

create policy "Users can insert their own document chunks"
  on public.document_chunks for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own document chunks"
  on public.document_chunks for update
  using (auth.uid() = user_id);

create policy "Users can delete their own document chunks"
  on public.document_chunks for delete
  using (auth.uid() = user_id);

-- Reuses the set_updated_at() function created in migration 0002.
drop trigger if exists set_document_chunks_updated_at on public.document_chunks;
create trigger set_document_chunks_updated_at
  before update on public.document_chunks
  for each row execute procedure public.set_updated_at();

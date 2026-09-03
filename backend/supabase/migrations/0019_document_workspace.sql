-- Sprint 8-23: Interactive Document Workspace
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0018 to already be applied (extends
-- match_document_chunks from 0008 and reuses the set_material_notes_updated_at
-- trigger pattern from 0011).
--
-- What this does:
-- 1. Extends match_document_chunks() (0008) with an optional
--    filter_material_id parameter, so a chat turn can be scoped to ONE
--    active material instead of the whole subject — no second retrieval
--    function, just one more optional filter on the existing query. When
--    null (every existing caller), behavior is byte-for-byte unchanged.
-- 2. Adds ONE new table, `workspace_annotations`, for the Document
--    Workspace's highlight/marker/textbox/drawing layer. Modeled directly
--    on material_notes (0011): same RLS shape, same ownership columns,
--    same updated_at trigger convention. Annotations are metadata only
--    (positions/content as JSONB) — no binary data, no original file
--    bytes ever touched or duplicated here.
--
-- Deliberately NOT creating a separate "exports" table — an annotated-copy
-- export (Phase 6) is represented as an ordinary new study_materials row
-- (source_type = 'annotated_copy', source_metadata.derived_from_material_id
-- pointing at the original), reusing the existing upload/storage/ownership
-- pipeline rather than inventing a parallel one.

-- ---------------------------------------------------------------------
-- 1. Material-scoped retrieval
-- ---------------------------------------------------------------------

create or replace function public.match_document_chunks(
  query_embedding vector(3072),
  match_count integer default 10,
  filter_subject_id uuid default null,
  filter_user_id uuid default null,
  filter_material_id uuid default null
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
    and (filter_material_id is null or dc.material_id = filter_material_id)
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

-- ---------------------------------------------------------------------
-- 2. Annotation persistence
-- ---------------------------------------------------------------------
--
-- One row per annotation (not one JSONB blob per material) — unlike
-- material_notes' single-document-per-material shape, annotations are
-- independently created/moved/deleted/undone, so each needs its own
-- identity, timestamp, and RLS-checked row rather than being edited as
-- part of one big JSON document.
--
-- page_or_section: 1-based page number for PDFs; for text-based formats
-- (DOCX/PPTX/TXT/transcripts) with no real pagination, this is always 1 —
-- the whole faithful-text view is treated as a single section. Never
-- fabricated beyond what the viewer can actually determine.
--
-- position/style are JSONB rather than separate numeric columns — shape
-- varies genuinely by type (a highlight stores a rect list over the text
-- viewer or a page; a drawing stores a stroke point path; a textbox
-- stores x/y/width/height) and none of these are ever queried by their
-- individual fields, only read back whole with the row. Same reasoning
-- migration 0011 used for material_notes.content.
--
-- content is capped at the application layer (see
-- utils/validators.js's ANNOTATION_CONTENT_MAX_LENGTH) — this column
-- stays plain text with no DB-level length constraint, matching how
-- every other user-text column in this schema (material_notes,
-- chat_messages) is validated in the service layer, not in SQL.

create table if not exists public.workspace_annotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  material_id uuid not null references public.study_materials (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete cascade,
  page_or_section integer not null default 1,
  type text not null check (type in ('highlight', 'marker', 'textbox', 'drawing')),
  position jsonb not null default '{}'::jsonb,
  content text,
  style jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_annotations_user_id_idx on public.workspace_annotations (user_id);
create index if not exists workspace_annotations_material_id_idx on public.workspace_annotations (material_id);
-- Supports the workspace's primary read query: "all annotations for this
-- material, for this user, ordered by page" — a justified composite
-- index, not a speculative one.
create index if not exists workspace_annotations_material_page_idx
  on public.workspace_annotations (material_id, page_or_section);

alter table public.workspace_annotations enable row level security;

create policy "Users can view their own annotations"
  on public.workspace_annotations for select
  using (auth.uid() = user_id);

create policy "Users can insert their own annotations"
  on public.workspace_annotations for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own annotations"
  on public.workspace_annotations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own annotations"
  on public.workspace_annotations for delete
  using (auth.uid() = user_id);

-- Reuses the same trigger *pattern* as material_notes (0011), but a
-- distinctly-named function — set_material_notes_updated_at is scoped to
-- that table's semantics; this one is workspace_annotations' own, kept
-- separate rather than sharing a generic name two unrelated tables both
-- happen to call.
create or replace function public.set_workspace_annotations_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists workspace_annotations_set_updated_at on public.workspace_annotations;
create trigger workspace_annotations_set_updated_at
  before update on public.workspace_annotations
  for each row
  execute function public.set_workspace_annotations_updated_at();

-- ---------------------------------------------------------------------
-- 3. Annotated-copy export (Phase 6) — reuses study_materials, no new table
-- ---------------------------------------------------------------------
--
-- Widens the source_type check constraint (0015, 0016) exactly the way
-- 0016 widened it for 'audio' — same drop/recreate-by-original-name
-- convention, a pure widen. An annotated-copy export becomes an ordinary
-- new study_materials row with source_type = 'annotated_copy'; it flows
-- through the exact same storage/RLS/ownership/download path every other
-- material already does. This is deliberate reuse, not a new export
-- subsystem — see storage-service.js/materials-service.js for what
-- actually writes these rows.
--
-- derived_from_material_id records which original material an annotated
-- copy was generated from, for display ("Annotated copy of
-- lecture.pdf") and so deleting the original doesn't orphan a
-- confusing, unexplained file (on delete set null — the copy remains a
-- real, independently-owned file even if its source is later removed,
-- consistent with "never silently corrupt/couple derived files to the
-- source").
alter table public.study_materials
  drop constraint if exists study_materials_source_type_check;

alter table public.study_materials
  add constraint study_materials_source_type_check
    check (source_type in ('upload', 'youtube', 'audio', 'annotated_copy'));

alter table public.study_materials
  add column if not exists derived_from_material_id uuid
    references public.study_materials (id) on delete set null;

create index if not exists study_materials_derived_from_idx
  on public.study_materials (derived_from_material_id)
  where derived_from_material_id is not null;

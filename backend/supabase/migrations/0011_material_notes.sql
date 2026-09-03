-- Sprint 8-11: Rich Notes
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0010 to already be applied.
--
-- What this does:
-- Adds ONE new table, `material_notes`, so AI-generated structured study
-- notes can be persisted and edited — unlike Summary/Quiz/Flashcards
-- (Sprints 8-3/8-4/8-5), which were deliberately generate-on-demand and
-- never persisted (see summary-service.js's header comment), Rich Notes'
-- own brief explicitly requires editable notes that survive a reload, so
-- this sprint is the first of the four generation features with a real
-- persistence requirement. No existing table already modeled this (see
-- Sprint 8-11 inspection notes in SPRINT_HISTORY.md) — study_activity
-- (0010) is an append-only event log, not an editable document, and
-- document_chunks (0006) holds the *source* material, not generated notes.
--
-- One row per (user_id, material_id) — a student has at most one notes
-- document per material, matching the sprint brief's "Generate" replacing
-- any prior draft and "Save" updating that same document in place, not a
-- version history. `content` is one JSONB blob (title + ordered sections,
-- each with typed content blocks — headings, bullets, numbered lists, key
-- terms, tables, equations, examples) rather than a normalized per-block
-- schema: sections are reordered/edited/deleted as a unit from the editor,
-- so there is no query this app ever needs to run against a single block
-- in isolation. Same reasoning migration 0009 used to keep citations as a
-- JSONB snapshot rather than a normalized join table.
--
-- `citations` is a point-in-time snapshot of the excerpts the model was
-- shown for the most recent full generation (same shape/reasoning as
-- migration 0009's chat_messages.citations) — not a live foreign key, so
-- a later material/chunk edit can never retroactively invalidate a note
-- that already exists.

create table if not exists public.material_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  material_id uuid not null references public.study_materials (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete cascade,
  title text not null default 'Untitled Notes',
  content jsonb not null default '{"sections": []}'::jsonb,
  citations jsonb,
  truncated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, material_id)
);

create index if not exists material_notes_user_id_idx on public.material_notes (user_id);
create index if not exists material_notes_material_id_idx on public.material_notes (material_id);

alter table public.material_notes enable row level security;

create policy "Users can view their own notes"
  on public.material_notes for select
  using (auth.uid() = user_id);

create policy "Users can insert their own notes"
  on public.material_notes for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own notes"
  on public.material_notes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own notes"
  on public.material_notes for delete
  using (auth.uid() = user_id);

-- Keeps updated_at honest on every UPDATE without relying on every
-- caller remembering to set it — same "don't trust the client/service
-- layer to always remember" reasoning as this app's other timestamps,
-- just enforced with a trigger since this is the first mutable (not
-- append-only, not insert-once) table in the schema.
create or replace function public.set_material_notes_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists material_notes_set_updated_at on public.material_notes;
create trigger material_notes_set_updated_at
  before update on public.material_notes
  for each row
  execute function public.set_material_notes_updated_at();

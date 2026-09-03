-- Sprint 5: Study Materials & File Management
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001 and 0002 to already be applied (this reuses the
-- set_updated_at() trigger function defined in 0002 rather than redefining it).
--
-- What this does:
-- 1. Creates `study_materials` — metadata only. File contents never touch
--    Postgres; they live in Supabase Storage, referenced by `storage_path`.
-- 2. Indexes on subject_id and user_id for the common query patterns
--    (list materials for a subject; list materials for a user).
-- 3. RLS scoped to the owning user, matching the `subjects` pattern.
-- 4. Creates a private Storage bucket `study-materials` and path-based
--    RLS policies on storage.objects, organized as
--    {user_id}/{subject_id}/{filename}.

create table if not exists public.study_materials (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  original_filename text not null,
  storage_path text not null,
  mime_type text not null,
  file_size bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_materials_subject_id_idx on public.study_materials (subject_id);
create index if not exists study_materials_user_id_idx on public.study_materials (user_id);

alter table public.study_materials enable row level security;

create policy "Users can view their own study materials"
  on public.study_materials for select
  using (auth.uid() = user_id);

create policy "Users can insert their own study materials"
  on public.study_materials for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own study materials"
  on public.study_materials for update
  using (auth.uid() = user_id);

create policy "Users can delete their own study materials"
  on public.study_materials for delete
  using (auth.uid() = user_id);

-- Reuses the set_updated_at() function created in migration 0002 — not
-- redefined here.
drop trigger if exists set_study_materials_updated_at on public.study_materials;
create trigger set_study_materials_updated_at
  before update on public.study_materials
  for each row execute procedure public.set_updated_at();

-- Private bucket — the backend (service role) handles all reads/writes.
-- Not public; downloads go through a short-lived signed URL.
insert into storage.buckets (id, name, public)
values ('study-materials', 'study-materials', false)
on conflict (id) do nothing;

-- Defense-in-depth: the backend's service-role calls bypass these
-- entirely (same as the table RLS above), but path-based ownership costs
-- nothing to have in place for any future direct-client access.
create policy "Users can view their own files"
  on storage.objects for select
  using (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can upload their own files"
  on storage.objects for insert
  with check (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete their own files"
  on storage.objects for delete
  using (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

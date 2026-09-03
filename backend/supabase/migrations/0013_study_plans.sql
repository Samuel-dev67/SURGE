-- Sprint 8-14: Study Planning & Calendar
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0013 to already be applied.
--
-- What this does:
-- Adds three new tables so a student can build a real, persisted study
-- plan against their actual subjects/materials and see a deterministic
-- schedule, rather than a client-only or hardcoded calendar. Nothing in
-- 0001-0013 already modeled this (checked: study_activity/0010 is an
-- append-only *log* of what already happened, not a plan of what's
-- coming; material_notes/0011 is per-material generated content, not a
-- schedule) — see SPRINT_HISTORY.md's Sprint 8-14 inspection entry.
--
-- Three tables, kept intentionally small (Part 1's "smallest clean data
-- model" instruction):
--
--   study_plans        one row per plan (title, target/start date,
--                       available days, daily minutes, status)
--   study_plan_items    what the plan covers — a reference-only row per
--                       selected subject OR material (never both on the
--                       same row; never a copy of the subject/material's
--                       own name/content, just its id)
--   study_plan_tasks    the generated schedule — one row per scheduled
--                       study action (a date + a real existing capability
--                       — study/review/quiz/flashcards/smart_study —
--                       against a real material, plus completion status)
--
-- Every table stores user_id directly (not only reachable via a join),
-- matching material_notes/0011's own reasoning: supabaseAdmin bypasses
-- RLS, so every service-layer query needs to filter by user_id itself,
-- and RLS policies here are the database-level backstop for direct
-- access paths.
--
-- Unlike study_activity (append-only, no update/delete policy), plans
-- are genuinely mutable — a student edits a plan, marks tasks complete,
-- and rebuilds a schedule — so all three tables get full CRUD RLS
-- policies, the same shape material_notes/0011 already established as
-- this schema's pattern for a mutable, user-owned table.

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  start_date date not null,
  target_date date not null,
  -- Days of the week the student is available to study, 0 = Sunday .. 6 =
  -- Saturday (matches JS Date#getDay(), which both the scheduler and the
  -- frontend calendar UI use). A smallint[] rather than a join table —
  -- there is no query this app ever needs to run "which plans study on
  -- Tuesdays," only "which days does *this* plan use."
  available_days smallint[] not null default '{1,2,3,4,5}',
  minutes_per_day integer not null default 30 check (minutes_per_day between 5 and 480),
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_plans_target_after_start check (target_date >= start_date)
);

create index if not exists study_plans_user_id_idx on public.study_plans (user_id);
create index if not exists study_plans_user_status_idx on public.study_plans (user_id, status);

create table if not exists public.study_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.study_plans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete cascade,
  material_id uuid references public.study_materials (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Exactly one of subject_id/material_id — a plan item is a reference to
  -- one selected thing, never both and never neither. Real ids only:
  -- these are foreign keys, so a deleted subject/material's item is
  -- cascaded away automatically rather than left dangling.
  constraint study_plan_items_exactly_one_reference check (
    (subject_id is not null)::int + (material_id is not null)::int = 1
  )
);

create index if not exists study_plan_items_plan_id_idx on public.study_plan_items (plan_id);
create index if not exists study_plan_items_user_id_idx on public.study_plan_items (user_id);
-- A given subject or material can only be selected once per plan.
create unique index if not exists study_plan_items_unique_subject on public.study_plan_items (plan_id, subject_id) where subject_id is not null;
create unique index if not exists study_plan_items_unique_material on public.study_plan_items (plan_id, material_id) where material_id is not null;

create table if not exists public.study_plan_tasks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.study_plans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  scheduled_date date not null,
  subject_id uuid references public.subjects (id) on delete cascade,
  material_id uuid not null references public.study_materials (id) on delete cascade,
  -- Only real, already-functional capabilities this app can actually take
  -- a student to — see study-plan-scheduler.js. No "AI optimized" claim:
  -- the scheduler that fills this table is deterministic.
  task_type text not null check (task_type in ('study', 'review', 'quiz', 'flashcards', 'smart_study')),
  status text not null default 'pending' check (status in ('pending', 'completed', 'skipped')),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists study_plan_tasks_plan_id_idx on public.study_plan_tasks (plan_id);
create index if not exists study_plan_tasks_user_date_idx on public.study_plan_tasks (user_id, scheduled_date);
create index if not exists study_plan_tasks_material_id_idx on public.study_plan_tasks (material_id);

alter table public.study_plans enable row level security;
alter table public.study_plan_items enable row level security;
alter table public.study_plan_tasks enable row level security;

create policy "Users can view their own study plans" on public.study_plans for select using (auth.uid() = user_id);
create policy "Users can insert their own study plans" on public.study_plans for insert with check (auth.uid() = user_id);
create policy "Users can update their own study plans" on public.study_plans for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own study plans" on public.study_plans for delete using (auth.uid() = user_id);

create policy "Users can view their own plan items" on public.study_plan_items for select using (auth.uid() = user_id);
create policy "Users can insert their own plan items" on public.study_plan_items for insert with check (auth.uid() = user_id);
create policy "Users can delete their own plan items" on public.study_plan_items for delete using (auth.uid() = user_id);

create policy "Users can view their own plan tasks" on public.study_plan_tasks for select using (auth.uid() = user_id);
create policy "Users can insert their own plan tasks" on public.study_plan_tasks for insert with check (auth.uid() = user_id);
create policy "Users can update their own plan tasks" on public.study_plan_tasks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own plan tasks" on public.study_plan_tasks for delete using (auth.uid() = user_id);

-- Same reasoning/implementation as material_notes' trigger (migration
-- 0011) — study_plans is mutable (status changes, edits), so its
-- updated_at is kept honest by a trigger rather than trusting every
-- caller to set it. study_plan_items/study_plan_tasks don't get one:
-- items are deleted-and-reinserted wholesale on edit (no in-place row
-- update), and tasks' only in-place update is completed_at/status,
-- which are themselves the meaningful timestamp/state — a separate
-- updated_at would be redundant.
create or replace function public.set_study_plans_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists study_plans_set_updated_at on public.study_plans;
create trigger study_plans_set_updated_at
  before update on public.study_plans
  for each row
  execute function public.set_study_plans_updated_at();

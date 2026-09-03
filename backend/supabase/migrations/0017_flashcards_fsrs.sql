-- Sprint 8-21: FSRS Spaced Repetition
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0016 to already be applied.
--
-- What this does:
-- Turns Gemini-generated flashcards from disposable response objects
-- (flashcard-service.js, unchanged this sprint) into persistent, reviewable
-- entities with real FSRS scheduling state, plus an append-only review log
-- — the same "generated content vs. application-owned state" split this
-- app already uses elsewhere (e.g. AI writes note *content*, this app owns
-- persistence/versioning — see migration 0011's header).
--
-- Two tables, matching the FSRS card/review-log split the ts-fsrs library
-- itself uses (see backend/src/services/study/fsrs-scheduler.js):
--
-- `flashcards` — one row per persisted card. Holds the AI-authored content
-- (question/answer/citations, immutable once created) AND the
-- application-owned FSRS scheduling state (due, stability, difficulty,
-- elapsed_days, scheduled_days, learning_steps, reps, lapses, state,
-- last_review) as mutable columns updated in place on every review — this
-- mirrors material_notes' "one row per (user, material), updated in
-- place" pattern rather than study_activity's append-only log, because a
-- card's *current* scheduling state is exactly what the due-queue query
-- needs to read, and there is exactly one current state per card.
--
-- `flashcard_reviews` — one row per review event, append-only, same
-- reasoning/shape as study_activity (migration 0010): a real historical
-- record of what rating a student actually gave and what the scheduler
-- computed as a result, never fabricated, never edited after the fact.
-- Kept as its own table rather than folded into study_activity because
-- its columns (rating, state_after, stability_after, difficulty_after,
-- scheduled_days) are FSRS-specific and don't fit study_activity's
-- existing score/score_total/item_count shape without overloading them.
--
-- Not duplicating source material: `flashcards` references `material_id`
-- only — the source text stays in document_chunks/study_materials, never
-- copied.
--
-- No historical review data is backfilled — every pre-existing
-- (unpersisted, regenerated-on-demand) flashcard has no history to
-- migrate, and none is invented. Cards only start accumulating real
-- FSRS state once persisted through this sprint's /api/flashcards/save
-- endpoint (see flashcard-review-service.js).

create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  material_id uuid not null references public.study_materials (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete cascade,
  question text not null,
  answer text not null,
  citations jsonb not null default '[]'::jsonb,

  -- FSRS scheduling state — application-owned, never trusted from Gemini
  -- output (see flashcard-review-service.js). Column names/semantics
  -- mirror ts-fsrs's Card type exactly so persistence is a direct
  -- read/write with no translation layer to keep in sync.
  due timestamptz not null default now(),
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  state smallint not null default 0 check (state in (0, 1, 2, 3)), -- 0 New, 1 Learning, 2 Review, 3 Relearning (ts-fsrs State enum)
  last_review timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists flashcards_user_id_idx on public.flashcards (user_id);
create index if not exists flashcards_material_id_idx on public.flashcards (material_id);
create index if not exists flashcards_subject_id_idx on public.flashcards (subject_id);
-- Due-queue lookups always filter by user and order by due — this is the
-- one query this table exists to serve quickly.
create index if not exists flashcards_user_due_idx on public.flashcards (user_id, due);

alter table public.flashcards enable row level security;

create policy "Users can view their own flashcards"
  on public.flashcards for select
  using (auth.uid() = user_id);

create policy "Users can insert their own flashcards"
  on public.flashcards for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own flashcards"
  on public.flashcards for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own flashcards"
  on public.flashcards for delete
  using (auth.uid() = user_id);

-- Same "don't trust every caller to remember" reasoning/trigger as
-- migration 0011's material_notes.
create or replace function public.set_flashcards_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists flashcards_set_updated_at on public.flashcards;
create trigger flashcards_set_updated_at
  before update on public.flashcards
  for each row
  execute function public.set_flashcards_updated_at();

create table if not exists public.flashcard_reviews (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.flashcards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating smallint not null check (rating in (1, 2, 3, 4)), -- 1 Again, 2 Hard, 3 Good, 4 Easy (ts-fsrs Rating enum)
  state_before smallint,
  state_after smallint not null,
  due_after timestamptz not null,
  stability_after double precision not null,
  difficulty_after double precision not null,
  elapsed_days integer not null,
  scheduled_days integer not null,
  reviewed_at timestamptz not null default now()
);

create index if not exists flashcard_reviews_card_id_idx on public.flashcard_reviews (card_id);
create index if not exists flashcard_reviews_user_id_idx on public.flashcard_reviews (user_id);
create index if not exists flashcard_reviews_user_reviewed_idx on public.flashcard_reviews (user_id, reviewed_at desc);

alter table public.flashcard_reviews enable row level security;

create policy "Users can view their own flashcard reviews"
  on public.flashcard_reviews for select
  using (auth.uid() = user_id);

create policy "Users can insert their own flashcard reviews"
  on public.flashcard_reviews for insert
  with check (auth.uid() = user_id);

-- No update/delete policy — append-only by design, same as study_activity
-- (migration 0010). A review that happened cannot be un-happened by the
-- client; cascade delete via the card/user FK is the only removal path.

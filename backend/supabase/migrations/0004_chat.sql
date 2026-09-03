-- Sprint 6: AI Chat Foundation
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- against your project. This has NOT been run for you — do not assume it has.
-- Requires migrations 0001-0003 to already be applied (reuses the
-- set_updated_at() function from 0002).
--
-- What this does:
-- 1. `chat_conversations` — one row per conversation. Always tied to a
--    subject (the Sprint 6 flow is "select a subject, then chat").
-- 2. `chat_messages` — one row per message (role: 'user' | 'assistant').
--    No user_id of its own; ownership is enforced by joining back to the
--    parent conversation's user_id, both in RLS and in the service layer.
-- 3. RLS on both tables, scoped to the owning user.
-- 4. Reuses set_updated_at() from migration 0002 for conversations.updated_at.

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_conversations_user_id_idx on public.chat_conversations (user_id);
create index if not exists chat_conversations_subject_id_idx on public.chat_conversations (subject_id);

alter table public.chat_conversations enable row level security;

create policy "Users can view their own conversations"
  on public.chat_conversations for select
  using (auth.uid() = user_id);

create policy "Users can create their own conversations"
  on public.chat_conversations for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own conversations"
  on public.chat_conversations for update
  using (auth.uid() = user_id);

create policy "Users can delete their own conversations"
  on public.chat_conversations for delete
  using (auth.uid() = user_id);

drop trigger if exists set_chat_conversations_updated_at on public.chat_conversations;
create trigger set_chat_conversations_updated_at
  before update on public.chat_conversations
  for each row execute procedure public.set_updated_at();

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_conversation_id_idx on public.chat_messages (conversation_id);

alter table public.chat_messages enable row level security;

-- Messages have no user_id column — ownership is checked via the parent
-- conversation, matching how the service layer scopes queries too.
create policy "Users can view messages in their own conversations"
  on public.chat_messages for select
  using (
    exists (
      select 1 from public.chat_conversations c
      where c.id = chat_messages.conversation_id and c.user_id = auth.uid()
    )
  );

create policy "Users can insert messages into their own conversations"
  on public.chat_messages for insert
  with check (
    exists (
      select 1 from public.chat_conversations c
      where c.id = chat_messages.conversation_id and c.user_id = auth.uid()
    )
  );

create policy "Users can delete messages in their own conversations"
  on public.chat_messages for delete
  using (
    exists (
      select 1 from public.chat_conversations c
      where c.id = chat_messages.conversation_id and c.user_id = auth.uid()
    )
  );

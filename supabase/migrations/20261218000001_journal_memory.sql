-- Night Journal, step 2: search by meaning, the "About you" memory and mistake cards.

create extension if not exists vector with schema extensions;

-- 384 numbers from Supabase's built-in gte-small model. Stays null for private pages.
alter table public.journal_entries add column if not exists embedding extensions.vector(384) null;

create table public.journal_memories (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  kind text not null,
  text text not null,
  source_entry_id uuid null,
  status text not null default 'active',
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint journal_memories_pkey primary key (id),
  constraint journal_memories_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint journal_memories_entry_fkey foreign key (source_entry_id) references public.journal_entries(id) on delete set null,
  constraint journal_memories_kind_check check (kind in ('person', 'goal', 'situation', 'pattern', 'preference')),
  constraint journal_memories_status_check check (status in ('active', 'archived'))
);
create index if not exists journal_memories_user_idx on public.journal_memories (user_id, status, created_at desc);

create table public.journal_mistakes (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  entry_id uuid null,
  original text not null,
  corrected text not null,
  why text not null,
  category text not null default 'other',
  step smallint not null default 0,      -- index into MISTAKE_STEPS = [3, 7, 21] days
  due_on date not null,
  status text not null default 'active',
  last_result text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint journal_mistakes_pkey primary key (id),
  constraint journal_mistakes_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint journal_mistakes_entry_fkey foreign key (entry_id) references public.journal_entries(id) on delete set null,
  constraint journal_mistakes_status_check check (status in ('active', 'retired')),
  constraint journal_mistakes_result_check check (last_result is null or last_result in ('got', 'missed'))
);
create index if not exists journal_mistakes_due_idx on public.journal_mistakes (user_id, status, due_on);

alter table public.journal_memories enable row level security;
create policy "journal_memories: select own" on public.journal_memories for select using (auth.uid() = user_id);
create policy "journal_memories: insert own" on public.journal_memories for insert with check (auth.uid() = user_id);
create policy "journal_memories: update own" on public.journal_memories for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "journal_memories: delete own" on public.journal_memories for delete using (auth.uid() = user_id);

alter table public.journal_mistakes enable row level security;
create policy "journal_mistakes: select own" on public.journal_mistakes for select using (auth.uid() = user_id);
create policy "journal_mistakes: insert own" on public.journal_mistakes for insert with check (auth.uid() = user_id);
create policy "journal_mistakes: update own" on public.journal_mistakes for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "journal_mistakes: delete own" on public.journal_mistakes for delete using (auth.uid() = user_id);

-- Search by meaning over the user's own pages that aren't private.
-- No vector index: one person's pages are few. Add an HNSW index only past ~10k pages.
create or replace function public.match_journal_entries(
  query_embedding extensions.vector(384),
  match_count integer default 5,
  exclude_id uuid default null
)
returns table (id uuid, journal_date date, summary text, body text, mood smallint, feeling text, similarity double precision)
language sql stable security invoker
set search_path = public, extensions
as $$
  select e.id, e.journal_date, e.summary, e.body, e.mood, e.feeling,
         1 - (e.embedding <=> query_embedding) as similarity
  from public.journal_entries e
  where e.user_id = auth.uid()
    and e.is_private = false
    and e.embedding is not null
    and (exclude_id is null or e.id <> exclude_id)
  order by e.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 10);
$$;

grant execute on function public.match_journal_entries(extensions.vector, integer, uuid) to authenticated;

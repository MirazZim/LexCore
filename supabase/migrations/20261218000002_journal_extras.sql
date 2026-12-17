-- Night Journal, step 3: weekly and monthly recaps, and unsent letters.

create table public.journal_recaps (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  kind text not null,
  period_start date not null,
  period_end date not null,
  content jsonb not null,
  seen_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  constraint journal_recaps_pkey primary key (id),
  constraint journal_recaps_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint journal_recaps_kind_check check (kind in ('week', 'month')),
  constraint journal_recaps_unique unique (user_id, kind, period_start)
);

-- Letters are never sent to any AI.
create table public.journal_letters (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  to_name text null,
  body text not null,
  created_at timestamp with time zone not null default now(),
  constraint journal_letters_pkey primary key (id),
  constraint journal_letters_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

alter table public.journal_recaps enable row level security;
create policy "journal_recaps: select own" on public.journal_recaps for select using (auth.uid() = user_id);
create policy "journal_recaps: insert own" on public.journal_recaps for insert with check (auth.uid() = user_id);
create policy "journal_recaps: update own" on public.journal_recaps for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "journal_recaps: delete own" on public.journal_recaps for delete using (auth.uid() = user_id);

alter table public.journal_letters enable row level security;
create policy "journal_letters: select own" on public.journal_letters for select using (auth.uid() = user_id);
create policy "journal_letters: insert own" on public.journal_letters for insert with check (auth.uid() = user_id);
create policy "journal_letters: update own" on public.journal_letters for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "journal_letters: delete own" on public.journal_letters for delete using (auth.uid() = user_id);

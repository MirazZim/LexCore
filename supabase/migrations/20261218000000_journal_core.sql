-- Night Journal, step 1: settings, nightly pages and parked worries.
-- Every table is private to its owner (row level security, own rows only).

create table public.journal_settings (
  user_id uuid not null,
  bedtime text not null default '23:00',           -- 'HH:MM' local time, 18:00–03:00
  opens_before_min integer not null default 60,     -- how long before bedtime tonight's page opens
  if_then_plan text null,                           -- "After I brush my teeth, I open my journal."
  sound_on boolean not null default false,
  -- Step 3: writing-skill path
  skill_index integer not null default 0,           -- 0–11
  skill_cycle integer not null default 1,           -- 1 = first pass, 2 = harder
  skill_week_start date null,
  skill_repeated boolean not null default false,
  -- Step 3: Deep Write series
  deep_topic text null,
  deep_started_on date null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint journal_settings_pkey primary key (user_id),
  constraint journal_settings_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table public.journal_entries (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  journal_date date not null,                       -- the night this page belongs to (day flips at 04:00)
  kind text not null default 'night',
  mood smallint null,
  feeling text null,
  question text null,                               -- the question shown while writing (null = wrote freely)
  body text not null default '',
  good_things jsonb not null default '[]',          -- [{ "text": "...", "why": "..." }]
  gratitude_style text null,
  tomorrow_plan jsonb not null default '[]',        -- [{ "text": "...", "done": true | false | null }]
  words_offered text[] not null default '{}',
  is_private boolean not null default false,
  word_count integer not null default 0,
  text_stats jsonb null,
  started_at timestamp with time zone null,
  finished_at timestamp with time zone null,
  -- Night AI results
  ai_status text not null default 'none',
  ai_reply text null,
  sleep_on text null,
  sleep_on_answer text null,
  summary text null,
  themes text[] not null default '{}',
  next_question text null,
  rumination boolean not null default false,
  safety text not null default 'none',
  connection jsonb null,                            -- { "date": "YYYY-MM-DD", "note": "..." }
  -- Morning coach (Step 2)
  coach_status text not null default 'none',
  coach jsonb null,
  coach_seen_at timestamp with time zone null,
  -- Step 3
  skill_key text null,
  deep_night smallint null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint journal_entries_pkey primary key (id),
  constraint journal_entries_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint journal_entries_user_date_key unique (user_id, journal_date),
  constraint journal_entries_kind_check check (kind in ('night', 'short', 'deep')),
  constraint journal_entries_mood_check check (mood is null or mood between 1 and 5),
  constraint journal_entries_ai_status_check check (ai_status in ('none', 'pending', 'done', 'failed', 'skipped')),
  constraint journal_entries_coach_status_check check (coach_status in ('none', 'pending', 'done', 'failed', 'skipped')),
  constraint journal_entries_safety_check check (safety in ('none', 'concern', 'crisis'))
);

create table public.journal_worries (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  entry_id uuid null,
  text text not null,
  about_date date null,          -- Step 2: the day the feared thing happens
  predicted smallint null,       -- Step 2: how bad they expect it to be, 1–10
  actual smallint null,          -- Step 2: how bad it really was, 1–10
  status text not null default 'open',
  checked_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  constraint journal_worries_pkey primary key (id),
  constraint journal_worries_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint journal_worries_entry_id_fkey foreign key (entry_id) references public.journal_entries(id) on delete set null,
  constraint journal_worries_status_check check (status in ('open', 'checked', 'dropped')),
  constraint journal_worries_predicted_check check (predicted is null or predicted between 1 and 10),
  constraint journal_worries_actual_check check (actual is null or actual between 1 and 10)
);

create index if not exists journal_worries_user_status_idx on public.journal_worries (user_id, status, about_date);

alter table public.journal_settings enable row level security;
create policy "journal_settings: select own" on public.journal_settings for select using (auth.uid() = user_id);
create policy "journal_settings: insert own" on public.journal_settings for insert with check (auth.uid() = user_id);
create policy "journal_settings: update own" on public.journal_settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "journal_settings: delete own" on public.journal_settings for delete using (auth.uid() = user_id);

alter table public.journal_entries enable row level security;
create policy "journal_entries: select own" on public.journal_entries for select using (auth.uid() = user_id);
create policy "journal_entries: insert own" on public.journal_entries for insert with check (auth.uid() = user_id);
create policy "journal_entries: update own" on public.journal_entries for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "journal_entries: delete own" on public.journal_entries for delete using (auth.uid() = user_id);

alter table public.journal_worries enable row level security;
create policy "journal_worries: select own" on public.journal_worries for select using (auth.uid() = user_id);
create policy "journal_worries: insert own" on public.journal_worries for insert with check (auth.uid() = user_id);
create policy "journal_worries: update own" on public.journal_worries for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "journal_worries: delete own" on public.journal_worries for delete using (auth.uid() = user_id);

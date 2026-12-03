-- use_cases: AI-written "where can I use this word?" ideas, shown beside the
-- memory hook in review. Saved once per word so it opens instantly next time;
-- the learner can ask for fresh ideas, which overwrite it.
-- Shape: { "uses": [{ "situation", "register", "example" }], "avoid": [{ "situation", "why" }] }

alter table public.words add column if not exists use_cases jsonb null;

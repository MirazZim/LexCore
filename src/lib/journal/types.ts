// Shapes of the Night Journal tables and AI results (see docs/NIGHT_JOURNAL_PLAN.md §6.6).

export type EntryKind = 'night' | 'short' | 'deep';
export type AiStatus = 'none' | 'pending' | 'done' | 'failed' | 'skipped';
export type Safety = 'none' | 'concern' | 'crisis';
export type MemoryKind = 'person' | 'goal' | 'situation' | 'pattern' | 'preference';

export interface PlanItem { text: string; done: boolean | null }
export interface GoodThing { text: string; why?: string }
export interface TextStats {
  words: number;
  uniqueWords: number;
  uniqueRatio: number;
  sentences: number;
  avgSentenceLen: number;
  sentenceLenSpread: number;
  insightWords: number;
}

export interface JournalSettings {
  user_id: string;
  bedtime: string;
  opens_before_min: number;
  if_then_plan: string | null;
  sound_on: boolean;
  skill_index: number;
  skill_cycle: number;
  skill_week_start: string | null;
  skill_repeated: boolean;
  deep_topic: string | null;
  deep_started_on: string | null;
  updated_at: string;
}

export interface CoachNote {
  did_well: string;
  fix: { original: string; corrected: string; why: string; category: string } | null;
  upgrade: { original: string; better: string; why: string } | null;
  words_used: { word: string; word_id: string; correct: boolean; note: string }[];
  bracket_words: { original: string; english: string; definition: string; example: string }[];
  error_count: number;
  skill_check: { skill_key: string; applied: boolean; note: string } | null;
}

export interface JournalEntry {
  id: string;
  user_id: string;
  journal_date: string;
  kind: EntryKind;
  mood: number | null;
  feeling: string | null;
  question: string | null;
  body: string;
  good_things: GoodThing[];
  gratitude_style: string | null;
  tomorrow_plan: PlanItem[];
  words_offered: string[];
  is_private: boolean;
  word_count: number;
  text_stats: TextStats | null;
  started_at: string | null;
  finished_at: string | null;
  ai_status: AiStatus;
  ai_reply: string | null;
  sleep_on: string | null;
  sleep_on_answer: string | null;
  summary: string | null;
  themes: string[];
  next_question: string | null;
  rumination: boolean;
  safety: Safety;
  connection: { date: string; note: string } | null;
  coach_status: AiStatus;
  coach: CoachNote | null;
  coach_seen_at: string | null;
  skill_key: string | null;
  deep_night: number | null;
  created_at: string;
  updated_at: string;
}

export interface ReplyResult {
  status: 'done' | 'skipped' | 'failed';
  reply?: string;
  sleep_on?: string | null;
  safety?: Safety;
  connection?: { date: string; note: string } | null;
}

export interface JournalWorry {
  id: string;
  entry_id: string | null;
  text: string;
  about_date: string | null;
  predicted: number | null;
  actual: number | null;
  status: 'open' | 'checked' | 'dropped';
  checked_at: string | null;
  created_at: string;
}

export interface CoachResult { status: 'done' | 'pending' | 'skipped' | 'failed'; coach?: CoachNote }

export interface AskResult { answer: string; found: boolean; sources: { entry_id: string; date: string; quote: string }[] }

export interface JournalMemory {
  id: string;
  kind: MemoryKind;
  text: string;
  status: 'active' | 'archived';
  source_entry_id: string | null;
  created_at: string;
}

export interface JournalMistake {
  id: string;
  entry_id: string | null;
  original: string;
  corrected: string;
  why: string;
  category: string;
  step: number;
  due_on: string;
  status: 'active' | 'retired';
  last_result: 'got' | 'missed' | null;
}

export interface Recap {
  headline: string;
  story: string;
  themes: { tag: string; count: number }[];
  wins: string[];
  best_sentence: { date: string; text: string } | null;
  writing_note: string;
  letter: string | null;
}

export interface JournalRecap {
  id: string;
  kind: 'week' | 'month';
  period_start: string;
  period_end: string;
  content: Recap;
  seen_at: string | null;
}

export interface JournalLetter { id: string; to_name: string | null; body: string; created_at: string }

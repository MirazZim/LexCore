import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { JournalEntry, JournalLetter, JournalMemory, JournalMistake, JournalRecap, JournalSettings, JournalWorry, PlanItem } from '@/lib/journal/types';
import type { GrowthEntry } from '@/lib/journal/growth';

// Night Journal data. Every table is own-rows-only (row level security).

export const JOURNAL_DEFAULTS = {
  bedtime: '23:00',
  opens_before_min: 60,
  if_then_plan: null as string | null,
  sound_on: false,
};

/** Settings, or null when the user hasn't set the journal up yet. */
export function useJournalSettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_settings', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<JournalSettings | null> => {
      const { data, error } = await supabase
        .from('journal_settings').select('*').eq('user_id', user!.id).maybeSingle();
      if (error) throw error;
      return (data as JournalSettings) ?? null;
    },
  });
}

export function useSaveJournalSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (s: Partial<Omit<JournalSettings, 'user_id' | 'updated_at'>>) => {
      const { error } = await supabase
        .from('journal_settings')
        .upsert({ user_id: user!.id, ...s, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_settings'] }),
  });
}

/** Every night with a page, plus the words offered — light enough to load everywhere. */
export function useJournalDates() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_dates', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('journal_entries').select('journal_date, words_offered')
        .eq('user_id', user!.id).order('journal_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as { journal_date: string; words_offered: string[] }[];
    },
  });
}

export type EntrySummary = Pick<JournalEntry,
  'id' | 'journal_date' | 'kind' | 'mood' | 'feeling' | 'summary' | 'body' | 'word_count' | 'is_private' | 'ai_status'>;

export function useJournalEntries() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_entries', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('journal_entries')
        .select('id, journal_date, kind, mood, feeling, summary, body, word_count, is_private, ai_status')
        .eq('user_id', user!.id).order('journal_date', { ascending: false }).limit(400);
      if (error) throw error;
      return (data ?? []) as EntrySummary[];
    },
  });
}

/** The page for one night (or null). Refetches while the AI reply is still being written. */
export function useJournalEntry(journalDate: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_entry', user?.id, journalDate],
    enabled: !!user && !!journalDate,
    queryFn: async (): Promise<JournalEntry | null> => {
      const { data, error } = await supabase
        .from('journal_entries').select('*')
        .eq('user_id', user!.id).eq('journal_date', journalDate!).maybeSingle();
      if (error) throw error;
      return (data as JournalEntry) ?? null;
    },
    refetchInterval: q => (q.state.data?.ai_status === 'pending' ? 8000 : false),
  });
}

export function useJournalEntryById(id: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_entry_id', user?.id, id],
    enabled: !!user && !!id,
    queryFn: async (): Promise<JournalEntry | null> => {
      const { data, error } = await supabase.from('journal_entries').select('*').eq('id', id!).maybeSingle();
      if (error) throw error;
      return (data as JournalEntry) ?? null;
    },
  });
}

/** The newest page before tonight (for yesterday's plan check). */
export function useLastNightEntry(today: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_last_entry', user?.id, today],
    enabled: !!user,
    queryFn: async (): Promise<JournalEntry | null> => {
      const { data, error } = await supabase
        .from('journal_entries').select('*')
        .eq('user_id', user!.id).lt('journal_date', today)
        .order('journal_date', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return (data as JournalEntry) ?? null;
    },
  });
}

function invalidateAll(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of ['journal_dates', 'journal_entries', 'journal_entry', 'journal_entry_id', 'journal_last_entry', 'journal_growth']) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}

export type NewEntry = Omit<JournalEntry,
  'id' | 'user_id' | 'created_at' | 'updated_at' | 'ai_reply' | 'sleep_on' | 'sleep_on_answer' | 'summary' | 'themes'
  | 'next_question' | 'rumination' | 'safety' | 'connection' | 'coach' | 'coach_seen_at'>;

/** A parked worry; about_date/predicted are set when it's about something coming up. */
export interface NewWorry { text: string; about_date?: string | null; predicted?: number | null }

export function useSaveNightEntry() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { entry: NewEntry; worries: NewWorry[] }) => {
      const { data, error } = await supabase
        .from('journal_entries')
        .upsert(
          { user_id: user!.id, ...payload.entry, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,journal_date' },
        )
        .select('id, journal_date').single();
      if (error) throw error;
      const saved = data as { id: string; journal_date: string };
      const worries = payload.worries.filter(w => w.text.trim());
      if (worries.length > 0) {
        const { error: wErr } = await supabase.from('journal_worries').insert(worries.map(w => ({
          user_id: user!.id,
          entry_id: saved.id,
          text: w.text.trim(),
          about_date: w.about_date ?? null,
          predicted: w.about_date ? w.predicted ?? null : null,
        })));
        // The page is already safe; a lost worry isn't worth failing the save
        if (wErr) console.warn('[journal] could not save worries', wErr);
      }
      return saved;
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

export function useUpdateEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (u: { id: string; fields: Partial<Pick<JournalEntry, 'tomorrow_plan' | 'sleep_on_answer' | 'coach_seen_at'>> & { tomorrow_plan?: PlanItem[] } }) => {
      const { error } = await supabase.from('journal_entries')
        .update({ ...u.fields, updated_at: new Date().toISOString() }).eq('id', u.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

export function useDeleteEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('journal_entries').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

/** Deletes every journal row this user owns, then the settings. */
export function useDeleteWholeJournal() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      for (const table of ['journal_worries', 'journal_mistakes', 'journal_memories', 'journal_recaps', 'journal_letters', 'journal_entries', 'journal_settings']) {
        const { error } = await supabase.from(table).delete().eq('user_id', user!.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      invalidateAll(queryClient);
      queryClient.invalidateQueries({ queryKey: ['journal_settings'] });
    },
  });
}

// --- Step 2: memory, worries, mistake cards ------------------------------------------

export function useJournalMemories() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_memories', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_memories')
        .select('id, kind, text, status, source_entry_id, created_at')
        .eq('user_id', user!.id).eq('status', 'active').order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as JournalMemory[];
    },
  });
}

export function useUpdateMemory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (u: { id: string; text?: string; archive?: boolean }) => {
      const fields: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (u.text !== undefined) fields.text = u.text.trim().slice(0, 200);
      if (u.archive) fields.status = 'archived';
      const { error } = await supabase.from('journal_memories').update(fields).eq('id', u.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_memories'] }),
  });
}

/** Deletes everything the journal remembers about the user. */
export function useForgetAllMemories() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('journal_memories').delete().eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_memories'] }),
  });
}

export function useJournalWorries() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_worries', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_worries')
        .select('id, entry_id, text, about_date, predicted, actual, status, checked_at, created_at')
        .eq('user_id', user!.id).order('created_at', { ascending: false }).limit(300);
      if (error) throw error;
      return (data ?? []) as JournalWorry[];
    },
  });
}

export function useCheckWorry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (u: { id: string; actual: number | null }) => {
      const { error } = await supabase.from('journal_worries').update(
        u.actual === null
          ? { status: 'dropped', checked_at: new Date().toISOString() }
          : { status: 'checked', actual: u.actual, checked_at: new Date().toISOString() },
      ).eq('id', u.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_worries'] }),
  });
}

export function useDueMistakes(today: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_mistakes', user?.id, today],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_mistakes')
        .select('id, entry_id, original, corrected, why, category, step, due_on, status, last_result')
        .eq('user_id', user!.id).eq('status', 'active').lte('due_on', today)
        .order('due_on', { ascending: true }).limit(3);
      if (error) throw error;
      return (data ?? []) as JournalMistake[];
    },
  });
}

export function useReviewMistake() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (u: { id: string; step: number; due_on: string; status: 'active' | 'retired'; result: 'got' | 'missed' }) => {
      const { error } = await supabase.from('journal_mistakes').update({
        step: u.step, due_on: u.due_on, status: u.status, last_result: u.result, updated_at: new Date().toISOString(),
      }).eq('id', u.id);
      if (error) throw error;
    },
    // The open morning note keeps its own list; refresh it next time
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_mistakes'], refetchType: 'none' }),
  });
}

export function useSaveCoachSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('journal_entries')
        .update({ coach_seen_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['journal_last_entry'] });
      queryClient.invalidateQueries({ queryKey: ['journal_entry'] });
    },
  });
}

// --- Step 3: growth, recaps, letters ----------------------------------------------------

/** Everything the growth page, patterns, echoes and the skill path need, in one query. */
export function useGrowthEntries() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_growth', user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_entries')
        .select('id, journal_date, kind, mood, feeling, summary, body, word_count, text_stats, themes, tomorrow_plan, is_private, skill_key, coach, deep_night')
        .eq('user_id', user!.id).order('journal_date', { ascending: true }).limit(1000);
      if (error) throw error;
      return (data ?? []) as GrowthEntry[];
    },
  });
}

export function useJournalRecaps() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_recaps', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_recaps')
        .select('id, kind, period_start, period_end, content, seen_at')
        .eq('user_id', user!.id).order('period_start', { ascending: false }).limit(60);
      if (error) throw error;
      return (data ?? []) as JournalRecap[];
    },
  });
}

export function useMarkRecapSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('journal_recaps').update({ seen_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_recaps'] }),
  });
}

export function useJournalLetters() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal_letters', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_letters')
        .select('id, to_name, body, created_at').eq('user_id', user!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as JournalLetter[];
    },
  });
}

export function useSaveLetter() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (l: { to_name: string | null; body: string }) => {
      const { error } = await supabase.from('journal_letters').insert({ user_id: user!.id, ...l });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_letters'] }),
  });
}

export function useDeleteLetter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('journal_letters').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journal_letters'] }),
  });
}

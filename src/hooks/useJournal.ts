import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { JournalEntry, JournalSettings, PlanItem } from '@/lib/journal/types';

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
    mutationFn: async (s: Partial<Pick<JournalSettings, 'bedtime' | 'opens_before_min' | 'if_then_plan' | 'sound_on'>>) => {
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
  for (const key of ['journal_dates', 'journal_entries', 'journal_entry', 'journal_entry_id', 'journal_last_entry']) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}

export type NewEntry = Omit<JournalEntry,
  'id' | 'user_id' | 'created_at' | 'updated_at' | 'ai_reply' | 'sleep_on' | 'sleep_on_answer' | 'summary' | 'themes'
  | 'next_question' | 'rumination' | 'safety' | 'connection' | 'coach' | 'coach_seen_at' | 'skill_key' | 'deep_night'>;

export function useSaveNightEntry() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { entry: NewEntry; worries: string[] }) => {
      const { data, error } = await supabase
        .from('journal_entries')
        .upsert(
          { user_id: user!.id, ...payload.entry, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,journal_date' },
        )
        .select().single();
      if (error) throw error;
      const saved = data as JournalEntry;
      const worries = payload.worries.map(w => w.trim()).filter(Boolean);
      if (worries.length > 0) {
        const { error: wErr } = await supabase.from('journal_worries')
          .insert(worries.map(text => ({ user_id: user!.id, entry_id: saved.id, text })));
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
      for (const table of ['journal_worries', 'journal_entries', 'journal_settings']) {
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

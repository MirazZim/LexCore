import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { explainHabits, type HabitLesson } from '@/lib/llm';

// Notes are merged into the profile every this-many notes; must match
// COMPACT_EVERY in supabase/functions/llm-proxy/memory.ts.
export const NOTES_PER_MERGE = 10;

export interface LearnerNote {
  id: string;
  source: 'sentence' | 'writing' | 'journal';
  word: string | null;
  note: string;
  compacted: boolean;
  created_at: string;
}

export interface LearnerMemory {
  summary: string | null;
  summaryUpdatedAt: string | null;
  recentNotes: LearnerNote[];
  // Notes waiting to be merged into the summary
  pendingCount: number;
}

/** What the AI coach has written down about the learner (see llm-proxy/db.ts). */
export function useLearnerMemory() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['learner_memory', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<LearnerMemory> => {
      const [profile, notes, pending] = await Promise.all([
        supabase.from('learner_profiles').select('summary, updated_at').eq('user_id', user!.id).maybeSingle(),
        supabase.from('learner_notes').select('id, source, word, note, compacted, created_at')
          .eq('user_id', user!.id).order('created_at', { ascending: false }).limit(6),
        supabase.from('learner_notes').select('id', { count: 'exact', head: true })
          .eq('user_id', user!.id).eq('compacted', false),
      ]);
      if (profile.error) throw profile.error;
      if (notes.error) throw notes.error;
      if (pending.error) throw pending.error;
      return {
        summary: profile.data?.summary ?? null,
        summaryUpdatedAt: profile.data?.updated_at ?? null,
        recentNotes: (notes.data ?? []) as LearnerNote[],
        pendingCount: pending.count ?? 0,
      };
    },
  });
}

// v2: lessons mark their key phrase with **…**; older cached lessons don't
const LESSONS_CACHE = 'lexcore.habitLessons.v2';

/** The coach's notes rewritten as easy mini-lessons. Only re-asks the AI when
 *  the notes change; the last answer is kept in localStorage between visits. */
export function useHabitLessons(habits: string[]) {
  const key = habits.join('\n');
  return useQuery({
    queryKey: ['habit_lessons', key],
    enabled: habits.length > 0,
    staleTime: Infinity,
    queryFn: async (): Promise<HabitLesson[]> => {
      try {
        const cached = JSON.parse(localStorage.getItem(LESSONS_CACHE) ?? 'null');
        if (cached?.key === key && Array.isArray(cached.lessons)) return cached.lessons;
      } catch { /* no cache */ }
      const lessons = await explainHabits(habits);
      try { localStorage.setItem(LESSONS_CACHE, JSON.stringify({ key, lessons })); } catch { /* storage full or blocked */ }
      return lessons;
    },
  });
}

/** Forgets everything the coach knows: every note and the merged profile. */
export function useClearLearnerMemory() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const [notes, profile] = await Promise.all([
        supabase.from('learner_notes').delete().eq('user_id', user!.id),
        supabase.from('learner_profiles').delete().eq('user_id', user!.id),
      ]);
      if (notes.error) throw notes.error;
      if (profile.error) throw profile.error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['learner_memory'] });
    },
  });
}

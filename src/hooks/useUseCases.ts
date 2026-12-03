import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { generateUseCases } from '@/lib/llm';
import type { Word, WordUseCases } from '@/lib/types';

const VERSION = 5;

const isValid = (v: unknown): v is WordUseCases =>
  !!v && typeof v === 'object' && (v as WordUseCases).v === VERSION &&
  Array.isArray((v as WordUseCases).uses) && (v as WordUseCases).uses.length > 0 &&
  Array.isArray((v as WordUseCases).movie) && (v as WordUseCases).movie.length > 0;

// Shared across the whole visit, so a prefetch started during Battle is the
// same request the memory hook page later waits on (never asked twice).
const ready = new Map<string, WordUseCases>();
const inflight = new Map<string, Promise<WordUseCases | null>>();

async function createAndSave(word: Word, exclude: string[]): Promise<WordUseCases> {
  // The hook line (before the example) — the mind movie acts it out
  const hook = (word.emotion_anchor ?? '').split(/\r?\n/)[0].trim();
  const next = await generateUseCases(word.word, word.definition, exclude, hook);
  ready.set(word.id, next);
  // Save so it opens instantly next time; a failed save only costs a regenerate later.
  const { error } = await supabase.from('words').update({ use_cases: next }).eq('id', word.id);
  if (error) console.warn('[use-cases] save failed', error);
  return next;
}

function cached(word: Word): WordUseCases | null {
  return ready.get(word.id) ?? (isValid(word.use_cases) ? word.use_cases : null);
}

/**
 * Start writing a word's ideas in the background (no-op if they're saved or
 * already on the way). Call it as soon as the word comes up in a review.
 */
export function prefetchUseCases(word: Word): Promise<WordUseCases | null> {
  const have = cached(word);
  if (have) return Promise.resolve(have);
  let pending = inflight.get(word.id);
  if (!pending) {
    pending = createAndSave(word, [])
      .catch(e => {
        console.warn('[use-cases] generate failed', e);
        return null;
      })
      .finally(() => inflight.delete(word.id));
    inflight.set(word.id, pending);
  }
  return pending;
}

/** The word's ideas for the memory hook page; `load(true)` swaps in fresh scenes. */
export function useUseCases(word: Word) {
  const [data, setData] = useState<WordUseCases | null>(() => cached(word));
  const [loading, setLoading] = useState(() => !cached(word));
  const [error, setError] = useState(false);

  useEffect(() => {
    if (data) return;
    let live = true;
    setLoading(true);
    prefetchUseCases(word).then(d => {
      if (!live) return;
      if (d) setData(d);
      else setError(true);
      setLoading(false);
    });
    return () => { live = false; };
    // Once per word: a failed attempt is retried from the "Try again" button
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);

  const load = useCallback(async (fresh: boolean) => {
    setLoading(true);
    setError(false);
    try {
      const next = fresh && data
        ? await createAndSave(word, data.uses.map(u => u.scene))
        : await prefetchUseCases(word);
      if (!next) throw new Error('no ideas');
      setData(next);
    } catch (e) {
      console.warn('[use-cases] generate failed', e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [data, word]);

  return { data, loading, error, load };
}

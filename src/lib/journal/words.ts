// Tonight's 2–3 library words to try in the journal. Pure.
// First choice: words reviewed in the last 24 hours (the same pool as Sleep
// Prep), so the journal is a second, real-life use of today's words.

import type { Word, WordStats } from '@/lib/types';

export function pickTonightsWords(
  words: Word[],
  stats: WordStats[],
  recentlyOffered: string[],
  now: Date,
  count = 3,
): Word[] {
  const byId = new Map(words.map(w => [w.id, w]));
  const skip = new Set(recentlyOffered.map(w => w.toLowerCase()));
  const started = stats.filter(s => s.state !== 0 && byId.has(s.word_id));
  const dayAgo = now.getTime() - 86400000;

  const poolA = started
    .filter(s => s.last_reviewed_at && new Date(s.last_reviewed_at).getTime() >= dayAgo)
    .sort((a, b) => (b.lapses - a.lapses) || (new Date(b.last_reviewed_at!).getTime() - new Date(a.last_reviewed_at!).getTime()));
  const poolB = started.filter(s => new Date(s.next_review_at).getTime() <= now.getTime());
  const startedIds = new Set(started.map(s => s.word_id));
  const poolC = words.filter(w => startedIds.has(w.id)); // words are newest first

  const out: Word[] = [];
  const seen = new Set<string>();
  const take = (w: Word | undefined) => {
    if (!w || out.length >= count || seen.has(w.id) || skip.has(w.word.toLowerCase())) return;
    seen.add(w.id);
    out.push(w);
  };
  poolA.forEach(s => take(byId.get(s.word_id)));
  poolB.forEach(s => take(byId.get(s.word_id)));
  poolC.forEach(take);
  return out;
}

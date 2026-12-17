// Database side of the Night Journal. Runs with the user's own token, so row
// level security limits every query to their rows.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import type { PageLine, ParsedReply } from './journal.ts'

export interface EntryRow {
  id: string
  user_id: string
  journal_date: string
  kind: 'night' | 'short' | 'deep'
  mood: number | null
  feeling: string | null
  question: string | null
  body: string
  good_things: { text: string; why?: string }[] | null
  tomorrow_plan: { text: string; done: boolean | null }[] | null
  is_private: boolean
  word_count: number
  ai_status: string
  ai_reply: string | null
  sleep_on: string | null
  safety: 'none' | 'concern' | 'crisis'
  connection: { date: string; note: string } | null
  coach_status: string
  coach: unknown
  updated_at: string
  skill_key: string | null
}

// Everything except the embedding (384 numbers nobody here needs to read back)
const ENTRY_COLUMNS = 'id, user_id, journal_date, kind, mood, feeling, question, body, good_things, tomorrow_plan, is_private, word_count, ai_status, ai_reply, sleep_on, safety, connection, coach_status, coach, updated_at, skill_key'

export async function loadEntry(db: SupabaseClient, id: string): Promise<EntryRow | null> {
  const { data, error } = await db.from('journal_entries').select(ENTRY_COLUMNS).eq('id', id).maybeSingle()
  if (error) {
    console.warn('[llm-proxy] journal: could not load entry', error)
    return null
  }
  return data as EntryRow | null
}

/** The newest earlier pages that the AI may read, newest first. */
export async function loadRecentPages(db: SupabaseClient, userId: string, beforeDate: string, n: number) {
  const { data, error } = await db.from('journal_entries')
    .select('journal_date, mood, feeling, summary, tomorrow_plan')
    .eq('user_id', userId)
    .eq('is_private', false)
    .lt('journal_date', beforeDate)
    .order('journal_date', { ascending: false })
    .limit(n)
  if (error) {
    console.warn('[llm-proxy] journal: recent pages unavailable', error)
    return []
  }
  return (data ?? []) as {
    journal_date: string; mood: number | null; feeling: string | null; summary: string | null
    tomorrow_plan: { text: string; done: boolean | null }[] | null
  }[]
}

export function toPageLine(p: { journal_date: string; mood: number | null; feeling: string | null; summary: string | null }): PageLine {
  return { date: p.journal_date, mood: p.mood, feeling: p.feeling, summary: p.summary }
}

export async function loadWorryTexts(db: SupabaseClient, entryId: string): Promise<string[]> {
  const { data } = await db.from('journal_worries').select('text').eq('entry_id', entryId)
  return ((data ?? []) as { text: string }[]).map(w => w.text)
}

export async function setEntry(db: SupabaseClient, id: string, fields: Record<string, unknown>) {
  const { error } = await db.from('journal_entries')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) console.warn('[llm-proxy] journal: could not update entry', error)
}

/** Coach runs only on ordinary pages with enough writing and no distress. */
export function coachStatusFor(entry: EntryRow, safety: string): 'none' | 'skipped' {
  return safety !== 'none' || entry.word_count < 40 || entry.kind === 'deep' ? 'skipped' : 'none'
}

export async function saveReply(db: SupabaseClient, entry: EntryRow, r: ParsedReply) {
  await setEntry(db, entry.id, {
    ai_status: 'done',
    ai_reply: r.reply,
    sleep_on: r.sleep_on,
    summary: r.summary || null,
    themes: r.themes,
    next_question: r.next_question,
    rumination: r.rumination,
    safety: r.safety,
    connection: r.connection,
    // The coach starts right after this (in the background)
    coach_status: coachStatusFor(entry, r.safety) === 'none' ? 'pending' : 'skipped',
  })
}

// --- Step 2: meaning search, memory, coach -----------------------------------------

// gte-small runs inside the Supabase Edge Runtime: no Gemini quota, and the
// text never leaves Supabase.
type EmbedSession = { run(input: string, opts: { mean_pool: boolean; normalize: boolean }): Promise<unknown> }
declare const Supabase: { ai: { Session: new (model: string) => EmbedSession } } | undefined
let session: EmbedSession | null = null

export async function embed(text: string): Promise<number[] | null> {
  try {
    if (typeof Supabase === 'undefined' || !text.trim()) return null
    session ??= new Supabase.ai.Session('gte-small')
    const out = await session.run(text.slice(0, 2000), { mean_pool: true, normalize: true })
    const vec = Array.from(out as ArrayLike<number>)
    return vec.length ? vec : null
  } catch (e) {
    console.warn('[llm-proxy] journal: embedding failed', e)
    return null // search is a bonus: never fail the reply because of it
  }
}

export interface MatchRow { id: string; journal_date: string; summary: string | null; body: string; mood: number | null; feeling: string | null; similarity: number }

export async function matchEntries(db: SupabaseClient, vec: number[], k: number, excludeId: string | null): Promise<MatchRow[]> {
  const { data, error } = await db.rpc('match_journal_entries', {
    query_embedding: JSON.stringify(vec),
    match_count: k,
    exclude_id: excludeId,
  })
  if (error) {
    console.warn('[llm-proxy] journal: search failed', error)
    return []
  }
  return (data ?? []) as MatchRow[]
}

export async function storeEmbedding(db: SupabaseClient, id: string, vec: number[]) {
  const { error } = await db.from('journal_entries').update({ embedding: JSON.stringify(vec) }).eq('id', id)
  if (error) console.warn('[llm-proxy] journal: could not store embedding', error)
}

/** Give older pages (written before search existed) their meaning tags, a few at a time. */
export async function backfillEmbeddings(db: SupabaseClient, userId: string, limit = 3) {
  const { data } = await db.from('journal_entries')
    .select('id, body')
    .eq('user_id', userId).eq('is_private', false).is('embedding', null)
    .order('journal_date', { ascending: false }).limit(limit)
  for (const row of (data ?? []) as { id: string; body: string }[]) {
    const vec = await embed(row.body)
    if (vec) await storeEmbedding(db, row.id, vec)
  }
}

export async function loadMemories(db: SupabaseClient, userId: string, limit = 40) {
  const { data, error } = await db.from('journal_memories')
    .select('id, kind, text')
    .eq('user_id', userId).eq('status', 'active')
    .order('created_at', { ascending: false }).limit(limit)
  if (error) {
    console.warn('[llm-proxy] journal: memories unavailable', error)
    return []
  }
  return (data ?? []) as { id: string; kind: string; text: string }[]
}

export async function applyMemoryUpdates(
  db: SupabaseClient, userId: string, entryId: string,
  add: { kind: string; text: string }[], archiveIds: string[],
) {
  const now = new Date().toISOString()
  if (add.length) {
    const { error } = await db.from('journal_memories')
      .insert(add.map(m => ({ user_id: userId, kind: m.kind, text: m.text, source_entry_id: entryId })))
    if (error) console.warn('[llm-proxy] journal: could not add memories', error)
  }
  if (archiveIds.length) {
    const { error } = await db.from('journal_memories')
      .update({ status: 'archived', updated_at: now }).in('id', archiveIds)
    if (error) console.warn('[llm-proxy] journal: could not archive memories', error)
  }
}

export async function countActiveMemories(db: SupabaseClient, userId: string): Promise<number> {
  const { count } = await db.from('journal_memories')
    .select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'active')
  return count ?? 0
}

export async function loadAllActiveMemories(db: SupabaseClient, userId: string) {
  const { data } = await db.from('journal_memories')
    .select('id, kind, text').eq('user_id', userId).eq('status', 'active')
    .order('created_at', { ascending: true }).limit(200)
  return (data ?? []) as { id: string; kind: string; text: string }[]
}

/** Swap the active memories for the tidied list. */
export async function replaceMemories(db: SupabaseClient, userId: string, oldIds: string[], items: { kind: string; text: string }[]) {
  const { error } = await db.from('journal_memories')
    .insert(items.map(m => ({ user_id: userId, kind: m.kind, text: m.text })))
  if (error) {
    console.warn('[llm-proxy] journal: compaction insert failed; old memories kept', error)
    return
  }
  await db.from('journal_memories')
    .update({ status: 'archived', updated_at: new Date().toISOString() }).in('id', oldIds)
}

export async function insertMistake(
  db: SupabaseClient, userId: string, entryId: string, journalDate: string,
  fix: { original: string; corrected: string; why: string; category: string },
) {
  const due = new Date(Date.parse(journalDate) + 3 * 86400000).toISOString().slice(0, 10)
  const { error } = await db.from('journal_mistakes').insert({
    user_id: userId, entry_id: entryId, original: fix.original, corrected: fix.corrected,
    why: fix.why || 'Small fix.', category: fix.category, step: 0, due_on: due,
  })
  if (error) console.warn('[llm-proxy] journal: could not save mistake card', error)
}

/** The skill path level (1 = first pass, 2 = harder). */
export async function loadSkillCycle(db: SupabaseClient, userId: string): Promise<number> {
  const { data } = await db.from('journal_settings').select('skill_cycle').eq('user_id', userId).maybeSingle()
  return (data as { skill_cycle?: number } | null)?.skill_cycle ?? 1
}

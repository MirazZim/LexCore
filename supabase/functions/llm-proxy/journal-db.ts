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
}

export async function loadEntry(db: SupabaseClient, id: string): Promise<EntryRow | null> {
  const { data, error } = await db.from('journal_entries').select('*').eq('id', id).maybeSingle()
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
    coach_status: coachStatusFor(entry, r.safety),
  })
}

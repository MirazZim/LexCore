// Night Journal tasks. Kept out of TASKS because they read and write journal
// rows on the server instead of only building a prompt from params.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { validateParams, type Spec, type ThinkingLevel } from './tasks.ts'
import { buildReplyPrompt, parseReply } from './journal.ts'
import { loadEntry, loadRecentPages, loadWorryTexts, saveReply, setEntry, toPageLine } from './journal-db.ts'

export type CallModel = (system: string, user: string, temperature: number, thinking?: ThinkingLevel) => Promise<string>

export interface JournalDeps {
  db: SupabaseClient
  userId: string
  callModel: CallModel
  /** Lets work finish after the response is sent. */
  background: (job: Promise<unknown>) => Promise<void>
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ENTRY_ID: Spec = { kind: 'string', max: 36 }

export const JOURNAL_TASKS: Record<string, Record<string, Spec>> = {
  journal_reply: { entry_id: ENTRY_ID },
}

export function isJournalTask(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(JOURNAL_TASKS, name)
}

type Out = { status: number; body: unknown }
const ok = (result: unknown): Out => ({ status: 200, body: { choices: [{ message: { content: JSON.stringify(result) } }] } })
const fail = (status: number, message: string): Out => ({ status, body: { error: { message } } })

export async function handleJournalTask(task: string, raw: unknown, deps: JournalDeps): Promise<Out> {
  const checked = validateParams({ params: JOURNAL_TASKS[task] }, raw)
  if ('error' in checked) return fail(400, `Bad request: ${checked.error}`)
  const params = checked.params

  switch (task) {
    case 'journal_reply': {
      const id = params.entry_id as string
      if (!UUID_RE.test(id)) return fail(400, 'Bad request: params.entry_id must be an id')
      return runReply(id, deps)
    }
  }
  return fail(400, 'Bad request: unknown task')
}

async function runReply(entryId: string, deps: JournalDeps): Promise<Out> {
  const { db, userId } = deps
  const entry = await loadEntry(db, entryId)
  if (!entry) return fail(404, 'Page not found')

  // Private pages are never read by the AI
  if (entry.is_private) {
    if (entry.ai_status !== 'skipped') await setEntry(db, entry.id, { ai_status: 'skipped', coach_status: 'skipped' })
    return ok({ status: 'skipped' })
  }
  // A second tap returns the saved reply instead of asking again
  if (entry.ai_status === 'done' && entry.ai_reply) {
    return ok({ status: 'done', reply: entry.ai_reply, sleep_on: entry.sleep_on, safety: entry.safety, connection: entry.connection })
  }

  const [recentRaw, worries] = await Promise.all([
    loadRecentPages(db, userId, entry.journal_date, 3),
    loadWorryTexts(db, entry.id),
  ])
  // Yesterday's plan lives on the previous page (if it was last night or the night before)
  const prev = recentRaw[0]
  const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
  const prevPlan = prev && daysBetween(prev.journal_date, entry.journal_date) <= 2 ? prev.tomorrow_plan ?? [] : []
  const yesterdayPlan = prevPlan.length
    ? { done: prevPlan.filter(p => p.done === true).length, total: prevPlan.length }
    : null

  const prompt = buildReplyPrompt({
    date: entry.journal_date,
    kind: entry.kind,
    mood: entry.mood,
    feeling: entry.feeling,
    question: entry.question,
    body: entry.body,
    goodThings: entry.good_things ?? [],
    plan: entry.tomorrow_plan ?? [],
    worries,
    yesterdayPlan,
    memories: [],
    recent: recentRaw.filter(p => p.summary).map(toPageLine),
    past: [],
    skill: null,
  })

  let parsed = null
  try {
    const content = await deps.callModel(prompt.system, prompt.user, prompt.temperature, prompt.thinking)
    parsed = parseReply(content, { memoryIds: new Map(), pastDates: new Set() })
  } catch (e) {
    console.warn('[llm-proxy] journal reply failed', e)
  }
  if (!parsed) {
    await setEntry(db, entry.id, { ai_status: 'failed' })
    // 200 on purpose: the page is saved, the app shows a calm fallback
    return ok({ status: 'failed' })
  }

  await saveReply(db, entry, parsed)
  return ok({ status: 'done', reply: parsed.reply, sleep_on: parsed.sleep_on, safety: parsed.safety, connection: parsed.connection })
}

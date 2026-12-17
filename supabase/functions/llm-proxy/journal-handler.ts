// Night Journal tasks. Kept out of TASKS because they read and write journal
// rows on the server instead of only building a prompt from params.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { validateParams, type Spec, type ThinkingLevel } from './tasks.ts'
import {
  buildAskPrompt, buildCoachPrompt, buildCompactPrompt, buildReplyPrompt, findLibraryWords, memoryBlock,
  parseAsk, parseCoach, parseCompact, parseReply, type PageLine,
} from './journal.ts'
import {
  applyMemoryUpdates, backfillEmbeddings, coachStatusFor, countActiveMemories, embed, insertMistake,
  loadAllActiveMemories, loadEntry, loadMemories, loadRecentPages, loadWorryTexts, matchEntries,
  replaceMemories, saveReply, setEntry, storeEmbedding, toPageLine, type EntryRow,
} from './journal-db.ts'
import { loadLearnerRows, loadWords, rememberNote } from './db.ts'
import { renderLearner } from './learner.ts'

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
const MAX_MEMORIES = 60

export const JOURNAL_TASKS: Record<string, Record<string, Spec>> = {
  journal_reply: { entry_id: ENTRY_ID },
  journal_coach: { entry_id: ENTRY_ID },
  journal_ask: { question: { kind: 'string', max: 300 } },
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
    case 'journal_reply':
    case 'journal_coach': {
      const id = params.entry_id as string
      if (!UUID_RE.test(id)) return fail(400, 'Bad request: params.entry_id must be an id')
      return task === 'journal_reply' ? runReply(id, deps) : runCoachTask(id, deps)
    }
    case 'journal_ask': {
      const q = (params.question as string).trim()
      if (!q) return fail(400, 'Bad request: params.question is empty')
      return ok(await runAsk(q, deps))
    }
  }
  return fail(400, 'Bad request: unknown task')
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

// --- Goodnight reply ------------------------------------------------------------------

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

  const [recentRaw, worries, memoryRows, vec] = await Promise.all([
    loadRecentPages(db, userId, entry.journal_date, 3),
    loadWorryTexts(db, entry.id),
    loadMemories(db, userId),
    embed(entry.body),
  ])
  // Older pages that sound like tonight, leaving out the three already shown
  const recentDates = new Set(recentRaw.map(p => p.journal_date))
  const similar = vec
    ? (await matchEntries(db, vec, 6, entry.id))
        .filter(m => !recentDates.has(m.journal_date) && m.journal_date < entry.journal_date)
        .slice(0, 3)
    : []
  const past: PageLine[] = similar.map(m => ({
    date: m.journal_date, mood: m.mood, feeling: m.feeling, summary: m.summary, excerpt: m.body,
  }))

  // Yesterday's plan lives on the previous page (if it was last night or the night before)
  const prev = recentRaw[0]
  const prevPlan = prev && daysBetween(prev.journal_date, entry.journal_date) <= 2 ? prev.tomorrow_plan ?? [] : []
  const yesterdayPlan = prevPlan.length
    ? { done: prevPlan.filter(p => p.done === true).length, total: prevPlan.length }
    : null

  const { memories, idMap } = memoryBlock(memoryRows)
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
    memories,
    recent: recentRaw.filter(p => p.summary).map(toPageLine),
    past,
    skill: null,
  })

  let reply: ReturnType<typeof parseReply> = null
  try {
    const content = await deps.callModel(prompt.system, prompt.user, prompt.temperature, prompt.thinking)
    reply = parseReply(content, { memoryIds: idMap, pastDates: new Set(past.map(p => p.date)) })
  } catch (e) {
    console.warn('[llm-proxy] journal reply failed', e)
  }
  const parsed = reply
  if (!parsed) {
    await setEntry(db, entry.id, { ai_status: 'failed' })
    if (vec) await storeEmbedding(db, entry.id, vec)
    // 200 on purpose: the page is saved, the app shows a calm fallback
    return ok({ status: 'failed' })
  }

  await saveReply(db, entry, parsed)

  // The rest can finish after the goodnight reply is on screen
  await deps.background((async () => {
    if (vec) await storeEmbedding(db, entry.id, vec)
    await applyMemoryUpdates(db, userId, entry.id, parsed.memory_add, parsed.memory_archive)
    if (coachStatusFor(entry, parsed.safety) === 'none') await runCoach(entry, deps)
    if (await countActiveMemories(db, userId) > MAX_MEMORIES) await compactMemories(deps)
    await backfillEmbeddings(db, userId)
  })())

  return ok({ status: 'done', reply: parsed.reply, sleep_on: parsed.sleep_on, safety: parsed.safety, connection: parsed.connection })
}

// --- Morning coach ---------------------------------------------------------------------

async function runCoach(entry: EntryRow, deps: JournalDeps): Promise<{ status: 'done' | 'failed'; coach?: unknown }> {
  const { db, userId } = deps
  try {
    const [rows, words] = await Promise.all([
      loadLearnerRows(db, userId, ['writing', 'notes'], ''),
      loadWords(db, userId),
    ])
    const found = findLibraryWords(entry.body, (words ?? []).map(w => ({ id: w.id, word: w.word })))
    const prompt = buildCoachPrompt({
      date: entry.journal_date,
      body: entry.body,
      wordCount: entry.word_count,
      learner: renderLearner(rows, ['writing', 'notes']),
      libraryWords: found,
      skill: null,
    })
    const content = await deps.callModel(prompt.system, prompt.user, prompt.temperature, prompt.thinking)
    const parsed = parseCoach(content, {
      body: entry.body,
      candidates: new Map(found.map(f => [f.word.toLowerCase(), f.word_id])),
      skillKey: null,
    })
    if (!parsed) throw new Error('coach returned no usable note')

    await setEntry(db, entry.id, { coach: parsed.coach, coach_status: 'done' })
    if (parsed.coach.fix) await insertMistake(db, userId, entry.id, entry.journal_date, parsed.coach.fix)
    if (parsed.learnerNote) {
      await rememberNote(db, userId, 'journal', null, parsed.learnerNote, deps.callModel)
        .catch(e => console.warn('[llm-proxy] journal: learner note failed', e))
    }
    return { status: 'done', coach: parsed.coach }
  } catch (e) {
    console.warn('[llm-proxy] journal coach failed', e)
    await setEntry(db, entry.id, { coach_status: 'failed' })
    return { status: 'failed' }
  }
}

/** Retries and "See writing feedback now". Never runs the coach twice at once. */
async function runCoachTask(entryId: string, deps: JournalDeps): Promise<Out> {
  const entry = await loadEntry(deps.db, entryId)
  if (!entry) return fail(404, 'Page not found')
  if (entry.is_private || entry.coach_status === 'skipped') return ok({ status: 'skipped' })
  if (entry.coach_status === 'done' && entry.coach) return ok({ status: 'done', coach: entry.coach })
  if (entry.coach_status === 'pending' && Date.now() - Date.parse(entry.updated_at) < 120000) {
    return ok({ status: 'pending' })
  }
  if (coachStatusFor(entry, entry.safety) === 'skipped' || entry.ai_status !== 'done') {
    // Remember it, so the app stops waiting for a note that will never come
    await setEntry(deps.db, entry.id, { coach_status: 'skipped' })
    return ok({ status: 'skipped' })
  }
  await setEntry(deps.db, entry.id, { coach_status: 'pending' })
  return ok(await runCoach(entry, deps))
}

// --- Memory tidy-up ----------------------------------------------------------------------

async function compactMemories(deps: JournalDeps) {
  const current = await loadAllActiveMemories(deps.db, deps.userId)
  const prompt = buildCompactPrompt(current)
  const items = parseCompact(
    await deps.callModel(prompt.system, prompt.user, prompt.temperature, prompt.thinking),
    current.length,
  )
  if (!items) {
    console.warn('[llm-proxy] journal: memory tidy-up skipped (unusable answer)')
    return
  }
  await replaceMemories(deps.db, deps.userId, current.map(c => c.id), items)
}

// --- Ask your journal ----------------------------------------------------------------------

async function runAsk(question: string, deps: JournalDeps) {
  const notFound = { answer: "I couldn't find anything about that in your journal yet.", found: false, sources: [] }
  const vec = await embed(question)
  if (!vec) return notFound
  const pages = await matchEntries(deps.db, vec, 6, null)
  if (pages.length === 0) return notFound

  const prompt = buildAskPrompt(question, pages.map(p => ({
    date: p.journal_date, mood: p.mood, feeling: p.feeling, summary: p.summary, body: p.body,
  })))
  try {
    const content = await deps.callModel(prompt.system, prompt.user, prompt.temperature, prompt.thinking)
    return parseAsk(content, new Map(pages.map(p => [p.journal_date, p.id]))) ?? notFound
  } catch (e) {
    console.warn('[llm-proxy] journal ask failed', e)
    return { answer: "Sorry, I couldn't answer that right now. Please try again in a moment.", found: false, sources: [] }
  }
}

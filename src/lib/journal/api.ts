// Calls to the journal's AI tasks. Prompts live on the server
// (supabase/functions/llm-proxy/journal.ts); the client only names the task.

import { callTask } from '@/lib/llm';
import type { AskResult, CoachResult, Recap, ReplyResult } from './types';

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>(resolve => setTimeout(() => resolve(fallback), ms))]);
}

/** The goodnight reply. Never throws: a slow or failed reply resolves to { status: 'failed' }
 *  and the server keeps working, so the reply can still appear later. */
export async function journalReply(entryId: string, timeoutMs = 20000): Promise<ReplyResult> {
  const call = callTask('journal_reply', { entry_id: entryId })
    .then(content => {
      const parsed = JSON.parse(content) as ReplyResult;
      return parsed && typeof parsed.status === 'string' ? parsed : { status: 'failed' as const };
    })
    .catch(() => ({ status: 'failed' as const }));
  return withTimeout<ReplyResult>(call, timeoutMs, { status: 'failed' });
}

/** The morning coach note: returns the saved one, or asks for it if it's missing or failed. */
export async function journalCoach(entryId: string): Promise<CoachResult> {
  try {
    const parsed = JSON.parse(await callTask('journal_coach', { entry_id: entryId })) as CoachResult;
    return parsed && typeof parsed.status === 'string' ? parsed : { status: 'failed' };
  } catch {
    return { status: 'failed' };
  }
}

export async function journalAsk(question: string): Promise<AskResult> {
  const parsed = JSON.parse(await callTask('journal_ask', { question: question.trim().slice(0, 300) })) as AskResult;
  return {
    answer: typeof parsed?.answer === 'string' ? parsed.answer : "I couldn't find anything about that in your journal yet.",
    found: parsed?.found !== false,
    sources: Array.isArray(parsed?.sources) ? parsed.sources : [],
  };
}

/** A weekly or monthly recap. The server saves it too; null when it couldn't be made. */
export async function journalRecap(kind: 'week' | 'month', start: string, end: string): Promise<Recap | null> {
  try {
    const parsed = JSON.parse(await callTask('journal_recap', { kind, period_start: start, period_end: end }));
    return parsed?.status === 'done' && parsed.recap ? parsed.recap as Recap : null;
  } catch {
    return null;
  }
}

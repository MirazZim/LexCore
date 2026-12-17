// Calls to the journal's AI tasks. Prompts live on the server
// (supabase/functions/llm-proxy/journal.ts); the client only names the task.

import { callTask } from '@/lib/llm';
import type { ReplyResult } from './types';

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

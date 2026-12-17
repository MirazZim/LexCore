// Unsent letters: write to someone you can't or won't talk to. Never sent to
// any AI. At the end, keep it (only you can see it) or let it go (nothing saved).

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { NIGHT, NIGHT_STYLES } from './NightTheme';
import { useDeleteLetter, useJournalLetters, useSaveLetter } from '@/hooks/useJournal';

const DRAFT_KEY = 'lexcore.journal.letterDraft.v1';

export function LetterEditor({ onClose }: { onClose: () => void }) {
  const save = useSaveLetter();
  const [draft] = useState(() => {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') ?? { to: '', body: '' }; } catch { return { to: '', body: '' }; }
  });
  const [to, setTo] = useState<string>(draft.to);
  const [body, setBody] = useState<string>(draft.body);
  const [lettingGo, setLettingGo] = useState(false);
  const keepDraft = (t: string, b: string) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ to: t, body: b })); } catch { /* ignore */ } };
  const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } };

  const keep = () => save.mutate({ to_name: to.trim() || null, body: body.trim() }, {
    onSuccess: () => { clearDraft(); toast.success('Kept. Only you can see it.'); onClose(); },
    onError: () => toast.error("Couldn't save. Your letter is still here."),
  });
  const letGo = () => {
    clearDraft();
    setLettingGo(true);
    setTimeout(onClose, 2600);
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto" style={{ background: NIGHT.bg }}>
      <style>{NIGHT_STYLES}</style>
      <button type="button" aria-label="Close (your letter is kept on this device)" onClick={onClose}
        className="fixed top-4 right-4 z-10 w-10 h-10 rounded-full flex items-center justify-center" style={{ color: NIGHT.faint }}>
        <X className="w-5 h-5" />
      </button>
      <motion.div className="w-full max-w-[640px] mx-auto px-5 py-14"
        animate={lettingGo ? { opacity: 0, y: -40, filter: 'blur(6px)' } : { opacity: 1 }} transition={{ duration: 2.4 }}>
        <p className="text-xs" style={{ color: NIGHT.faint }}>A letter you won't send. No AI ever reads it.</p>
        <div className="mt-6 flex items-center gap-3" style={{ color: NIGHT.muted }}>
          <span style={{ fontFamily: 'ui-serif, Georgia, serif' }}>Dear</span>
          <input className="nj-input !w-auto flex-1" value={to} maxLength={60} placeholder="…"
            onChange={e => { setTo(e.target.value); keepDraft(e.target.value, body); }} />
        </div>
        <textarea className="nj-writing mt-6 min-h-[50vh]" value={body} autoFocus spellCheck={false}
          placeholder="Say what you never said."
          onChange={e => { setBody(e.target.value.slice(0, 15000)); keepDraft(to, e.target.value); }} />
        {!lettingGo && (
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" className="nj-btn" disabled={!body.trim() || save.isPending} onClick={keep}>
              <Lock className="w-4 h-4" /> Keep it (only you can see it)
            </button>
            <button type="button" className="nj-btn-ghost" disabled={!body.trim()} onClick={letGo}>Let it go</button>
          </div>
        )}
      </motion.div>
      {lettingGo && (
        <motion.p className="fixed inset-x-0 top-1/2 text-center text-lg" style={{ color: NIGHT.muted, fontFamily: 'ui-serif, Georgia, serif' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 1 }}>
          Let it go.
        </motion.p>
      )}
    </div>
  );
}

export function LettersList() {
  const { data: letters = [] } = useJournalLetters();
  const del = useDeleteLetter();
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  if (letters.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: NIGHT.faint }}>Letters</p>
      <div className="space-y-2">
        {letters.map(l => (
          <div key={l.id} className="nj-card px-4 py-3">
            <button type="button" className="w-full text-left flex items-center gap-2 text-sm" style={{ color: NIGHT.text }}
              onClick={() => setOpen(open === l.id ? null : l.id)}>
              <Lock className="w-3.5 h-3.5" style={{ color: NIGHT.faint }} />
              Dear {l.to_name || '…'}
              <span className="ml-auto text-xs" style={{ color: NIGHT.faint }}>{new Date(l.created_at).toLocaleDateString()}</span>
            </button>
            {open === l.id && (
              <div className="mt-3">
                <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: NIGHT.muted, fontFamily: 'ui-serif, Georgia, serif' }}>{l.body}</p>
                <button type="button" className="nj-link mt-3 inline-flex items-center gap-1" style={{ color: confirm === l.id ? '#f87171' : undefined }}
                  onClick={() => { if (confirm !== l.id) { setConfirm(l.id); return; } del.mutate(l.id); }}>
                  <Trash2 className="w-3.5 h-3.5" /> {confirm === l.id ? 'Tap again to delete forever' : 'Delete'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

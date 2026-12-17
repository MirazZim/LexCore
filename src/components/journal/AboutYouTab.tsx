import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { NIGHT } from './NightTheme';
import { PRIVACY_NOTE } from './JournalSetup';
import { useForgetAllMemories, useJournalMemories, useJournalWorries, useUpdateMemory } from '@/hooks/useJournal';
import { worryRecord } from '@/lib/journal/mistakes';
import type { JournalMemory, MemoryKind } from '@/lib/journal/types';

const GROUPS: { kind: MemoryKind; title: string }[] = [
  { kind: 'person', title: 'People' },
  { kind: 'goal', title: 'Goals' },
  { kind: 'situation', title: "What's going on" },
  { kind: 'pattern', title: 'Patterns' },
  { kind: 'preference', title: 'Likes and dislikes' },
];

function MemoryRow({ m }: { m: JournalMemory }) {
  const update = useUpdateMemory();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(m.text);
  if (editing) {
    return (
      <div className="flex gap-2">
        <input className="nj-input" value={text} maxLength={200} autoFocus onChange={e => setText(e.target.value)} />
        <button type="button" className="nj-btn !px-4" disabled={!text.trim()}
          onClick={() => update.mutate({ id: m.id, text }, { onSuccess: () => setEditing(false) })}>Save</button>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3 group">
      <p className="flex-1 text-sm leading-relaxed" style={{ color: NIGHT.text }}>{m.text}</p>
      <button type="button" aria-label="Edit" onClick={() => setEditing(true)} style={{ color: NIGHT.faint }}><Pencil className="w-3.5 h-3.5" /></button>
      <button type="button" aria-label="Forget this" onClick={() => update.mutate({ id: m.id, archive: true })} style={{ color: NIGHT.faint }}>
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function AboutYouTab() {
  const { data: memories = [], isLoading } = useJournalMemories();
  const { data: worries = [] } = useJournalWorries();
  const forget = useForgetAllMemories();
  const [confirm, setConfirm] = useState(false);
  const record = worryRecord(worries);

  return (
    <div className="space-y-5">
      <p className="text-sm" style={{ color: NIGHT.muted }}>
        What your journal remembers from your pages. It uses this to ask better questions. Fix or delete anything.
      </p>

      {record.checked >= 3 && (
        <div className="nj-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] mb-2" style={{ color: NIGHT.accent }}>Worry vs reality</p>
          <p className="text-lg" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>
            Of {record.checked} worries you checked, {record.better} went better than you feared.
          </p>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm" style={{ color: NIGHT.faint }}>Loading…</p>
      ) : memories.length === 0 ? (
        <div className="nj-card p-5 text-sm" style={{ color: NIGHT.muted }}>
          Nothing yet. After a few nights, the people, goals and things going on in your life will show up here.
        </div>
      ) : (
        GROUPS.map(g => {
          const items = memories.filter(m => m.kind === g.kind);
          if (items.length === 0) return null;
          return (
            <div key={g.kind} className="nj-card p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: NIGHT.faint }}>{g.title}</p>
              <div className="space-y-3">{items.map(m => <MemoryRow key={m.id} m={m} />)}</div>
            </div>
          );
        })
      )}

      {memories.length > 0 && (
        <button type="button" className="nj-link" style={{ color: confirm ? '#f87171' : undefined }} disabled={forget.isPending}
          onClick={() => {
            if (!confirm) { setConfirm(true); return; }
            forget.mutate(undefined, { onSuccess: () => { setConfirm(false); toast.success('Forgotten.'); } });
          }}>
          {confirm ? 'Tap again to forget everything' : 'Forget everything'}
        </button>
      )}

      <p className="text-xs leading-relaxed pt-4" style={{ color: NIGHT.faint }}>{PRIVACY_NOTE}</p>
    </div>
  );
}

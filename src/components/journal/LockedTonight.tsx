import { useEffect, useState } from 'react';
import { Moon } from 'lucide-react';
import { NIGHT } from './NightTheme';
import { formatClock, type NightWindow } from '@/lib/journal/time';

function countdown(to: Date): string {
  const diff = Math.max(0, to.getTime() - Date.now());
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** Daytime: tonight's page waits for the evening (soft lock — "Open early" always works). */
export function LockedTonight({ window: w, ifThenPlan, onOpenEarly }: {
  window: NightWindow;
  ifThenPlan: string | null;
  onOpenEarly: () => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick(t => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="nj-card p-6 sm:p-8 text-center">
      <div className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style={{ background: NIGHT.accentSoft }}>
        <Moon className="w-6 h-6" style={{ color: NIGHT.accent }} />
      </div>
      <p className="text-xl font-semibold" style={{ color: NIGHT.text, fontFamily: "'Space Grotesk', sans-serif" }}>
        Tonight's page opens at {formatClock(w.opensAt)}.
      </p>
      <p className="text-sm mt-1" style={{ color: NIGHT.faint }}>In {countdown(w.opensAt)}</p>
      {ifThenPlan && (
        <p className="text-sm mt-5 italic" style={{ color: NIGHT.muted }}>Your plan: {ifThenPlan}</p>
      )}
      <button type="button" className="nj-link mt-6" onClick={onOpenEarly}>Open early</button>
    </div>
  );
}

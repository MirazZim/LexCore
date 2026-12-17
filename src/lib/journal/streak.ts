// Journal streak with "never miss twice": one missed night is forgiven,
// two in a row end the run. Pure.

import { addDays, localDate } from './time';

export const HABIT_NIGHTS = 66;

export interface JournalStreak {
  streak: number;          // written nights in the current run
  nightsWritten: number;   // lifetime
  chapter: number;         // number of runs so far (1-based; 0 when nothing written)
  /** True when tonight starts a new run after a run of 3+ nights. */
  freshStart: boolean;
  weekNights: number;      // nights written this week (Mon–Sun), 0–7
}

/** Count runs: a run ends when two nights in a row are missed. */
function runs(sorted: string[]): string[][] {
  const out: string[][] = [];
  for (const d of sorted) {
    const cur = out[out.length - 1];
    if (cur && addDays(cur[cur.length - 1], 2) >= d) cur.push(d);
    else out.push([d]);
  }
  return out;
}

function mondayOf(date: string): string {
  const day = localDate(date, 12).getDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}

export function journalStreak(dates: string[], today: string): JournalStreak {
  const sorted = [...new Set(dates)].filter(d => d <= today).sort();
  const all = runs(sorted);
  const last = all[all.length - 1];
  const wroteTonight = sorted.includes(today);

  // The run is alive if its last night is tonight, last night, or two nights
  // ago (one forgiven miss — tonight is still open).
  let streak = 0;
  if (last && addDays(last[last.length - 1], 2) >= today) streak = last.length;

  const alive = streak > 0;
  let freshStart = false;
  if (!alive) {
    // Tonight will start a new run
    freshStart = !!last && last.length >= 3;
  } else if (wroteTonight && last.length === 1) {
    // Tonight was the first night of a new run
    const prev = all[all.length - 2];
    freshStart = !!prev && prev.length >= 3;
  }

  const monday = mondayOf(today);
  const weekNights = sorted.filter(d => d >= monday && d <= addDays(monday, 6)).length;

  return {
    streak,
    nightsWritten: sorted.length,
    // When no run is alive, tonight opens the next chapter
    chapter: alive ? all.length : all.length + 1,
    freshStart,
    weekNights,
  };
}

export const STREAK_MILESTONES = [3, 7, 14, 30, 66, 100];

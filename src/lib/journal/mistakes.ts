// Mistake cards: each fixed mistake comes back after 3 days, then 7, then 21.
// Three right answers in a row and it retires. Pure.

import { addDays } from './time';

export const MISTAKE_STEPS = [3, 7, 21] as const;

export function nextMistakeState(step: number, result: 'got' | 'missed', today: string):
  { step: number; due_on: string; status: 'active' | 'retired' } {
  if (result === 'missed') return { step: 0, due_on: addDays(today, MISTAKE_STEPS[0]), status: 'active' };
  if (step >= MISTAKE_STEPS.length - 1) return { step, due_on: today, status: 'retired' };
  return { step: step + 1, due_on: addDays(today, MISTAKE_STEPS[step + 1]), status: 'active' };
}

/** "Of n worries you checked, m went better than you feared." Shown only from 3 worries. */
export function worryRecord(worries: { status: string; predicted: number | null; actual: number | null }[]) {
  const checked = worries.filter(w => w.status === 'checked' && w.predicted !== null && w.actual !== null);
  return {
    checked: checked.length,
    better: checked.filter(w => (w.actual as number) < (w.predicted as number)).length,
  };
}

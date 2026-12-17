// How the 12-week skill path moves. Pure. The skill content itself is shared
// with the server (supabase/functions/llm-proxy/skills.ts).

import { SKILLS, type Skill } from '../../../supabase/functions/llm-proxy/skills';
import { addDays, localDate } from './time';

export { SKILLS, skillByKey } from '../../../supabase/functions/llm-proxy/skills';
export type { Skill };

export interface SkillState { index: number; cycle: number; weekStart: string | null; repeated: boolean }

export function mondayOf(date: string): string {
  const day = localDate(date, 12).getDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}

/**
 * Runs before the first page of a new Monday–Sunday week. A skill moves on
 * after it was used on 3+ pages; otherwise it gets one more week (once).
 */
export function advanceSkill(state: SkillState, appliedLastWeek: number, monday: string): SkillState {
  if (!state.weekStart) return { index: 0, cycle: state.cycle || 1, weekStart: monday, repeated: false };
  if (state.weekStart >= monday) return state;
  if (appliedLastWeek >= 3 || state.repeated) {
    const wrap = state.index + 1 >= SKILLS.length;
    return {
      index: wrap ? 0 : state.index + 1,
      cycle: wrap ? Math.min(state.cycle + 1, 2) : state.cycle,
      weekStart: monday,
      repeated: false,
    };
  }
  return { ...state, weekStart: monday, repeated: true };
}

function seeded(date: string): number {
  let h = 0;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * Tonight's skill. From the third skill on, every third page of the week
 * brings back an earlier skill: mixing old and new makes skills last.
 */
export function skillForNight(state: SkillState, pageNumberThisWeek: number, journalDate: string):
  { skill: Skill; level: number; isReview: boolean } {
  const level = Math.max(1, Math.min(2, state.cycle));
  if (state.index >= 2 && pageNumberThisWeek % 3 === 2) {
    const earlier = SKILLS[seeded(journalDate) % state.index];
    return { skill: earlier, level, isReview: true };
  }
  return { skill: SKILLS[state.index % SKILLS.length], level, isReview: false };
}

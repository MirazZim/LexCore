import { NIGHT } from './NightTheme';
import { HABIT_NIGHTS, type JournalStreak } from '@/lib/journal/streak';

/** A moon that fills as the week's nights are written (0 = new moon, 7 = full). */
export function WeekMoon({ nights, size = 56 }: { nights: number; size?: number }) {
  const r = size / 2 - 2;
  const fill = Math.max(0, Math.min(7, nights)) / 7;
  const id = `moon-clip-${size}`;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`${nights} of 7 nights this week`}>
      <defs>
        <clipPath id={id}>
          <rect x={size / 2 - r} y={0} width={2 * r * fill} height={size} />
        </clipPath>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="rgba(245,201,122,0.08)" stroke="rgba(245,201,122,0.25)" strokeWidth={1.5} />
      <circle cx={size / 2} cy={size / 2} r={r} fill={NIGHT.accent} clipPath={`url(#${id})`} opacity={0.9} />
    </svg>
  );
}

export function MoonStreak({ s }: { s: JournalStreak }) {
  const meter = Math.min(s.nightsWritten, HABIT_NIGHTS);
  const isHabit = s.nightsWritten >= HABIT_NIGHTS;
  return (
    <div className="nj-card p-5 flex items-center gap-5">
      <WeekMoon nights={s.weekNights} />
      <div className="flex-1 min-w-0">
        <p className="text-2xl font-semibold" style={{ color: NIGHT.text, fontFamily: "'Space Grotesk', sans-serif" }}>
          {s.streak} night{s.streak === 1 ? '' : 's'}
        </p>
        <p className="text-xs mt-0.5" style={{ color: NIGHT.faint }}>
          {s.weekNights} of 7 this week · one missed night is okay, two in a row starts a new chapter
        </p>
        <div className="mt-3">
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
            <div className="h-full rounded-full" style={{ width: `${(meter / HABIT_NIGHTS) * 100}%`, background: NIGHT.accent, opacity: 0.8 }} />
          </div>
          <p className="text-[11px] mt-1.5 tabular-nums" style={{ color: NIGHT.faint }}>
            {isHabit ? 'This is a habit now.' : `Habit meter: ${meter} of ${HABIT_NIGHTS} nights`}
          </p>
        </div>
      </div>
    </div>
  );
}

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { NIGHT, NIGHT_STYLES } from './NightTheme';

// Plain-language reasons behind the journal. Kept modest: "research suggests".
const REASONS: { title: string; text: string }[] = [
  { title: 'Name the feeling', text: 'Putting a feeling into words calms the brain\'s alarm system. Precise words ("disappointed", not just "bad") help even more.' },
  { title: "Tomorrow's plan", text: 'In a sleep-lab study, people who wrote a specific to-do list before bed fell asleep faster. A plan tells your brain it can stop reminding you.' },
  { title: 'Good things last', text: 'Your last thoughts before sleep affect how you sleep. Asking "why did it happen?" makes the good feeling last longer.' },
  { title: 'A calm ending', text: 'We remember an experience mostly by its best moment and its end, so every night ends gently.' },
  { title: 'Sleep on it', text: 'Sleep helps the brain find answers. In one study, people who slept were more than twice as likely to find a hidden shortcut.' },
  { title: 'Words before sleep', text: 'Words used shortly before sleep are remembered better, and recalling them the next morning makes them stick.' },
  { title: 'Feedback in the morning', text: 'Writing and fixing at the same time overloads your thinking. Night is for writing, morning is for fixing, with fresh eyes.' },
  { title: 'Spot it yourself', text: 'Trying to find your own mistake before you see the answer helps you learn it, even when your guess is wrong.' },
  { title: 'Worry vs reality', text: 'In one study of anxious people, 91% of their worries never came true. Your own record is the best proof.' },
  { title: 'Never miss twice', text: 'Missing one night doesn\'t hurt a habit. Habits take about 66 days on average to feel automatic.' },
  { title: 'No points for length', text: 'Rewards for writing more would make you pad your pages instead of writing honestly.' },
];

export function WhySheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="overflow-y-auto border-l-0 w-full sm:max-w-md" style={{ background: NIGHT.bg }}>
        <style>{NIGHT_STYLES}</style>
        <SheetHeader className="mb-6 text-left">
          <SheetTitle style={{ color: NIGHT.text }}>Why it works</SheetTitle>
          <SheetDescription style={{ color: NIGHT.faint }}>What research suggests about each part of your night.</SheetDescription>
        </SheetHeader>
        <div className="space-y-3">
          {REASONS.map(r => (
            <div key={r.title} className="nj-card p-4">
              <p className="text-sm font-semibold" style={{ color: NIGHT.accent }}>{r.title}</p>
              <p className="text-sm mt-1 leading-relaxed" style={{ color: NIGHT.muted }}>{r.text}</p>
            </div>
          ))}
          <p className="text-xs pt-2 leading-relaxed" style={{ color: NIGHT.faint }}>
            Journaling helps, but it isn't therapy. If things feel too heavy, please talk to someone you trust.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

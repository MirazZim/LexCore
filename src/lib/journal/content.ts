// Fixed journal content: feeling words, question banks, gratitude styles.
// Pure. See docs/NIGHT_JOURNAL_PLAN.md §6.9.

import { dayIndex } from './time';

export type Band = 'low' | 'mid' | 'high';
export interface Feeling { word: string; meaning: string; band: Band; tier: 1 | 2 | 3 | 4 }

// Precise feeling words calm the mind more than "good" or "bad" — and they
// are new vocabulary. More unlock as the habit grows.
export const TIER_UNLOCK: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 10, 3: 25, 4: 45 };

const f = (tier: 1 | 2 | 3 | 4, band: Band, list: [string, string][]): Feeling[] =>
  list.map(([word, meaning]) => ({ word, meaning, band, tier }));

export const FEELINGS: Feeling[] = [
  ...f(1, 'low', [['sad', 'feeling unhappy'], ['tired', 'needing rest or sleep'], ['worried', 'thinking something bad may happen'], ['angry', 'strongly upset'], ['lonely', 'sad because you feel alone'], ['stressed', 'feeling too much pressure']]),
  ...f(1, 'mid', [['okay', 'not good, not bad'], ['calm', 'quiet and relaxed inside'], ['busy', 'having a lot to do'], ['confused', 'unable to understand or decide']]),
  ...f(1, 'high', [['happy', 'feeling good and pleased'], ['grateful', 'thankful for someone or something'], ['proud', 'pleased with what you did'], ['hopeful', 'believing good things can happen'], ['relaxed', 'free from worry'], ['excited', 'very happy about something coming']]),
  ...f(2, 'low', [['disappointed', "sad because it wasn't as good as hoped"], ['frustrated', "annoyed because you can't change something"], ['nervous', 'worried about something soon'], ['overwhelmed', 'feeling there is too much to handle'], ['guilty', 'feeling you did something wrong'], ['hurt', 'upset by what someone did or said']]),
  ...f(2, 'mid', [['restless', 'unable to relax or stay still'], ['bored', 'nothing feels interesting'], ['thoughtful', 'thinking deeply and quietly'], ['unsure', 'not certain what to think or do']]),
  ...f(2, 'high', [['content', 'quietly satisfied with things'], ['relieved', 'happy because a worry ended'], ['inspired', 'full of new ideas and energy'], ['confident', 'sure you can do it'], ['cheerful', 'bright and happy'], ['loved', 'feeling cared for']]),
  ...f(3, 'low', [['anxious', 'very worried, often without a clear reason'], ['discouraged', 'losing hope or confidence'], ['embarrassed', 'uncomfortable because others saw a mistake'], ['jealous', 'wanting what someone else has'], ['irritated', 'slightly angry'], ['drained', 'completely out of energy']]),
  ...f(3, 'mid', [['nostalgic', 'warmly missing the past'], ['curious', 'wanting to know more'], ['distracted', 'unable to focus'], ['indifferent', 'not caring either way']]),
  ...f(3, 'high', [['peaceful', 'calm and free from trouble'], ['motivated', 'eager to work toward a goal'], ['appreciated', 'feeling valued by others'], ['amused', 'finding something funny'], ['determined', 'firmly decided to do something'], ['satisfied', 'pleased because it went well']]),
  ...f(4, 'low', [['apprehensive', "slightly afraid of what's coming"], ['resentful', 'still angry about unfair treatment'], ['melancholy', 'a deep, quiet sadness'], ['vulnerable', 'easily hurt; emotionally open'], ['despondent', 'without hope; very low'], ['ashamed', 'feeling bad about what you did']]),
  ...f(4, 'mid', [['wistful', 'gently sad, longing for something'], ['ambivalent', 'having mixed feelings at once'], ['pensive', 'quietly lost in serious thought'], ['apathetic', 'no energy or interest']]),
  ...f(4, 'high', [['serene', 'deeply calm and peaceful'], ['elated', 'extremely happy'], ['exhilarated', 'thrilled and full of energy'], ['fulfilled', 'feeling your life has meaning'], ['optimistic', 'expecting good things'], ['tender', 'gentle and full of warm feeling']]),
];

export function unlockedTier(nightsWritten: number): 1 | 2 | 3 | 4 {
  if (nightsWritten >= TIER_UNLOCK[4]) return 4;
  if (nightsWritten >= TIER_UNLOCK[3]) return 3;
  if (nightsWritten >= TIER_UNLOCK[2]) return 2;
  return 1;
}

export function bandForMood(mood: number): Band {
  return mood <= 2 ? 'low' : mood === 3 ? 'mid' : 'high';
}

export function feelingsFor(mood: number, nightsWritten: number, all = false): Feeling[] {
  const tier = unlockedTier(nightsWritten);
  return FEELINGS.filter(x => x.tier <= tier && (all || x.band === bandForMood(mood)));
}

export const MOOD_FACES = ['😞', '🙁', '😐', '🙂', '😄'] as const;

export const QUESTION_BANK: string[] = [
  'What was the best moment of today, and why?',
  'What surprised you today?',
  'Who did you talk to today, and what stayed with you?',
  'What did you learn today, about anything?',
  'What took most of your energy today?',
  'What are you looking forward to this week?',
  "What's one thing you did today that you're glad about?",
  'What would you do differently if you could repeat today?',
  'Describe one place you were in today.',
  "What's something small that made you smile?",
  "What's on your mind right now, honestly?",
  'What did someone say today that you keep thinking about?',
  'What did you avoid today, and why?',
  'How did your body feel today: tired, strong, tense?',
  "What's a decision you're thinking about?",
  'What made today different from yesterday?',
  'What did you do today for your future self?',
  "What's one thing you want to remember from today?",
  'Who helped you recently, and how?',
  "What's a worry that feels smaller now than before?",
  'What did you notice today that you usually miss?',
  'What are you proud of this week?',
  'What would make tomorrow a good day?',
  'Describe today in a few sentences, as if telling a friend.',
  'What did you read, watch or hear today that made you think?',
  'When did you feel most like yourself today?',
  'What are you curious about lately?',
  'What did you do today that was hard but right?',
  "What are you thankful for that you didn't notice before?",
  "Write about a conversation you'd like to have.",
];

// Low-mood nights: questions that help you look at the day from a distance.
export const HARD_DAY_BANK: string[] = [
  'Write about today as if it happened to a close friend. What would you tell them?',
  'Imagine it\'s one year from now. How does today look from there?',
  'Write to yourself using your own name: "____, today was hard because ..."',
  'What is one small thing that could make tomorrow 5% better?',
  'What would you say to a friend who felt exactly like you do tonight?',
  'What part of today was out of your control, and what part was in it?',
  'Ten years from now, what will you remember about this time?',
];

export type QuestionSource = 'hard_day' | 'ai' | 'skill' | 'bank';

export function pickQuestion(
  journalDate: string,
  mood: number | null,
  opts: { lastNextQuestion?: string | null; skillNudge?: string | null; shuffle?: number } = {},
): { text: string; source: QuestionSource } {
  const shuffle = opts.shuffle ?? 0;
  const i = dayIndex(journalDate);
  const at = (list: string[]) => list[(((i + shuffle) % list.length) + list.length) % list.length];
  if (mood !== null && mood <= 2) return { text: at(HARD_DAY_BANK), source: 'hard_day' };
  if (shuffle === 0 && opts.lastNextQuestion?.trim()) return { text: opts.lastNextQuestion.trim(), source: 'ai' };
  if (shuffle === 0 && opts.skillNudge && i % 2 === 0) return { text: opts.skillNudge, source: 'skill' };
  return { text: at(QUESTION_BANK), source: 'bank' };
}

export interface GratitudeStyle { key: string; prompt: string; count: 1 | 3; why: string }

export const GRATITUDE_STYLES: Record<string, GratitudeStyle> = {
  three: { key: 'three', prompt: 'Three good things from today', count: 3, why: 'Why did the first one happen?' },
  person: { key: 'person', prompt: 'Someone who made today a little better', count: 1, why: 'What did they do, and why does it matter to you?' },
  small: { key: 'small', prompt: 'Three small pleasures from today (a taste, a sound, a moment)', count: 3, why: 'Which one would you like more of?' },
  without: { key: 'without', prompt: 'Pick one good thing in your life. Imagine it had never happened.', count: 1, why: 'What would be missing?' },
  self: { key: 'self', prompt: 'Three things you did well today, even small ones', count: 3, why: 'What strength did the first one show?' },
};

// Doing gratitude the same way every night wears off, so the style rotates.
const GRATITUDE_ORDER = ['three', 'person', 'three', 'small', 'three', 'without', 'three', 'self'];

export function gratitudeStyleFor(journalDate: string): GratitudeStyle {
  const i = dayIndex(journalDate);
  return GRATITUDE_STYLES[GRATITUDE_ORDER[((i % 8) + 8) % 8]];
}

export const IF_THEN_SUGGESTIONS = [
  'brush my teeth',
  'put on my night clothes',
  'plug in my phone',
  'turn off the main light',
  'finish Sleep Prep',
];

export function isVaguePlan(text: string): boolean {
  return text.trim().split(/\s+/).filter(Boolean).length < 4;
}

// Deep Write: 4 nights on one big thing (the classic expressive-writing method).
export const DEEP_PROMPTS: ((topic: string) => string)[] = [
  t => `Write your deepest thoughts and feelings about ${t}. Don't worry about grammar or spelling. Just keep writing for 15 minutes.`,
  () => 'Go deeper: how has this affected your life, your relationships, and who you are?',
  () => "What have you learned from it? What do you understand now that you didn't before?",
  () => 'Write about it one more time: what it means for your future, and what you want to carry forward.',
];

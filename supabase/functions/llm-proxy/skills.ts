// The 12-week writing-skill path. Pure data, no imports: shared by the app
// (lesson cards, nightly nudges) and the server (coach and reply prompts).

export interface Skill {
  key: string;
  title: string;
  lesson: string;   // level 1
  level2: string;   // the harder twist for the second pass
  example: string;
  nudge: string;    // a night question that invites the skill
  check: string;    // what the coach looks for
}

export const SKILLS: Skill[] = [
  { key: 'specific', title: 'Be specific', lesson: 'Swap general words for exact ones: names, numbers, places.', level2: 'Pick the one detail only you would notice.', example: '"I ate something" → "I ate two hot singaras at the tea stall."', nudge: 'Describe one moment from today with a name, a number or a place.', check: 'Uses concrete names, numbers or places instead of vague words.' },
  { key: 'verbs', title: 'Strong verbs', lesson: 'One strong verb beats a weak verb plus extra words.', level2: 'Replace "there is/are" and "was + -ing" with real action verbs.', example: '"walked slowly" → "strolled"; "said loudly" → "shouted"', nudge: 'Write about something you did today using strong action words.', check: 'Precise verbs instead of a weak verb plus an adverb.' },
  { key: 'show', title: "Show, don't tell", lesson: 'Show a feeling through actions and details instead of naming it.', level2: 'Make the reader feel it without the feeling word at all.', example: '"I was nervous" → "My hands were cold and I read the same line three times."', nudge: 'Show one feeling from today without naming it.', check: 'At least one feeling shown through actions or details.' },
  { key: 'rhythm', title: 'Mix short and long sentences', lesson: 'After a few long sentences, a short one hits hard. Like this.', level2: 'Long, flowing sentences for calm moments; short ones for tense moments.', example: '"I waited for the bus for forty minutes in the rain, checking my phone again and again. It never came."', nudge: 'Tell one moment from today with at least one very short sentence.', check: 'Clear, deliberate variety in sentence length.' },
  { key: 'linking', title: 'Link your ideas', lesson: 'Show how ideas connect: because, so, but, although, after that, as a result. Say "so" or "as a result", not "for that".', level2: 'Link ideas inside sentences too: although, which, while.', example: '"I was tired. I studied." → "Although I was tired, I studied for an hour."', nudge: 'Explain why something happened today, step by step.', check: 'Accurate, varied linking words (not only "and" or "then").' },
  { key: 'senses', title: 'Use your senses', lesson: 'Add what you heard, smelled, tasted or felt, not only what you saw.', level2: 'Choose one unexpected sense for a scene.', example: '"The kitchen smelled of fried onions and the pressure cooker hissed."', nudge: 'Describe one moment today using sound, smell or touch.', check: 'At least one detail from a sense other than sight.' },
  { key: 'dialogue', title: 'Write what people said', lesson: 'Quote a real line with quotation marks.', level2: 'Let one short quote show what the person is like.', example: 'Ammu said, "Eat first, then study."', nudge: 'Write one thing someone said to you today, word for word.', check: 'Correctly punctuated direct speech that adds something.' },
  { key: 'comparison', title: 'Fresh comparisons', lesson: 'Compare one thing to another to make it clear.', level2: 'Avoid tired comparisons ("busy as a bee"); make one from your own life.', example: '"The exam hall was as quiet as a mosque at dawn."', nudge: 'Compare one part of today to something unexpected.', check: 'A clear, fresh comparison.' },
  { key: 'cut', title: 'Cut extra words', lesson: 'Remove words that add nothing: "really very", "in order to", "the fact that".', level2: 'Cut each sentence until every word earns its place.', example: '"In order to really understand it" → "To understand it"', nudge: 'Write about today in as few words as you can, then cut three more.', check: 'Tight sentences without filler phrases.' },
  { key: 'paragraphs', title: 'Paragraphs', lesson: 'Start a new paragraph for a new time, place, person or idea.', level2: "Open each paragraph with a sentence that says what it's about.", example: 'Morning at work in one paragraph; the evening with family in the next.', nudge: 'Write about two different parts of your day, one paragraph each.', check: 'Paragraph breaks in logical places.' },
  { key: 'openings', title: 'Strong first lines', lesson: 'Start in the middle of something.', level2: 'Open with a detail or a line of speech that makes the reader curious.', example: '"The bus didn\'t come." beats "Today was a normal day."', nudge: "Start tonight's page in the middle of a moment.", check: 'A first sentence that pulls the reader in.' },
  { key: 'insight', title: 'End with a thought', lesson: 'Finish with what today meant: what you learned or noticed (like the "Insight" in your CREI drill).', level2: 'Make the last line connect back to the first.', example: '"…and I realised the waiting taught me more than the meeting."', nudge: "End tonight's page with one thing today taught you.", check: 'Ends with a real reflection, not just a stop.' },
];

export function skillByKey(key: string | null | undefined): Skill | null {
  return SKILLS.find(s => s.key === key) ?? null;
}

/** The <skill> line the AI prompts get. */
export function skillPromptLine(key: string | null | undefined, level: number): string | null {
  const s = skillByKey(key);
  return s ? `${s.title} (level ${level}): ${s.check}${level >= 2 ? ` Harder goal: ${s.level2}` : ''}` : null;
}

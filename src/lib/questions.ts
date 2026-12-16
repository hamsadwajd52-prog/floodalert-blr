/**
 * One-tap questionnaire attached to a report. Every question is optional.
 * Answers are stored as a small JSON object, so adding a question later
 * needs no database change. No React Native imports.
 */

export type Answers = {
  trend?: 'rising' | 'steady' | 'falling';
  traffic?: 'slow' | 'stuck' | 'closed';
  history?: 'often' | 'rarely' | 'never';
  vehicles?: 'all' | 'large' | 'none';
};

export type QuestionKey = keyof Answers;

export type Question = {
  key: QuestionKey;
  question: string;
  options: readonly { value: string; label: string; summary: string }[];
};

export const QUESTIONS: readonly Question[] = [
  {
    key: 'trend',
    question: 'Is the water rising or going down?',
    options: [
      { value: 'rising', label: 'Rising', summary: 'Water rising' },
      { value: 'steady', label: 'Steady', summary: 'Water level steady' },
      { value: 'falling', label: 'Going down', summary: 'Water going down' },
    ],
  },
  {
    key: 'traffic',
    question: 'Can traffic get through?',
    options: [
      { value: 'slow', label: 'Moving slowly', summary: 'Traffic moving slowly' },
      { value: 'stuck', label: 'Stuck', summary: 'Traffic stuck' },
      { value: 'closed', label: 'Road closed', summary: 'Road closed' },
    ],
  },
  {
    key: 'vehicles',
    question: 'Which vehicles can pass?',
    options: [
      { value: 'all', label: 'All', summary: 'All vehicles passing' },
      { value: 'large', label: 'Only cars & buses', summary: 'Only cars and buses passing' },
      { value: 'none', label: 'None', summary: 'No vehicles passing' },
    ],
  },
  {
    key: 'history',
    question: 'Has this place flooded before?',
    options: [
      { value: 'often', label: 'Yes, often', summary: 'Floods here often' },
      { value: 'rarely', label: 'Once or twice', summary: 'Has flooded here before' },
      { value: 'never', label: 'Never seen it', summary: 'First time flooding here' },
    ],
  },
];

/** Keep only known questions with known values; drop everything else. */
export function normalizeAnswers(input: unknown): Answers {
  const result: Record<string, string> = {};
  if (!input || typeof input !== 'object') return result as Answers;
  const raw = input as Record<string, unknown>;
  for (const q of QUESTIONS) {
    const value = raw[q.key];
    if (typeof value === 'string' && q.options.some((o) => o.value === value)) result[q.key] = value;
  }
  return result as Answers;
}

/** Short human lines for the answers given, in question order. */
export function describeAnswers(answers: Answers | null | undefined): string[] {
  if (!answers) return [];
  const lines: string[] = [];
  for (const q of QUESTIONS) {
    const value = answers[q.key];
    const option = q.options.find((o) => o.value === value);
    if (option) lines.push(option.summary);
  }
  return lines;
}

export function hasAnswers(answers: Answers | null | undefined): boolean {
  return describeAnswers(answers).length > 0;
}

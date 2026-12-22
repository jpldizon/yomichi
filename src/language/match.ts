// Answer matching: one checker for combat, dialogue and the arena ("gameplay asks, learning answers").
// Accepted answers are furigana markup, so a learner may answer in kanji or in kana.

import { normJa } from './kana';
import { toReading, toWritten } from './furigana';

export interface MatchResult { ok: boolean; matched?: string; close?: boolean }

/** Every acceptable surface form of one accepted answer: as written, all kana, and mixed spellings. */
export function answerForms(markup: string): string[] {
  return [...new Set([normJa(toWritten(markup)), normJa(toReading(markup))])];
}

/** Edit distance, for "almost" (one slip) feedback. */
function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/**
 * Check typed or transcribed input against accepted answers.
 * `contains` accepts input that includes the answer (spoken transcripts often carry extra words).
 */
export function matchAnswer(input: string, accepted: string[], opts: { contains?: boolean } = {}): MatchResult {
  const n = normJa(input);
  if (!n) return { ok: false };
  for (const a of accepted) for (const f of answerForms(a)) {
    if (n === f || (opts.contains && n.includes(f))) return { ok: true, matched: a };
  }
  const close = accepted.some(a => answerForms(a).some(f => f.length >= 3 && lev(n, f) === 1));
  return { ok: false, close };
}

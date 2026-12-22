// Grading a spoken answer when the game knows what was expected (the offline speech test showed exact
// transcripts are unreliable but close ones are not). Compared in kana, so homophones like 駅/液 match.

import { answerForms } from '../language/match';
import { normJa } from '../language/kana';

export interface SpeechGrade { ok: boolean; uncertain: boolean; similarity: number; nearestWrong: number; matched?: string }

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const sim = (a: string, b: string) => !a || !b ? 0 : Math.max(0, 1 - lev(a, b) / Math.max(a.length, b.length));

/** Best similarity of a transcript (as written and as read) to any form of the given answers. */
function best(heard: string[], answers: string[]): [number, string | undefined] {
  let top = 0, which: string | undefined;
  for (const a of answers) for (const f of answerForms(a)) for (const h of heard) {
    // a transcript may carry extra words (ええと, filler): also compare the closest same-length window
    const s = Math.max(sim(h, f), windowSim(h, f));
    if (s > top) { top = s; which = a; }
  }
  return [top, which];
}
function windowSim(h: string, f: string): number {
  if (h.length <= f.length + 2) return 0;
  let top = 0;
  for (let i = 0; i + f.length <= h.length; i++) top = Math.max(top, sim(h.slice(i, i + f.length), f));
  return top * 0.95; // small discount for needing to skip words
}

export const THRESHOLD = { pass: 0.75, heardSomething: 0.45, margin: 0.05 };

/**
 * `heard` = the transcript as written plus its kana reading (the reading lets homophones match).
 * Correct: close enough to an accepted answer AND closer to it than to any wrong answer.
 * Uncertain: the transcript isn't close to any option at all (noise, clipped audio): retry, don't grade.
 */
export function gradeSpeech(heard: string[], accepted: string[], wrong: string[] = []): SpeechGrade {
  const forms = heard.map(normJa).filter(Boolean);
  if (!forms.length) return { ok: false, uncertain: true, similarity: 0, nearestWrong: 0 };
  const [s, matched] = best(forms, accepted);
  const [w] = wrong.length ? best(forms, wrong) : [0];
  if (s < THRESHOLD.heardSomething && w < THRESHOLD.heardSomething) return { ok: false, uncertain: true, similarity: s, nearestWrong: w };
  return { ok: s >= THRESHOLD.pass && s >= w + THRESHOLD.margin, uncertain: false, similarity: s, nearestWrong: w, matched };
}

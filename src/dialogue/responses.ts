// Response sets: what the player can say at a point in a conversation, typed or spoken.
// Several accepted wordings per response; matching is by kana, so 「お願いします」 and 「おねがいします」 agree.
// The meaning of a response (its intent and effects) is design data; this only decides which one was said.

import { matchAnswer } from '../language/match';
import { normJa } from '../language/kana';
import { toReading } from '../language/furigana';
import { gradeSpeech } from '../speech/grade';
import type { AnswerMode } from '../learning/learner';

export type Register = 'plain' | 'polite' | 'keigo' | 'kansai';
export interface Wording { text: string; register?: Register }      // furigana markup
export interface Response {
  id: string;
  wordings: Wording[];          // all the accepted ways to say it
  keys?: string[];              // learner items this response practises (evidence)
  effect?: { rel?: number; flags?: Record<string, string | number | boolean> };
}
export interface ResponseSet { id: string; expects?: Register; responses: Response[] }

export interface ResponseMatch {
  response?: Response;          // which response was said (if any)
  wording?: Wording;
  ok: boolean;                  // understood as a valid response
  registerMismatch: boolean;    // right meaning, wrong politeness for this situation
  close: boolean;               // near miss (typo, one sound off): worth a gentle "did you mean…"
  uncertain: boolean;           // speech too unclear to judge: retry, record nothing
  score: number;                // 0–1 language score for the evidence log
}

const none = (uncertain = false): ResponseMatch => ({ ok: false, registerMismatch: false, close: false, uncertain, score: 0 });

export function matchResponse(input: string | string[], set: ResponseSet, mode: AnswerMode): ResponseMatch {
  const all = set.responses.flatMap(r => r.wordings.map(w => ({ r, w })));
  let best: { r: Response; w: Wording; s: number; close: boolean } | null = null;
  if (mode === 'spoken') {
    const heard = Array.isArray(input) ? input : [input];
    for (const x of all) {
      const others = all.filter(y => y.r !== x.r).map(y => y.w.text);
      const g = gradeSpeech(heard, [x.w.text], others);
      if (g.uncertain) continue;
      if (!best || g.similarity > best.s) best = { ...x, s: g.ok ? g.similarity : Math.min(g.similarity, 0.74), close: !g.ok && g.similarity >= 0.6 };
    }
    if (!best) return none(true);
  } else {
    const text = Array.isArray(input) ? input[0] : input;
    if (!normJa(text)) return none();
    for (const x of all) {
      const m = matchAnswer(text, [x.w.text]);
      const s = m.ok ? 1 : m.close ? 0.8 : 0;
      if (s && (!best || s > best.s)) best = { ...x, s, close: !m.ok && !!m.close };
    }
    if (!best) return none();
  }
  const ok = best.s >= 0.75 && !best.close;
  const registerMismatch = ok && !!set.expects && !!best.w.register && best.w.register !== set.expects &&
    !(set.expects === 'polite' && best.w.register === 'keigo');   // too polite is never wrong
  return { response: best.r, wording: best.w, ok, registerMismatch, close: best.close, uncertain: false,
    score: ok ? (registerMismatch ? 0.5 : 1) : best.close ? 0.5 : 0 };
}

/** Readings of every wording, for showing hints or seeding a recognizer. */
export const wordingsAsKana = (set: ResponseSet) => set.responses.flatMap(r => r.wordings.map(w => toReading(w.text)));

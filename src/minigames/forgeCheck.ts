// Grammar Forge grading (pure, testable). Language correctness only: nothing here knows about combat.
import { toHira } from '../language/kana';

/** Stage 1: the right pieces chosen (order in Japanese is flexible, so order is reported, not failed). */
export function checkBuild(chosen: number[], nPieces: number): { ok: boolean; natural: boolean } {
  const ok = chosen.length === nPieces && [...chosen].sort((a, b) => a - b).every((v, i) => v === i);
  return { ok, natural: ok && chosen.every((v, i) => v === i) };
}

export type ParticleGrade = 'exact' | 'ok' | 'wrong';
/**
 * Stage 3: a particle against the sentence's own. Genuinely interchangeable pairs are accepted but not
 * counted as exact: に/へ (and まで) for a destination with a motion verb, and は/が (topic vs subject;
 * both are grammatical, the nuance differs).
 */
export function gradeParticle(expected: string, given: string, motion: boolean): ParticleGrade {
  if (given === expected) return 'exact';
  const dest = ['に', 'へ', 'まで'];
  if (motion && dest.includes(expected) && dest.includes(given)) return 'ok';
  const wa = ['は', 'が'];
  if (wa.includes(expected) && wa.includes(given)) return 'ok';
  if ((expected === 'には' && given === 'へは') || (expected === 'へは' && given === 'には')) return motion ? 'ok' : 'wrong';
  return 'wrong';
}

/** Stage 2: the typed conjugation (kana) against the sentence's predicate. */
export function checkConj(typed: string, conjR: string, conj: string): { ok: boolean; stemOk: boolean } {
  const t = toHira(typed.replace(/\s/g, ''));
  const ok = t === toHira(conjR) || typed === conj;
  // right verb, wrong form: the first two kana agree (feedback only)
  const stemOk = !ok && t.length >= 2 && toHira(conjR).startsWith(t.slice(0, 2));
  return { ok, stemOk };
}

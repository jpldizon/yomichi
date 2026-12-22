// The live learning session: one learner model and generator for the whole game, loaded from and
// saved to IndexedDB. Gameplay reports every answer here.

import { Learner, newLearnerState, type LearnerState, type AnswerMode, type EvidenceContext } from './learner';
import { Generator, type GenChallenge, type DefenseChallenge } from './generator';
import { loadSlot, saveSlot, requestPersistence } from '../save/db';
import { CURRICULUM } from '../content/curriculum';
import type { BranchId } from '../combat/branches';

const SLOT = 'learner';
let learner = new Learner();
let generator = new Generator(learner);
let saveTimer = 0;

export async function loadLearning(): Promise<void> {
  const saved = await loadSlot<LearnerState>(SLOT);
  learner = new Learner(saved && saved.v === 1 ? { ...newLearnerState(), ...saved } : newLearnerState());
  generator = new Generator(learner);
  requestPersistence();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void saveNow(); });
  window.addEventListener('pagehide', () => { void saveNow(); });
}

export const getLearner = () => learner;
export const challengeFor = (branch: BranchId): GenChallenge => generator.forBranch(branch);
export const defenseFor = (nDecoys: number): DefenseChallenge => generator.forDefense(nDecoys);

/** Report a kanji defense: a correct slice (parry or block) is knowledge, a decoy is a miss, a timeout is neither. */
export function recordDefense(d: DefenseChallenge, outcome: 'correct' | 'wrong' | 'timeout', ms: number) {
  if (outcome === 'timeout') learner.note(d.key, { ctx: 'combat', mode: 'choice', ms });
  else learner.review(d.key, { ok: outcome === 'correct', ms, ctx: 'combat', mode: 'choice', sig: d.sig });
  saveSoon();
}

export function saveNow() { window.clearTimeout(saveTimer); return saveSlot(SLOT, learner.state); }
function saveSoon() { window.clearTimeout(saveTimer); saveTimer = window.setTimeout(() => void saveNow(), 600); }

/** Report an answer from anywhere in the game. */
export function recordAnswer(c: GenChallenge, r: { correct: boolean; ms: number; spoken: boolean }, ctx: EvidenceContext = 'combat') {
  const mode: AnswerMode = c.kind === 'speak' ? (r.spoken ? 'spoken' : 'tiles') : c.mode;
  learner.review(c.key, { ok: r.correct, ms: r.ms, ctx, mode, sig: c.sig });
  saveSoon();
}

// adaptive furigana: hide the reading over a kanji run once a word written with it is learned
const runToKeys = new Map<string, string[]>();
for (const v of CURRICULUM.vocab) {
  const run = v.w.match(/^[\u4e00-\u9fff々]+/)?.[0];
  if (!run) continue;
  const ks = runToKeys.get(run) ?? []; ks.push(`reading|${v.id}`, `vocab|${v.id}`); runToKeys.set(run, ks);
}
export function knowsKanjiRun(run: string): boolean {
  return (runToKeys.get(run) ?? []).some(k => learner.isLearned(k));
}

// test hook for scripted playthroughs
(window as unknown as { yomichiLearning: unknown }).yomichiLearning = { getLearner: () => learner, challengeFor, recordAnswer, saveNow };

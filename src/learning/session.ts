// The live learning session: one learner model and generator for the whole game, loaded from and
// saved to IndexedDB. Gameplay reports every answer here.

import { Learner, newLearnerState, type LearnerState, type AnswerMode, type EvidenceContext } from './learner';
import type { ChallengeOutcome, PartResult } from './outcome';
import { Generator, type GenChallenge, type DefenseChallenge, type ForgeChallenge, type GaeshiRow } from './generator';
import { loadSlot, saveSlot, requestPersistence } from '../save/db';
import { World, newWorld, type WorldState } from '../dialogue/world';
import { CURRICULUM } from '../content/curriculum';
import type { BranchId } from '../combat/branches';
import { settings } from '../core/settings';

const SLOT = 'learner';
const WIPE_KEY = 'yomichi.learnerWipe', WIPE_ID = '2026-12-23';
let learner = new Learner();
let world = new World();
let generator = new Generator(learner);
let saveTimer = 0;

export async function loadLearning(): Promise<void> {
  const saved = await loadSlot<LearnerState>(SLOT);
  learner = new Learner(saved && saved.v === 1 ? { ...newLearnerState(), ...saved } : newLearnerState());
  // one-time wipe of everything recorded while the game was being built and tested (JP, 23 Dec 2026)
  try {
    if (localStorage.getItem(WIPE_KEY) !== WIPE_ID) { learner = new Learner(newLearnerState()); await saveSlot(SLOT, learner.state); localStorage.setItem(WIPE_KEY, WIPE_ID); }
  } catch { /* storage unavailable */ }
  const w = await loadSlot<WorldState>('world');
  world = new World(w && w.v === 1 ? { ...newWorld(), ...w } : newWorld());
  generator = new Generator(learner);
  requestPersistence();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void saveNow(); });
  window.addEventListener('pagehide', () => { void saveNow(); });
}

export const getLearner = () => learner;
/**
 * Combat uses only words whose ofuda ink is set, once any exist. In Playtest mode ofuda made this session count
 * until the app closes (they're never saved), so a test session can learn and then fight with what it learned.
 */
let answered: (() => void) | null = null;
/** For a boss fight: ask only these keys (words and grammar) while there are any left. */
export function askOnly(keys: (() => string[]) | null) { generator.only = keys; }
/** For a boss fight: hear every graded answer, even in Playtest mode. */
let watcher: ((parts: PartResult[]) => void) | null = null;
export const watchAnswers = (f: typeof watcher) => { watcher = f; };
export function setEligibility(words: () => string[], fresh: () => string[] = () => [], onAnswer?: () => void) {
  generator.eligibleWords = words; generator.freshWords = fresh; answered = onAnswer ?? null;
}
/** Erase all learning progress (settings button). */
export async function resetLearning() { const e = generator.eligibleWords, f = generator.freshWords; learner = new Learner(newLearnerState()); generator = new Generator(learner); generator.eligibleWords = e; generator.freshWords = f; await saveSlot(SLOT, learner.state); }
export const getWorld = () => world;
export const challengeFor = (branch: BranchId): GenChallenge => generator.forBranch(branch);
export const gaeshiRow = (kind: GaeshiRow['kind'], hard = false): GaeshiRow => generator.forGaeshi(kind, hard);
export const reviewWord = (not?: Set<string>) => generator.reviewWord(not);
/** How well one side of a word (its meaning, or `|listen`, `|kana`, `|use`…) is remembered; null if never asked. */
export const facetRecall = (key: string): number | null => learner.seen(key) ? learner.recall(key) : null;
export const forgeFor = (): ForgeChallenge => generator.forForge();
export const defenseFor = (nDecoys: number): DefenseChallenge => generator.forDefense(nDecoys);

/** Report a kanji defense: a correct slice (parry or block) is knowledge, a decoy is a miss, a timeout is neither. */
export function recordDefense(d: DefenseChallenge, outcome: 'correct' | 'wrong' | 'timeout', ms: number) {
  if (settings.playtest) return;              // playtest mode: nothing counts as learning progress
  if (outcome === 'timeout') learner.note(d.key, { ctx: 'combat', mode: 'choice', ms });
  else learner.review(d.key, { ok: outcome === 'correct', ms, ctx: 'combat', mode: 'choice', sig: d.sig });
  saveSoon();
}

export function saveNow() { window.clearTimeout(saveTimer); return Promise.all([saveSlot(SLOT, learner.state), saveSlot('world', world.state)]).then(() => undefined); }
function saveSoon() { window.clearTimeout(saveTimer); saveTimer = window.setTimeout(() => void saveNow(), 600); }

/**
 * Report any activity's language result (combat, dialogue, arena). Each part is graded on its own;
 * unclear speech is not graded at all (the player retries). Execution scores never reach the learner model.
 */
export function recordOutcome(o: ChallengeOutcome, ctx: EvidenceContext) {
  const L = o.language; if (!L.uncertain) watcher?.(L.parts);
  if (L.uncertain || settings.playtest) return;
  const each = L.ms / Math.max(1, L.parts.length);
  for (const p of L.parts) learner.review(p.key, { ok: p.ok, score: p.score, hinted: L.assisted, ms: each, ctx, mode: L.mode, sig: p.sig });
  saveSoon(); if (ctx !== 'study') answered?.();
}

/** Combat's single-answer challenges, reported through the shared outcome. */
export function recordAnswer(c: GenChallenge, r: { correct: boolean; ms: number; spoken: boolean; assisted?: boolean }, ctx: EvidenceContext = 'combat') {
  const mode: AnswerMode = c.kind === 'speak' ? (r.spoken ? 'spoken' : 'tiles') : c.mode;
  recordOutcome({ language: { parts: [{ key: c.key, ok: r.correct, sig: c.sig }], mode, assisted: !!r.assisted, ms: r.ms } }, ctx);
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
(window as unknown as { yomichiLearning: unknown }).yomichiLearning = { getLearner: () => learner, getWorld: () => world, challengeFor, recordAnswer, recordOutcome, saveNow };

/** Evidence from an Ofuda Workshop session (each step is its own facet and answer mode). */
export function recordWorkshop(ev: { parts: PartResult[]; mode: 'choice' | 'typed' | 'tiles' | 'spoken'; ms: number }[]) {
  for (const e of ev) recordOutcome({ language: { parts: e.parts, mode: e.mode, assisted: e.mode === 'tiles', ms: e.ms } }, 'study');
}

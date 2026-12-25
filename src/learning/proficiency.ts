// Proficiency estimates, reported as two separate measures (Confirmed): JLPT N2 readiness per domain,
// and CEFR B1 practical communication from practical tasks. Reaction speed is shown apart and never
// enters either measure.

import { Learner, type Domain } from './learner';
import { pool } from './generator';

export interface LevelCell { lv: number; total: number; seen: number; learned: number; known: number }
export interface DomainReport { domain: Domain; label: string; levels: LevelCell[]; readiness: number; estimate: string; note?: string; fluencyMs: number | null }
export interface B1Report { tasks: number; success: number; measured: boolean; spokenMastered: number; speakingItems: number }

const DOMAINS: [Domain, string][] = [
  ['vocab', 'Vocabulary'], ['kanji', 'Kanji'], ['reading', 'Reading'], ['grammar', 'Grammar'],
  ['conj', 'Conjugation'], ['listening', 'Listening'],
];  // speaking is not here: the JLPT doesn't test it. It's reported with B1 communication instead.

export function domainReports(L: Learner): DomainReport[] {
  return DOMAINS.map(([d, label]) => {
    const levels: LevelCell[] = [5, 4, 3, 2, 1].map(lv => {
      if (d === 'conj') return conjForms(L, lv);
      const keys = pool(d, lv).map(id => `${d}|${id}`);
      return { lv, total: keys.length, seen: keys.filter(k => L.seen(k)).length, learned: keys.filter(k => L.isLearned(k)).length, known: keys.filter(k => L.isKnown(k)).length };
    });
    const n2 = levels.filter(c => c.lv > 1), total = n2.reduce((a, c) => a + c.total, 0), learned = n2.reduce((a, c) => a + c.learned, 0);   // N2 readiness leaves N1 out
    // estimated level: the hardest level such that it and every easier level are at least 60% learned
    let estimate = 'Starting N5';
    for (const c of levels) { if (c.total && c.learned / c.total >= 0.6) estimate = `N${c.lv}`; else break; }
    const missing = n2.filter(c => !c.total).map(c => `N${c.lv}`);
    return { domain: d, label, levels, readiness: total ? learned / total : 0, estimate, fluencyMs: L.fluencyMs(d), note: missing.length ? `content for ${missing.join(', ')} still to be written` : undefined };
  });
}

/** Conjugation is counted by form: a form is learned once it is right on 3 different verbs. */
function conjForms(L: Learner, lv: number): LevelCell {
  const byForm = new Map<string, string[]>();
  for (const id of pool('conj', lv)) { const f = id.split('|')[1]; (byForm.get(f) ?? byForm.set(f, []).get(f)!).push(`conj|${id}`); }
  const forms = [...byForm.values()];
  const count = (fn: (k: string) => boolean, need: number) => forms.filter(ks => ks.filter(fn).length >= need).length;
  return { lv, total: forms.length, seen: count(k => L.seen(k), 1), learned: count(k => L.isLearned(k), 3), known: count(k => L.isKnown(k), 3) };
}

/** B1 practical communication: success on practical tasks (conversations, arena situations). */
export function b1Report(L: Learner): B1Report {
  const ev = L.state.evidence.filter(e => (e.ctx === 'conversation' || e.ctx === 'arena') && e.note !== 'timeout');
  const speakingKeys = [5, 4, 3, 2, 1].flatMap(lv => pool('speaking', lv).map(id => `speaking|${id}`));
  return { tasks: ev.length, success: ev.length ? ev.filter(e => e.ok).length / ev.length : 0, measured: ev.length >= 20,
    spokenMastered: speakingKeys.filter(k => L.isSpokenMastered(k)).length, speakingItems: speakingKeys.length };
}

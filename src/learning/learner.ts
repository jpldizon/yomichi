// Learner model: per-item memory (FSRS-4.5), an evidence log of every answer, and proficiency kept
// separate from reaction speed (22 Dec 2026 decision). Ported and adapted from the Yomu prototype.
//
// Keys are `<domain>|<item id>[|<facet>]`, e.g. `vocab|v:駅`, `listening|s:12`, `grammar|g:～たい`,
// `conj|v:食べる|te`. The same word can be known for reading but not yet by ear.

import { forget, initD, initS, nextD, sForget, sRecall, intervalDays, type Grade } from './fsrs';

export type Domain = 'reading' | 'listening' | 'grammar' | 'speaking' | 'vocab' | 'conj' | 'kanji' | 'forge';
/** Where the answer happened. Combat answers count fully; conversation and arena answers are practical use. */
export type EvidenceContext = 'combat' | 'conversation' | 'arena' | 'study';
/** How it was answered. Recognition (choice, tiles) moves memory less than recall (typed, spoken). */
export type AnswerMode = 'choice' | 'typed' | 'spoken' | 'tiles';

export interface ItemMem {
  S: number; D: number;        // stability (days), difficulty (1..10)
  last: number; first: number; // ms timestamps
  reps: number; lapses: number;
  hist: string;                // last grades as digits 1..4
  ctx: string[];               // recent context signatures (format + sentence), for no-repeat variety
  spoken: number;              // correct answers given by voice (spoken-mastery evidence only)
}

export interface Evidence {
  t: number; key: string; ctx: EvidenceContext; mode: AnswerMode; ok: boolean; ms: number;
  kind?: 'recognition' | 'production' | 'spoken' | 'assisted'; // how the answer was produced
  score?: number;   // partial credit 0..1 when not simply right or wrong
  note?: 'timeout';
}

export interface LearnerState {
  v: 1;
  items: Record<string, ItemMem>;
  ck: number;                          // personal forgetting calibration (log of time scale)
  evidence: Evidence[];                // bounded log, newest last
  fluency: Partial<Record<Domain, number[]>>; // recent correct-answer times (ms), per domain: speed, kept apart
  frontier: Partial<Record<Domain, number>>;  // the JLPT level new material comes from (5..2)
  streak: Partial<Record<Domain, number>>;    // consecutive first-sight successes, for fast placement
  name?: string;                       // the player's name, once an NPC has learned it
}

export const newLearnerState = (): LearnerState => ({ v: 1, items: {}, ck: 0, evidence: [], fluency: {}, frontier: {}, streak: {} });

const DAY = 864e5, EVIDENCE_MAX = 3000;
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
export const domainOf = (key: string) => key.split('|')[0] as Domain;

/** How much a correct answer of this kind moves stability (1 = full recall evidence). */
const MODE_WEIGHT: Record<AnswerMode, number> = { typed: 1, spoken: 1, choice: 0.6, tiles: 0.6 };

export class Learner {
  constructor(public state: LearnerState = newLearnerState(), private clock: () => number = () => Date.now()) {}

  private K() { return Math.exp(this.state.ck || 0); }
  private elapsedDays(it: ItemMem, t: number) { return (t - it.last) / DAY * this.K(); }

  /** Probability of recalling the item now (0 for unseen). */
  recall(key: string, t = this.clock()): number {
    const it = this.state.items[key];
    return it && it.S > 0 ? forget(this.elapsedDays(it, t), it.S) : 0;
  }
  seen(key: string) { return !!this.state.items[key]; }
  /** Learned: reviewed, last answer not a lapse, stability at least a day. */
  isLearned(key: string) { const it = this.state.items[key]; return !!it && it.reps > 0 && it.S / this.K() >= 1 && !it.hist.endsWith('1'); }
  /** Known: stability of three weeks or more. */
  isKnown(key: string) { const it = this.state.items[key]; return !!it && it.S / this.K() >= 21; }
  /** Spoken mastery needs real spoken evidence, never tiles or typing (Speaking Mode honesty). */
  isSpokenMastered(key: string) { const it = this.state.items[key]; return !!it && it.spoken >= 2 && this.isLearned(key); }
  recentContexts(key: string) { return this.state.items[key]?.ctx ?? []; }

  /**
   * Record one answer. Correctness and hints set the grade; speed never does (it goes to fluency).
   * Returns the FSRS grade used.
   */
  review(key: string, o: { ok: boolean; hinted?: boolean; ms?: number; ctx: EvidenceContext; mode: AnswerMode; sig?: string; t?: number; score?: number }): Grade {
    const t = o.t ?? this.clock();
    let it = this.state.items[key];
    const firstSight = !it || it.reps === 0;
    if (!it) it = this.state.items[key] = { S: 0, D: 0, last: t, first: t, reps: 0, lapses: 0, hist: '', ctx: [], spoken: 0 };
    let g: Grade = o.ok ? 3 : (o.score ?? 0) >= 0.5 ? 2 : 1;   // half right or better is 'hard', not a lapse
    if (o.hinted && g > 2) g = 2;
    const S = it.S, D = it.D;
    let nS: number, nD: number, r = 1;
    if (!(S > 0)) { nS = initS(o.hinted ? 1 : g); nD = initD(g); }
    else {
      r = forget(this.elapsedDays(it, t), S);
      nD = nextD(D, g);
      nS = g === 1 ? sForget(D, S, r) : sRecall(D, S, r, g);
      if (g === 1) it.lapses++;
    }
    if (o.ok && S > 0) nS = S + (nS - S) * MODE_WEIGHT[o.mode];      // recognition counts for less
    if (o.hinted && S > 0) nS = Math.min(nS, S);                      // hints never raise stability
    if (S > 0 && !o.hinted) this.state.ck = r3(clamp(this.state.ck + 0.02 * (r - (g > 1 ? 1 : 0)), -1.4, 1.4));
    it.S = r3(clamp(nS, 0.01, 36500)); it.D = r3(nD); it.last = t; it.reps++;
    it.hist = (it.hist + g).slice(-8);
    if (o.sig) it.ctx = [...it.ctx.filter(c => c !== o.sig), o.sig].slice(-6);
    if (o.ok && o.mode === 'spoken') it.spoken++;

    const d = domainOf(key);
    if (o.ok && o.ms && o.ms > 0) {
      const f = this.state.fluency[d] ?? (this.state.fluency[d] = []);
      f.push(Math.round(Math.min(o.ms, 120000))); if (f.length > 50) f.shift();
    }
    if (firstSight) this.state.streak[d] = o.ok ? (this.state.streak[d] ?? 0) + 1 : 0;
    const kind = o.hinted || o.mode === 'tiles' ? 'assisted' : o.mode === 'spoken' ? 'spoken' : o.mode === 'typed' ? 'production' : 'recognition';
    this.state.evidence.push({ t, key, ctx: o.ctx, mode: o.mode, ok: o.ok, ms: Math.round(o.ms ?? 0), kind, ...(o.score !== undefined && o.score !== (o.ok ? 1 : 0) ? { score: o.score } : {}) });
    if (this.state.evidence.length > EVIDENCE_MAX) this.state.evidence.splice(0, this.state.evidence.length - EVIDENCE_MAX);
    return g;
  }

  /**
   * Log an attempt that says nothing about knowledge (the defense window ran out before any answer):
   * kept in the evidence log, but memory and difficulty are untouched, so physical reaction speed
   * never makes Japanese look weaker.
   */
  note(key: string, o: { ctx: EvidenceContext; mode: AnswerMode; ms?: number; t?: number }) {
    this.state.evidence.push({ t: o.t ?? this.clock(), key, ctx: o.ctx, mode: o.mode, ok: false, ms: Math.round(o.ms ?? 0), note: 'timeout' });
    if (this.state.evidence.length > EVIDENCE_MAX) this.state.evidence.splice(0, this.state.evidence.length - EVIDENCE_MAX);
  }

  /** Items under the retention target, weakest first. */
  due(keys: Iterable<string>, t = this.clock(), retention = 0.9): string[] {
    const out: [string, number][] = [];
    for (const k of keys) { const it = this.state.items[k]; if (it && it.S > 0) { const r = this.recall(k, t); if (r < retention) out.push([k, r]); } }
    return out.sort((a, b) => a[1] - b[1]).map(x => x[0]);
  }

  /** Days until an item next drops below the retention target. */
  nextDueDays(key: string) { const it = this.state.items[key]; return it ? intervalDays(it.S / this.K()) : 0; }

  /** Median correct-answer time in a domain: reaction speed, reported separately from proficiency. */
  fluencyMs(d: Domain): number | null {
    const f = this.state.fluency[d]; if (!f?.length) return null;
    const s = [...f].sort((a, b) => a - b); return s[Math.floor(s.length / 2)];
  }
}

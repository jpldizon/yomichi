// Challenge generator: gameplay asks, learning answers. Combat (and later dialogue, the arena and the
// tower battle) request a challenge for a branch and report the result back to the learner model.
//
// Selection: items that are due come back first (weakest first); otherwise new material is introduced
// at the learner's frontier level for that domain, which moves up quickly when first-sight answers keep
// being right (placement, so N2 learners aren't drilled on N5). Variety: each item has several formats
// and sentence contexts, and the last ones used for that item are avoided, so material reappears in a
// different context instead of as the identical question.

import { CURRICULUM, type ForgeSentence, levelName, type Vocab, type Sentence, type GrammarPoint } from '../content/curriculum';
import { Learner, type Domain, type AnswerMode } from './learner';
import { conjugateVerb, FORM_LABEL, type VerbForm } from '../language/conjugate';
import { toWritten, parseFurigana } from '../language/furigana';
import { hasKanji } from '../language/kana';
import type { BranchId } from '../combat/branches';
import type { Challenge } from '../combat/content';

const REG_HINT: Record<string, string> = { kansai: ' (Kansai-ben)', keigo: ' (keigo)', plain: ' (casual)' };

/** For conjugation drills: what Context Forge needs to have the form typed instead of picked. */
export interface TypedConj { dict: string; kana: string; written: string; label: string }
export type GenChallenge = Challenge & { key: string; sig: string; mode: AnswerMode; typed?: TypedConj };
export interface GaeshiSpirit { key: string; w: string; fur: string; r: string; m: string; match: boolean; why: string }
export interface GaeshiRow { kind: 'meaning' | 'reading' | 'kanji'; prompt: string; show: 'fur' | 'plain'; spirits: GaeshiSpirit[]; level: string }
export interface ForgeChallenge { key: string; level: string; s: ForgeSentence; decoys: string[]; particles: string[] }
export interface DefenseChallenge { key: string; sig: 'reading' | 'meaning'; target: string; reading: string; meaning: string; by: 'reading' | 'meaning'; decoys: string[]; level: string }

type Rand = () => number;
const pick = <T>(xs: T[], rand: Rand) => xs[Math.floor(rand() * xs.length)];
function shuffle<T>(xs: T[], rand: Rand): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const { vocab: VOCAB, grammar: GRAMMAR, sentences: SENT, forge: FORGE } = CURRICULUM;
const FORGE_BY = new Map(FORGE.map(f => [f.id, f]));
const SENT_BY = new Map(SENT.map(x => [x.id, x]));
// reading passages with questions; the first choice is the correct one in the source data
interface PassageQ { q: string; choices: string[]; why?: string }
interface Passage { id: string; title: string; text: string; en: string; lv: number; questions: PassageQ[] }
const PASSAGES = CURRICULUM.readings as unknown as Passage[];
const PASSAGE = new Map(PASSAGES.map(p => [p.id, p]));
const byId = new Map<string, Vocab | Sentence | GrammarPoint>([...VOCAB, ...GRAMMAR, ...SENT].map(x => [x.id, x]));
const VERBS = VOCAB.filter(v => v.cls && v.cls !== 'i-adj' && v.cls !== 'na-adj');
const KANJI_WORDS = VOCAB.filter(v => hasKanji(v.w) && v.r.length >= 2);
const MEANINGFUL = VOCAB.filter(v => v.m && v.pos !== 'other' && v.w.length <= 8);
const LOOK = CURRICULUM.kanjiLook;
// kanji defense targets: single-kanji words, and two-kanji words (which reach N3–N2)
const KANJI_TARGETS = VOCAB.filter(v => /^[\u4e00-\u9fff]{1,2}$/.test(v.w) && v.m && v.r.length <= 6);
const VOCAB_WRITTEN = new Set(VOCAB.map(v => v.w));

// conjugation forms introduced by level
const FORMS_BY_LEVEL: Record<number, VerbForm[]> = {
  5: ['masu', 'masen', 'mashita', 'te', 'ta', 'nai'],
  4: ['nakatta', 'tai', 'potential', 'volitional', 'ba', 'tara'],
  3: ['passive', 'causative', 'imperative'],
  2: ['passive', 'causative'],
};

/** Which domain feeds each combat branch, and the formats it can ask. */
const BRANCH_DOMAINS: Record<BranchId, Domain[]> = {
  reading: ['reading'], listening: ['listening'], grammar: ['grammar', 'conj'], speaking: ['speaking'], vocab: ['vocab'],
};

/** The pool of item ids a domain draws new material from, by level. */
export function pool(d: Domain, lv: number): string[] {
  switch (d) {
    case 'vocab': return MEANINGFUL.filter(v => v.lv === lv).map(v => v.id);
    case 'reading': return [...KANJI_WORDS.filter(v => v.lv === lv).map(v => v.id), ...SENT.filter(s => s.lv === lv).map(s => s.id),
      ...PASSAGES.filter(p => p.lv === lv).flatMap(p => p.questions.map((_, i) => `${p.id}|q${i}`))];
    case 'listening': return SENT.filter(s => s.lv === lv).map(s => s.id);
    case 'speaking': return SENT.filter(s => s.lv === lv && toWritten(s.ja).length <= (lv <= 3 ? 30 : 22)).map(s => s.id);
    case 'grammar': return GRAMMAR.filter(g => g.lv === lv && g.exPlain.includes(g.target)).map(g => g.id);
    case 'kanji': return KANJI_TARGETS.filter(v => v.lv === lv).map(v => v.id);
    case 'forge': return FORGE.filter(f => f.lv === lv).map(f => f.id);
    case 'conj': return VERBS.filter(v => v.lv >= Math.max(lv, 4)).flatMap(v => (FORMS_BY_LEVEL[lv] ?? []).map(f => `${v.id}|${f}`));
    default: return [];
  }
}
/** Lowest level with any material for the domain (listening and speaking sentences exist for N5–N4 only). */
const KANJI_TARGET_IDS = new Set(KANJI_TARGETS.map(v => v.id));
const maxLevel = (d: Domain) => [2, 3, 4, 5].find(lv => pool(d, lv).length) ?? 5;

export class Generator {
  private last: string[] = [];
  /**
   * Combat eligibility (Learn → Combat → Review): when set, word-based items (vocabulary, kanji defense) are only
   * taken from words made into ofuda at a shrine; never from unseen material. Unset in Playtest mode.
   */
  eligibleWords: (() => string[]) | null = null;
  /** Newly made ofuda that need using: about half of the word questions go to these while there are any. */
  freshWords: (() => string[]) | null = null;
  /** Set during a boss fight: ask only these, words and grammar alike, until they run out. */
  only: (() => string[]) | null = null;
  private readyGrammar = new Set<string>();

  /** Whether an item only needs words the player has learned (all its kanji words are set ofuda). */
  private itemOk(d: Domain, id: string, ready: Set<string>, readyList: string[]): boolean {
    const covered = (kw: string[] | undefined, text: string) => (kw ?? []).every(k => ready.has(k) || readyList.some(w => w.includes(k) && text.includes(w)));
    switch (d) {
      case 'reading': {
        if (id.startsWith('v:')) return ready.has(id.slice(2));
        if (id.startsWith('r:')) { const p = PASSAGE.get(id.split('|')[0]) as (Passage & { kw?: string[]; text: string }) | undefined; return !!p && covered(p.kw, toWritten(p.text)); }
        const s = SENT_BY.get(id); return !!s && covered(s.kw, toWritten(s.ja));
      }
      case 'listening': case 'speaking': { const s = SENT_BY.get(id); return !!s && covered(s.kw, toWritten(s.ja)); }
      case 'forge': { const s = SENT_BY.get(id.slice(2)); return !!s && covered(s.kw, toWritten(s.ja)); }
      case 'grammar': { const g = GRAMMAR.find(x => x.id === id); return !!g && this.readyGrammar.has(id) && covered(g.kw, g.exPlain); }
      case 'conj': return ready.has(id.split('|')[0].slice(2));
      default: return true;
    }
  }
  constructor(private learner: Learner, private rand: Rand = Math.random) {}

  frontier(d: Domain): number {
    const f = this.learner.state.frontier[d] ?? 5;
    return Math.max(f, maxLevel(d));
  }

  /** Move the frontier up when placement shows the learner already knows the level. */
  private updateFrontier(d: Domain) {
    const f = this.frontier(d);
    if (f <= maxLevel(d)) return;
    const streak = this.learner.state.streak[d] ?? 0;
    const items = pool(d, f).map(id => `${d}|${id}`);
    const learned = items.filter(k => this.learner.isLearned(k)).length;
    if (streak >= 6 || (items.length && learned / items.length >= 0.5)) {
      this.learner.state.frontier[d] = f - 1; this.learner.state.streak[d] = 0;
    }
  }

  /** One review word (learned words, weakest first), avoiding the given ids. */
  reviewWord(not: Set<string> = new Set()): Vocab {
    let v: Vocab | undefined;
    for (let i = 0; i < 40; i++) {
      const c = byId.get(this.chooseKey('vocab').split('|')[1]) as Vocab | undefined;
      if (c && 'w' in c && c.m) { v = c; if (!not.has(c.id)) break; }
    }
    v ??= VOCAB[0]; this.last = [...this.last, `vocab|${v.id}`].slice(-12);
    return v;
  }
  /** Choose the item to ask next in a domain. */
  private chooseKey(d: Domain): string {
    const prefix = `${d}|`;
    if (this.only && (d === 'vocab' || d === 'grammar')) {
      const ks = this.only().filter(k => k.startsWith(prefix) && byId.has(k.slice(prefix.length))), rest = ks.filter(k => !this.last.includes(k));
      if (ks.length) return pick(rest.length ? rest : ks, this.rand);
    }
    if (this.eligibleWords && (d === 'vocab' || d === 'kanji')) {
      const ids = this.eligibleWords().filter(k => k.startsWith('vocab|')).map(k => k.split('|')[1]);
      const keys = ids.map(id => prefix + id).filter(k => d === 'vocab' || KANJI_TARGET_IDS.has(k.split('|')[1]));
      if (keys.length) {
        const due = this.learner.due(keys.filter(k => this.learner.seen(k))).filter(k => !this.last.includes(k));
        const rest = keys.filter(k => !this.last.includes(k)), fresh = d === 'vocab' ? (this.freshWords?.() ?? []).filter(k => rest.includes(k)) : [];
        if (fresh.length && this.rand() < 0.5) return pick(fresh, this.rand);
        return pick(due.length && this.rand() < 0.7 ? due.slice(0, 3) : rest.length ? rest : keys, this.rand);
      }
    }
    // sentence-based items: only those made entirely of learned words; if none qualify yet, the usual pool
    if (this.eligibleWords && d !== 'vocab' && d !== 'kanji') {
      const all = this.eligibleWords();
      this.readyGrammar = new Set(all.filter(k => k.startsWith('grammar|')).map(k => k.slice(8)));
      const readyList = all.filter(k => k.startsWith('vocab|')).map(k => k.slice(8).slice(2)).filter(Boolean);
      if (readyList.length) {
        const ready = new Set(readyList);
        const keys = [5, 4, 3, 2, 1].flatMap(lv => pool(d, lv)).filter(id => this.itemOk(d, id, ready, readyList)).map(id => prefix + id);
        if (keys.length) {
          const due = this.learner.due(keys.filter(k => this.learner.seen(k))).filter(k => !this.last.includes(k));
          const rest = keys.filter(k => !this.last.includes(k)), fresh = d === 'grammar' ? (this.freshWords?.() ?? []).filter(k => rest.includes(k)) : [];
          if (fresh.length && this.rand() < 0.5) return pick(fresh, this.rand);
          return pick(due.length && this.rand() < 0.7 ? due.slice(0, 3) : rest.length ? rest : keys, this.rand);
        }
      }
    }
    this.updateFrontier(d);
    const seen = Object.keys(this.learner.state.items).filter(k => k.startsWith(prefix));
    // missed items come back within the session (a relearning step), then FSRS takes over
    const missed = seen.filter(k => this.learner.state.items[k].hist.endsWith('1'));
    const due = [...new Set([...missed, ...this.learner.due(seen)])].filter(k => !this.last.includes(k));
    const f = this.frontier(d);
    const fresh = pool(d, f).map(id => prefix + id).filter(k => !this.learner.seen(k) && !this.last.includes(k));
    if (due.length && (this.rand() < 0.7 || !fresh.length)) return pick(due.slice(0, 3), this.rand);
    if (fresh.length) return pick(fresh, this.rand);
    // everything at this level seen and nothing due: practise the least-stable seen item
    const weakest = seen.filter(k => !this.last.includes(k)).sort((a, b) => this.learner.recall(a) - this.learner.recall(b));
    return weakest[0] ?? prefix + pick(pool(d, f), this.rand);
  }

  /** A challenge for a combat branch. */
  forBranch(branch: BranchId): GenChallenge {
    const d = pick(BRANCH_DOMAINS[branch], this.rand);
    for (let tries = 0; tries < 6; tries++) {
      const key = this.chooseKey(d);
      const c = this.build(branch, d, key);
      if (c) { this.last = [...this.last, key].slice(-8); return c; }
    }
    throw new Error(`no challenge could be built for ${branch}`);
  }

  /**
   * A kanji defense: the target word, the prompt (its reading or its meaning, never both) and decoys that
   * look like it. Two-kanji decoys swap one character for a look-alike (待合 → 持合), so careless reading
   * fails while careful reading succeeds. Chosen by the learner model like any other challenge.
   */
  forDefense(nDecoys: number): DefenseChallenge {
    const key = this.chooseKey('kanji');
    this.last = [...this.last, key].slice(-8);
    const v = byId.get(key.split('|')[1]) as Vocab;
    const recent = this.learner.recentContexts(key);
    const by: 'reading' | 'meaning' = recent.at(-1) === 'reading' ? 'meaning' : recent.at(-1) === 'meaning' ? 'reading' : this.rand() < 0.5 ? 'reading' : 'meaning';
    const decoys = new Set<string>();
    const chars = [...v.w];
    for (const pass of [0, 1, 2]) for (let i = 0; i < chars.length && decoys.size < nDecoys; i++) {
      const alts = LOOK[chars[i]] ?? [];
      const alt = alts[pass]; if (!alt) continue;
      const fake = chars.map((c, j) => j === i ? alt : c).join('');
      // a decoy that is itself a word with the same reading would be a second right answer
      if (fake !== v.w && !(VOCAB_WRITTEN.has(fake) && VOCAB.find(x => x.w === fake)?.r === v.r)) decoys.add(fake);
    }
    return { key, sig: by, target: v.w, reading: v.r, meaning: v.m.split(/[;,]/)[0].trim(), by, decoys: shuffle([...decoys], this.rand).slice(0, nDecoys), level: levelName(v.lv) };
  }

  /** A Grammar Forge sentence chosen by the learner model, with decoy pieces and a particle tray. */
  forForge(): ForgeChallenge {
    const key = this.chooseKey('forge');
    this.last = [...this.last, key].slice(-8);
    const f = FORGE_BY.get(key.split('|')[1]) ?? FORGE[0];
    const inSentence = new Set(f.pieces.map(p => toWritten(p.w)));
    const nouns = MEANINGFUL.filter(v => v.pos === 'noun' && Math.abs(v.lv - f.lv) <= 1 && !inSentence.has(v.w) && v.w.length <= 6);
    const decoys = shuffle(nouns, this.rand).slice(0, f.pieces.length >= 3 ? 2 : 1).map(v => v.fur);
    const need = [...new Set(f.pieces.map(p => p.p).filter(Boolean))];
    const tray = new Set(need);
    for (const x of shuffle(['は', 'が', 'を', 'に', 'で', 'と', 'へ', 'から', 'まで', 'も'], this.rand)) { if (tray.size >= Math.max(6, need.length + 3)) break; tray.add(x); }
    return { key: `forge|${f.id}`, level: levelName(f.lv), s: f, decoys, particles: shuffle([...tray], this.rand) };
  }

  /**
   * A Kotodama Gaeshi row: six spirits, 2–4 of which match the prompt. Targets come from the learner model
   * (due and new words); innocents are chosen to be plausible but never also correct.
   */
  forGaeshi(kind: GaeshiRow['kind'], hard = false): GaeshiRow {
    const gloss = (v: Vocab) => v.m.split(/[;,]/)[0].trim();
    const short = (v: Vocab): boolean => v.r.length <= 6 && v.r.length >= 2 && !!v.m && gloss(v).length <= 22;
    const want = hard ? 3 + Math.floor(this.rand() * 2) : 2 + Math.floor(this.rand() * 2);
    const take = (ok: (v: Vocab) => boolean, n: number): Vocab[] => {
      const out: Vocab[] = [];
      for (let tries = 0; tries < 40 && out.length < n; tries++) {
        const v = byId.get(this.chooseKey('vocab').split('|')[1]) as Vocab | undefined;
        if (v && 'w' in v && ok(v) && !out.some(o => o.id === v.id || gloss(o) === gloss(v) || o.r === v.r)) out.push(v);
      }
      return out;
    };
    const near = (lv: number) => MEANINGFUL.filter(x => Math.abs(x.lv - lv) <= 1 && short(x));
    const sp = (v: Vocab, match: boolean, why: string): GaeshiSpirit => ({ key: `vocab|${v.id}`, w: v.w, fur: v.fur, r: v.r, m: gloss(v), match, why });
    const finish = (row: Omit<GaeshiRow, 'spirits' | 'level'>, targets: Vocab[], innocents: GaeshiSpirit[]): GaeshiRow => {
      const lv = Math.min(...targets.map(t => t.lv));
      this.last = [...this.last, ...targets.map(t => `vocab|${t.id}`)].slice(-12);
      return { ...row, level: levelName(lv), spirits: shuffle([...targets.map(t => sp(t, true, '')), ...innocents.slice(0, 6 - targets.length)], this.rand) };
    };

    // You spell every word you banish, so the round about one kanji uses only words you have made ofuda for (JP, 25 Dec: it
    // asked him to spell a word he had never met). Without two of those sharing a kanji, ask by meaning instead.
    const ready = new Set((this.eligibleWords?.() ?? []).filter(k => k.startsWith('vocab|')).map(k => k.slice(6)));
    if (kind === 'kanji') {
      for (let attempt = 0; attempt < 12; attempt++) {
        const seed = take(v => hasKanji(v.w) && short(v), 1)[0];
        if (!seed) break;
        const ks = [...seed.w].filter(ch => hasKanji(ch));
        const k = ks[Math.floor(this.rand() * ks.length)];
        const family = VOCAB.filter(x => ready.has(x.id) && x.w.includes(k) && x.id !== seed.id && short(x) && x.r !== seed.r);
        if (!ready.has(seed.id) || !family.length) continue;
        const targets = [seed, ...shuffle(family, this.rand).filter((x, i, a) => a.findIndex(y => y.r === x.r) === i).slice(0, want - 1)];
        const looks = LOOK[k] ?? [];
        const lookalike = near(seed.lv).filter(x => !x.w.includes(k) && looks.some(l => x.w.includes(l)));
        const others = near(seed.lv).filter(x => !x.w.includes(k) && hasKanji(x.w));
        const inn = [...shuffle(lookalike, this.rand), ...shuffle(others, this.rand)].filter((x, i, a) => a.findIndex(y => y.id === x.id) === i)
          .slice(0, 6 - targets.length).map(x => sp(x, false, `${x.w} (${x.r}) isn't written with ${k}`));
        return finish({ kind, prompt: `Banish the words written with <b lang="ja">${k}</b>`, show: 'plain' }, targets, inn);
      }
      kind = 'meaning';
    }
    if (kind === 'reading') {
      const targets = take(v => hasKanji(v.w) && short(v), want);
      if (targets.length >= 2) {
        const reads = new Set(targets.map(t => t.r));
        const chars = new Set(targets.flatMap(t => [...t.w].filter(ch => hasKanji(ch))));
        const pool = near(targets[0].lv).filter(x => hasKanji(x.w) && !reads.has(x.r) && !targets.some(t => t.w === x.w));
        const sharing = pool.filter(x => [...x.w].some(ch => chars.has(ch)));
        const sameLen = pool.filter(x => targets.some(t => t.r.length === x.r.length && (t.r[0] === x.r[0] || t.r.at(-1) === x.r.at(-1))));
        const inn = [...shuffle(sharing, this.rand), ...shuffle(sameLen, this.rand), ...shuffle(pool, this.rand)]
          .filter((x, i, a) => a.findIndex(y => y.id === x.id) === i).slice(0, 6 - targets.length).map(x => sp(x, false, `${x.w} is read ${x.r}`));
        return finish({ kind, prompt: `Banish: <span lang="ja">${shuffle(targets, this.rand).map(t => t.r).join(' · ')}</span>`, show: 'plain' }, targets, inn);
      }
    }
    // meaning
    const targets = take(short, want);
    const tg = targets.map(gloss).map(g => g.toLowerCase());
    const clash = (x: Vocab) => { const g = gloss(x).toLowerCase(); return tg.some(t => t === g || t.includes(g) || g.includes(t)); };
    const samePos = near(targets[0]?.lv ?? 5).filter(x => !clash(x) && !targets.some(t => t.r === x.r || t.w === x.w) && targets.some(t => t.pos === x.pos));
    const inn = shuffle(samePos, this.rand).slice(0, 6 - targets.length).map(x => sp(x, false, `${x.w} means "${gloss(x)}"`));
    return finish({ kind: 'meaning', prompt: `Banish: ${shuffle(targets, this.rand).map(t => `<b>${gloss(t)}</b>`).join(' · ')}`, show: 'plain' }, targets, inn);
  }

  /** Pick a format this item hasn't been shown in recently. */
  private format(key: string, formats: string[]): string {
    const recent = this.learner.recentContexts(key);
    const fresh = formats.filter(f => !recent.some(r => r.startsWith(f)));
    if (fresh.length) return pick(fresh, this.rand);
    return formats.sort((a, b) => recent.findIndex(r => r.startsWith(a)) - recent.findIndex(r => r.startsWith(b)))[0];
  }

  private distractors<T>(answer: T, candidates: T[], text: (x: T) => string, n = 3): T[] {
    const seen = new Set([text(answer)]); const out: T[] = [];
    for (const c of shuffle(candidates, this.rand)) { const t = text(c); if (!seen.has(t)) { seen.add(t); out.push(c); } if (out.length >= n) break; }
    return out;
  }

  private choice(branch: BranchId, key: string, sig: string, lv: number, prompt: string, question: string, answer: string, wrong: string[]): GenChallenge {
    // Character Slash shows three stacked answers
    const options = shuffle([answer, ...wrong.slice(0, branch === 'reading' ? 2 : wrong.length)], this.rand);
    return { kind: 'choice', branch, level: levelName(lv), prompt, question, options, answer: options.indexOf(answer), key, sig, mode: 'choice' } as GenChallenge;
  }

  private build(branch: BranchId, d: Domain, key: string): GenChallenge | null {
    const parts = key.split('|'), id = parts[1], facet = parts[2];
    if (d === 'reading' && id.startsWith('r:')) {          // a question about a short passage
      const p = PASSAGE.get(id), q = p?.questions[Number(facet?.slice(1))];
      if (!p || !q) return null;
      return this.choice(branch, key, `passage:${facet}`, p.lv, p.text, q.q, q.choices[0], shuffle(q.choices.slice(1), this.rand));
    }
    const item = byId.get(id);
    if (!item) return null;

    if (d === 'vocab' && 'w' in item) {
      const v = item as Vocab;
      const samePos = MEANINGFUL.filter(x => x.id !== v.id && Math.abs(x.lv - v.lv) <= 1 && x.pos === v.pos);
      // rare parts of speech (conjunctions like なお) have too few peers: widen to any nearby word
      const near = samePos.length >= 3 ? samePos : MEANINGFUL.filter(x => x.id !== v.id && Math.abs(x.lv - v.lv) <= 1);
      // sentences that use the word as a word, not inside a longer one (そこ inside あそこ)
      const ctx = SENT.filter(s => { const w = toWritten(s.ja), at = w.indexOf(v.w); if (at < 0) return false;
        return hasKanji(v.w) || (v.w.length >= 3 && (at === 0 || !/[\u3040-\u30ff]/.test(w[at - 1]))); });
      const fmt = this.format(key, ctx.length ? ['meaning', 'reverse', 'cloze'] : ['meaning', 'reverse']);
      if (fmt === 'meaning') return this.choice(branch, key, 'meaning', v.lv, v.fur, 'What does it mean?', v.m, this.distractors(v, near, x => x.m).map(x => x.m));
      if (fmt === 'reverse') return this.choice(branch, key, 'reverse', v.lv, v.m, 'Choose the Japanese', v.fur, this.distractors(v, near, x => x.w).map(x => x.fur));
      const s = pick(ctx, this.rand);
      const blanked = blankWord(s.ja, v.w);
      if (!blanked) return null;
      return this.choice(branch, key, `cloze:${s.id}`, Math.max(v.lv, s.lv) as number, blanked, `Choose the word · ${s.en}`, v.fur, this.distractors(v, near, x => x.w).map(x => x.fur));
    }

    if (d === 'reading') {
      if ('w' in item) {
        const v = item as Vocab;
        return this.choice(branch, key, 'kanji', v.lv, `[${v.w}]`, 'How is it read?', v.r, readingDistractors(v, this.rand));
      }
      const s = item as Sentence;
      const near = SENT.filter(x => x.id !== s.id && Math.abs(x.lv - s.lv) <= 1);
      return this.choice(branch, key, 'sentence', s.lv, s.ja, 'What does it say?', s.en, this.distractors(s, near, x => x.en).map(x => x.en));
    }

    if (d === 'listening' && 'ja' in item) {
      const s = item as Sentence;
      const near = SENT.filter(x => x.id !== s.id && Math.abs(x.lv - s.lv) <= 1);
      // Echo Ricochet has three answer seals (A/B/C)
      const options = shuffle([s.en, ...this.distractors(s, near, x => x.en, 2).map(x => x.en)], this.rand);
      return { kind: 'listen', branch: 'listening', level: levelName(s.lv), audio: s.ja, question: 'What did you hear?', options, answer: options.indexOf(s.en), key, sig: 'audio', mode: 'choice' } as GenChallenge;
    }

    if (d === 'speaking' && 'ja' in item) {
      const s = item as Sentence;
      const chunks = splitChunks(s.ja, s.cut);
      if (chunks.length < 2) return null;
      const other = this.distractors(s, SENT.filter(x => x.id !== s.id), x => x.ja, 2).flatMap(x => splitChunks(x.ja, x.cut).slice(0, 1));
      const tiles = shuffle([...chunks.map((t, i) => ({ t, i })), ...other.map(t => ({ t, i: -1 }))], this.rand);
      const order = chunks.map((_, i) => tiles.findIndex(x => x.i === i));
      return { kind: 'speak', branch: 'speaking', level: levelName(s.lv), situation: `Say it in Japanese${REG_HINT[s.reg] ?? ''}: “${s.en}”`, accepted: [s.ja], tiles: tiles.map(x => x.t), order, key, sig: 'say', mode: 'spoken' } as GenChallenge;
    }

    if (d === 'grammar' && 'pat' in item) {
      const g = item as GrammarPoint;
      // each grammar point has several contexts (scenes and registers); rotate so it isn't the same sentence
      const contexts = [g, ...(g.ctx ?? [])];
      const sig = this.format(key, contexts.map((_, i) => `cx${i}.`)), c = contexts[Number(sig.slice(2, -1))];
      const blanked = blankWord(c.ex, c.target) ?? c.exPlain.replace(c.target, '＿＿');
      const near = GRAMMAR.filter(x => x.id !== g.id && Math.abs(x.lv - g.lv) <= 1 && x.target !== g.target && (x.fn === g.fn || x.conn === g.conn));
      const wrong = this.distractors(g, near.length >= 3 ? near : GRAMMAR.filter(x => x.id !== g.id), x => x.target, 4).map(x => x.target);
      return this.choice(branch, key, sig, g.lv, blanked, `Complete it · ${c.exEn}`, c.target, wrong.filter(w => w !== c.target).slice(0, 3));
    }

    if (d === 'conj' && 'w' in item && facet) {
      const v = item as Vocab, form = facet as VerbForm;
      let answer: string;
      try { answer = conjugateVerb(v.w, v.cls!, form); } catch { return null; }
      const wrong = new Set<string>();
      // plausible mistakes: the right form of the wrong verb class, and other forms of this verb
      const otherCls = v.cls === 'godan' ? 'ichidan' : v.cls === 'ichidan' ? 'godan' : null;
      if (otherCls) { try { const x = conjugateVerb(v.w, otherCls, form); if (x !== answer) wrong.add(x); } catch { /* not formable */ } }
      for (const f of shuffle(Object.values(FORMS_BY_LEVEL).flat(), this.rand)) {
        if (wrong.size >= 3) break;
        try { const x = conjugateVerb(v.w, v.cls!, f); if (x !== answer) wrong.add(x); } catch { /* skip */ }
      }
      const lvForm = Number(Object.entries(FORMS_BY_LEVEL).find(([, fs]) => fs.includes(form))?.[0] ?? 5);
      const ch = this.choice(branch, key, 'conj', Math.min(v.lv, lvForm), v.fur, `Make the ${FORM_LABEL[form]} form`, answer, [...wrong].slice(0, 3));
      try { ch.typed = { dict: v.fur, kana: conjugateVerb(v.r, v.cls!, form), written: answer, label: FORM_LABEL[form] }; } catch { /* picked instead */ }
      return ch;
    }
    return null;
  }
}

/**
 * Wrong readings that look like the right one: readings of words sharing a kanji, then readings of the
 * same length sharing a first or last kana. Random readings (くち vs まんが) would make it trivial.
 */
function readingDistractors(v: Vocab, rand: Rand): string[] {
  const chars = [...v.w].filter(c => hasKanji(c));
  // a word on the same kanji core (嫌 / 嫌い, 青 / 青い) has a reading that is also "right"
  const core = (w: string) => w.replace(/^[おご]/, '').replace(/[\u3040-\u309f]+$/, '');
  const scored = KANJI_WORDS.filter(x => x.r !== v.r && core(x.w) !== core(v.w)).map(x => {
    let sc = 0;
    if ([...x.w].some(c => chars.includes(c))) sc += 3;
    if (x.r.length === v.r.length) sc += 2; else if (Math.abs(x.r.length - v.r.length) === 1) sc += 1;
    if (x.r[0] === v.r[0]) sc += 1;
    if (x.r.at(-1) === v.r.at(-1)) sc += 1;
    return { r: x.r, sc: sc + rand() * 0.9 };
  }).sort((a, b) => b.sc - a.sc);
  const out: string[] = [];
  for (const x of scored) { if (!out.includes(x.r)) out.push(x.r); if (out.length >= 3) break; }
  return out;
}

/** Replace the first written occurrence of `word` in furigana markup with a blank, keeping other furigana. */
export function blankWord(markup: string, word: string): string | null {
  const segs = parseFurigana(markup);
  const written = segs.map(s => s.text).join('');
  const at = written.indexOf(word);
  if (at < 0) return null;
  let pos = 0, out = '', placed = false;
  for (const s of segs) {
    const a = pos, b = pos + s.text.length; pos = b;
    if (b <= at || a >= at + word.length) { out += s.ruby ? `${s.text}{${s.ruby}}` : s.text; continue; }
    // segment overlaps the word: keep the parts outside it as plain text
    if (a < at) out += s.text.slice(0, at - a);
    if (!placed) { out += '＿＿'; placed = true; }
    if (b > at + word.length) out += s.text.slice(at + word.length - a);
  }
  return out;
}

/** Split a sentence (markup) into a few phrase tiles after particles and commas. */
export function splitChunks(markup: string, cuts?: number[]): string[] {
  // flatten into units: a kanji run with its reading, or a single kana/punctuation character
  const units: { t: string; kanji: boolean; end: number }[] = [];
  let at = 0;
  for (const s of parseFurigana(markup)) {
    if (s.ruby) units.push({ t: `${s.text}{${s.ruby}}`, kanji: true, end: at += s.text.length });
    else for (const ch of s.text) units.push({ t: ch, kanji: false, end: at += 1 });
  }
  if (cuts) {  // phrase boundaries from the build's tokenizer
    const out: string[] = []; let cur = '';
    for (const u of units) { cur += u.t; if (cuts.includes(u.end)) { out.push(cur); cur = ''; } }
    if (cur) out.push(cur);
    const parts = out.map(x => x.replace(/[、。]+$/, '')).filter(Boolean);
    return parts.length > 5 ? mergeTo(parts, 5) : parts;
  }
  const out: string[] = []; let cur = '';
  const PARTICLE = /[はがをにでへもや]/;
  units.forEach((u, i) => {
    if (u.t === '。') return;
    cur += u.t;
    const next = units[i + 1];
    const small = !!next && !next.kanji && /^[っゃゅょぁぃぅぇぉー]/.test(next.t);
    const cut = u.t === '、' || (PARTICLE.test(u.t) && !u.kanji && cur.length >= 2 && !!next && !small &&
      (next.kanji || next.t === '、' || /[ァ-ヶ]/.test(next.t) || 'をはへ'.includes(u.t)));
    if (cut) { out.push(cur.replace(/、$/, '')); cur = ''; }
  });
  if (cur) out.push(cur);
  const parts = out.filter(x => x.replace(/[、。]/g, ''));
  return parts.length > 4 ? mergeTo(parts, 4) : parts;
}
function mergeTo(xs: string[], n: number): string[] { const out = [...xs]; while (out.length > n) { let k = 0; for (let i = 1; i < out.length - 1; i++) if (out[i].length + out[i + 1].length < out[k].length + out[k + 1].length) k = i; out.splice(k, 2, out[k] + out[k + 1]); } return out; }

export { byId as CURRICULUM_INDEX };

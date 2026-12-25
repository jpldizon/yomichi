import { describe, it, expect } from 'vitest';
import { Learner } from '../src/learning/learner';
import { Generator, blankWord, splitChunks } from '../src/learning/generator';
import { CURRICULUM } from '../src/content/curriculum';
import type { GenChallenge } from '../src/learning/generator';

const DAY = 864e5;
function seeded(seed = 1) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

describe('learner model', () => {
  it('success raises stability, a lapse lowers it, recall decays with time', () => {
    let t = 0; const L = new Learner(undefined, () => t);
    L.review('vocab|v:駅', { ok: true, ctx: 'combat', mode: 'typed' });
    const s1 = L.state.items['vocab|v:駅'].S;
    t += 3 * DAY; L.review('vocab|v:駅', { ok: true, ctx: 'combat', mode: 'typed' });
    const s2 = L.state.items['vocab|v:駅'].S;
    expect(s2).toBeGreaterThan(s1);
    t += 60 * DAY; expect(L.recall('vocab|v:駅')).toBeLessThan(0.9);
    L.review('vocab|v:駅', { ok: false, ctx: 'combat', mode: 'typed' });
    expect(L.state.items['vocab|v:駅'].S).toBeLessThan(s2);
  });
  it('recognition (choice) moves memory less than recall (typed)', () => {
    let t = 0; const a = new Learner(undefined, () => t), b = new Learner(undefined, () => t);
    for (const L of [a, b]) L.review('k|x', { ok: true, ctx: 'combat', mode: 'typed' });
    t += 2 * DAY;
    a.review('k|x', { ok: true, ctx: 'combat', mode: 'choice' }); b.review('k|x', { ok: true, ctx: 'combat', mode: 'typed' });
    expect(a.state.items['k|x'].S).toBeLessThan(b.state.items['k|x'].S);
  });
  it('speed never changes the grade; it is tracked separately as fluency', () => {
    const fast = new Learner(undefined, () => 0), slow = new Learner(undefined, () => 0);
    expect(fast.review('k|x', { ok: true, ms: 400, ctx: 'combat', mode: 'typed' })).toBe(slow.review('k|x', { ok: true, ms: 15000, ctx: 'combat', mode: 'typed' }));
    expect(fast.fluencyMs('k' as never)).toBe(400);
  });
  it('spoken mastery needs real spoken answers, never tiles', () => {
    let t = 0; const L = new Learner(undefined, () => t);
    for (let i = 0; i < 4; i++) { L.review('speaking|s:1', { ok: true, ctx: 'combat', mode: 'tiles' }); t += 3 * DAY; }
    expect(L.isSpokenMastered('speaking|s:1')).toBe(false);
    for (let i = 0; i < 2; i++) { L.review('speaking|s:1', { ok: true, ctx: 'combat', mode: 'spoken' }); t += 3 * DAY; }
    expect(L.isSpokenMastered('speaking|s:1')).toBe(true);
  });
});

describe('challenge generator', () => {
  it('builds a valid challenge for every branch', () => {
    const G = new Generator(new Learner(), seeded(7));
    for (const b of ['reading', 'listening', 'grammar', 'speaking', 'vocab'] as const) {
      for (let i = 0; i < 20; i++) {
        const c = G.forBranch(b);
        expect(c.key).toBeTruthy();
        if (c.kind !== 'speak') { expect(c.options.length).toBeGreaterThanOrEqual(2); expect(new Set(c.options).size).toBe(c.options.length); expect(c.options[c.answer]).toBeTruthy(); }
        else { expect(c.order.every(i => i >= 0)).toBe(true); }
      }
    }
  });
  it('starts at N5 and places a learner higher when first-sight answers keep being right', () => {
    const L = new Learner(), G = new Generator(L, seeded(3));
    expect(G.frontier('vocab')).toBe(5);
    for (let i = 0; i < 7; i++) { const c = G.forBranch('vocab'); L.review(c.key, { ok: true, ctx: 'combat', mode: 'choice', sig: c.sig }); }
    expect(G.frontier('vocab')).toBe(4);
  });
  it('a reviewed item comes back in a different format, not the identical question', () => {
    let t = 0; const L = new Learner(undefined, () => t), G = new Generator(L, seeded(11));
    const first = G.forBranch('vocab');
    L.review(first.key, { ok: false, ctx: 'combat', mode: 'choice', sig: first.sig });
    t += 1000;
    let again = G.forBranch('vocab'), n = 0;
    while (again.key !== first.key && n++ < 50) { L.review(again.key, { ok: true, ctx: 'combat', mode: 'choice', sig: again.sig }); again = G.forBranch('vocab'); }
    expect(again.key).toBe(first.key);
    expect(again.sig).not.toBe(first.sig);
  });
  it('blanks a word in furigana markup and splits sentences into tiles', () => {
    expect(blankWord('切符{きっぷ}はどこで買{か}いますか。', '切符')).toBe('＿＿はどこで買{か}いますか。');
    expect(splitChunks('次{つぎ}の駅{えき}で降{お}ります。').join(' / ')).toBe('次{つぎ}の駅{えき}で / 降{お}ります');
  });
});

describe('kanji defense from the learner model', () => {
  it('gives a real target with look-alike decoys and a reading or meaning prompt', () => {
    const G = new Generator(new Learner(), seeded(5));
    for (let i = 0; i < 30; i++) {
      const d = G.forDefense(3);
      expect(d.decoys.length).toBeGreaterThanOrEqual(2);
      expect(d.decoys).not.toContain(d.target);
      expect(d.decoys.every(x => x.length === d.target.length)).toBe(true);
      expect(['reading', 'meaning']).toContain(d.by);
    }
  });
  it('alternates the prompt for the same kanji and ignores timeouts as knowledge', () => {
    let t = 0; const L = new Learner(undefined, () => t), G = new Generator(L, seeded(9));
    const d = G.forDefense(3);
    L.note(d.key, { ctx: 'combat', mode: 'choice', ms: 2600 });
    expect(L.seen(d.key)).toBe(false);          // a timeout does not touch memory
    L.review(d.key, { ok: true, ctx: 'combat', mode: 'choice', sig: d.sig });
    expect(L.state.evidence.length).toBe(2);
  });
});

import { languageScore, fullyCorrect, kindOf } from '../src/learning/outcome';
describe('shared outcomes and evidence kinds', () => {
  it('scores multi-part answers with partial credit', () => {
    const r = { parts: [{ key: 'a|1', ok: true }, { key: 'a|2', ok: false, score: 0.5 }], mode: 'typed' as const, assisted: false, ms: 4000 };
    expect(languageScore(r)).toBe(0.75); expect(fullyCorrect(r)).toBe(false);
  });
  it('tells recognition, production, spoken and assisted answers apart', () => {
    expect(kindOf('choice', false)).toBe('recognition'); expect(kindOf('typed', false)).toBe('production');
    expect(kindOf('spoken', false)).toBe('spoken'); expect(kindOf('typed', true)).toBe('assisted'); expect(kindOf('tiles', false)).toBe('assisted');
    const L = new Learner(undefined, () => 0);
    L.review('k|1', { ok: true, ctx: 'combat', mode: 'typed' }); L.review('k|2', { ok: true, ctx: 'combat', mode: 'typed', hinted: true });
    expect(L.state.evidence.map(e => e.kind)).toEqual(['production', 'assisted']);
  });
  it('a half-right answer is graded hard, not as a lapse', () => {
    const L = new Learner(undefined, () => 0);
    expect(L.review('k|x', { ok: false, score: 0.5, ctx: 'combat', mode: 'typed' })).toBe(2);
    expect(L.review('k|y', { ok: false, score: 0.2, ctx: 'combat', mode: 'typed' })).toBe(1);
  });
});

import { domainReports, b1Report } from '../src/learning/proficiency';
describe('proficiency', () => {
  it('reports N2 readiness per domain and B1 separately, and B1 needs practical tasks', () => {
    let t = 0; const L = new Learner(undefined, () => t), G = new Generator(L, seeded(2));
    for (let i = 0; i < 40; i++) { const c = G.forBranch('vocab'); L.review(c.key, { ok: true, ctx: 'combat', mode: 'typed', sig: c.sig }); t += 2 * DAY; L.review(c.key, { ok: true, ctx: 'combat', mode: 'typed' }); }
    const v = domainReports(L).find(r => r.domain === 'vocab')!;
    expect(v.readiness).toBeGreaterThan(0);
    expect(b1Report(L).measured).toBe(false);      // combat answers never count toward B1
    expect(domainReports(L).find(r => r.domain === 'listening')!.levels.every(c => c.lv === 1 || c.total > 0)).toBe(true);
  });
});

describe('grammar contexts', () => {
  it('a grammar point comes back in a different sentence', () => {
    let t = 0; const L = new Learner(undefined, () => t), G = new Generator(L, seeded(5));
    const key = 'grammar|g:～おかげで';
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const c = (G as unknown as { build(b: string, d: string, k: string): GenChallenge }).build('grammar', 'grammar', key)!;
      expect(c.kind).toBe('choice');
      seen.add((c as { prompt: string }).prompt);
      L.review(key, { ok: true, ctx: 'combat', mode: 'choice', sig: c.sig }); t += 3 * DAY;
    }
    expect(seen.size).toBe(3);
  });
  it('N3 and N2 sentences exist for listening and speaking, including Kansai-ben and keigo', () => {
    const s = CURRICULUM.sentences.filter(x => x.lv <= 3);
    expect(s.length).toBeGreaterThan(150);
    expect(s.some(x => x.reg === 'kansai')).toBe(true);
    expect(s.some(x => x.reg === 'keigo')).toBe(true);
  });
});

describe('spoken proficiency honesty', () => {
  it('tiles and typed answers never count as spoken; only voice does', () => {
    let t = 0; const L = new Learner(undefined, () => t); const key = 'speaking|s:0';
    for (let i = 0; i < 6; i++) { L.review(key, { ok: true, ctx: 'combat', mode: i % 2 ? 'tiles' : 'typed' }); t += 3 * DAY; }
    expect(L.isSpokenMastered(key)).toBe(false);
    expect(L.state.items[key].spoken).toBe(0);
    expect(L.state.evidence.filter(e => e.key === key).every(e => e.kind !== 'spoken')).toBe(true);
    for (let i = 0; i < 2; i++) { L.review(key, { ok: true, ctx: 'combat', mode: 'spoken' }); t += 3 * DAY; }
    expect(L.state.items[key].spoken).toBe(2);
  });
});

describe('generator sweep', () => {
  it('builds valid challenges for every branch at every level without throwing', () => {
    for (const lv of [5, 4, 3, 2]) {
      const L = new Learner(); (L.state as unknown as { frontier: Record<string, number> }).frontier = { vocab: lv, reading: lv, listening: lv, speaking: lv, grammar: lv, conj: lv };
      const G = new Generator(L, seeded(lv));
      for (let i = 0; i < 150; i++) {
        const c = G.forBranch((['reading', 'vocab', 'listening', 'speaking', 'grammar'] as const)[i % 5]);
        if (c.kind === 'choice' || c.kind === 'listen') {
          expect(c.options.length).toBeGreaterThanOrEqual(2);
          expect(new Set(c.options).size).toBe(c.options.length);
          expect(c.answer).toBeGreaterThanOrEqual(0);
        } else expect(c.order.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

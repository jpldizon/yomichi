import { describe, expect, it } from 'vitest';
import { DUE_OK, GAP_MS, pace } from '../src/learn/pacing';
import { Learner } from '../src/learning/learner';
import { Generator } from '../src/learning/generator';
import { CURRICULUM } from '../src/content/curriculum';

const keys = ['vocab|v:店', 'vocab|v:水', 'grammar|g:～たい'], at = 1e12, ev = (key: string, t: number, ok = true) => ({ key, t, ok });
describe('when the next set opens', () => {
  it('is open at the start and after every ofuda has been used once', () => {
    expect(pace(undefined, [], 0, at).open).toBe(true);
    const later = at + GAP_MS + 1; expect(pace({ keys, at }, keys.map(k => ev(k, later)), 0, later)).toMatchObject({ open: true, pending: [] });
  });
  it('does not count the lesson itself, answers straight after it, misses, or a different word', () => {
    const later = at + GAP_MS + 1; const p = pace({ keys, at }, [ev(keys[0], at - 5), ev(keys[1], at + 1000), ev(keys[2], later, false), ev('vocab|v:店員', later)], 0, later);
    expect(p.used).toEqual([]); expect(p.open).toBe(false);
  });
  it('does not count guided answers (tiles, hints)', () => { const later = at + GAP_MS + 1; expect(pace({ keys, at }, [{ ...ev(keys[0], later), kind: 'assisted' }], 0, later).used).toEqual([]); });
  it('any side of a word counts (heard, spoken, typed)', () => { const later = at + GAP_MS + 1; expect(pace({ keys, at }, [ev('vocab|v:店|spoken', later)], 0, later).used).toEqual([keys[0]]); });
  it('waits while too many older words are fading, with no limit per day', () => {
    expect(pace(undefined, [], DUE_OK + 1, at).open).toBe(false); expect(pace(undefined, [], DUE_OK, at).open).toBe(true);
  });
  it('the games bring new ofuda up quickly, even among hundreds of old ones', () => {
    let t = at; const L = new Learner(undefined, () => t), G = new Generator(L), all = CURRICULUM.vocab.filter(v => v.m).slice(0, 400).map(v => `vocab|${v.id}`), fresh = new Set(all.slice(-6));
    for (const k of all) L.review(k, { ok: true, ctx: 'study', mode: 'typed' }); t += 3600_000;
    G.eligibleWords = () => all; G.freshWords = () => [...fresh]; let n = 0; while (fresh.size && n < 500) { n++; fresh.delete(`vocab|${G.reviewWord().id}`); }
    expect(n).toBeLessThan(60);
  });
});

import { describe, it, expect } from 'vitest';
import { CURRICULUM } from '../src/content/curriculum';
import { choices, gloss, ladder, typedOk } from '../src/minigames/warlordsWords';
const V = CURRICULUM.vocab.filter(v => v.m && v.pos !== 'other');
describe('warlords questions', () => {
  it('every word gives a ladder and accepts its own answers', () => {
    for (const v of V) for (const pref of ['ear', 'eye'] as const) { const L = ladder(v, () => null, Math.random, pref); expect(L.length).toBeGreaterThan(0);
      if (L.includes('read')) expect(typedOk(v, 'read', v.r), v.w).toBe(true); if (L.includes('use')) expect(typedOk(v, 'use', v.bl!.ans), v.w).toBe(true); expect(typedOk(v, 'read', 'ぬぬぬぬ')).toBe(false); expect(gloss(v).length, v.w).toBeGreaterThan(0); }
  });
  it('offers four different choices with one right answer', () => {
    for (let i = 0; i < V.length; i += 23) for (const st of ['hear', 'write', 'mean'] as const) { const v = V[i], c = choices(v, st); expect(c.length, v.w).toBe(4); expect(c.filter(x => x.id === v.id).length).toBe(1); expect(new Set(c.map(gloss)).size).toBe(4); expect(c.filter(x => x.r === v.r).length, v.w).toBe(1); }
  });
});

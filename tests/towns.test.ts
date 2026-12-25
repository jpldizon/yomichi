import { describe, expect, it } from 'vitest';
import { JOURNEY, townPlan } from '../src/learn/ofuda';
describe('towns', () => {
  it('adding a town never changes another one’s words, and no word is taught twice', () => {
    const d = townPlan('dotonbori').map(i => i.key); expect(d.length).toBe(38); expect(d.slice(0, 3)).toEqual(['vocab|v:食べる', 'vocab|v:飲む', 'vocab|v:水']);
    const all = JOURNEY.flatMap(j => j.towns.flatMap(t => townPlan(t.id).map(i => i.key))); expect(new Set(all).size).toBe(all.length);
  });
  it('every town has words from every level, N5 to N2 (the levels the game has so far)', () => { for (const t of JOURNEY.flatMap(j => j.towns)) { const lv = new Set(townPlan(t.id).flatMap(i => i.kind === 'word' ? [i.v.lv] : [])); expect([...lv].sort(), t.id).toEqual([2, 3, 4, 5]); expect(townPlan(t.id).length).toBeGreaterThan(25); } });
});

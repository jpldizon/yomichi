import { describe, expect, it } from 'vitest';
import { JOURNEY, townPlan } from '../src/learn/ofuda';
import LOCKED from '../src/content/townWords.json';
import PLAN from '../tools/data/towns/towns.json';

const L = LOCKED as Record<string, string[]>, print = (xs: string[]) => { let h = 7; for (const c of xs.join('\n')) h = (h * 31 + c.codePointAt(0)!) >>> 0; return h; };
describe('towns', () => {
  it('every word has one town, for good', () => {
    const all = Object.values(L).flat(); expect(all.length).toBe(6335); expect(new Set(all).size).toBe(6335);
    expect(print(Object.entries(L).flatMap(([k, v]) => [k, ...v]))).toBe(3650536754);      // changing any town's words would change what was already learned there
    expect(new Set(Object.keys(L))).toEqual(new Set((PLAN as { towns: { id: string }[] }).towns.map(t => t.id)));
    expect(townPlan('dotonbori').map(i => i.key).slice(0, 3)).toEqual(['vocab|v:食べる', 'vocab|v:飲む', 'vocab|v:水']);
  });
  it('every town has words from every level, N5 to N1, a scroll, and about forty in all', () => { for (const t of Object.keys(L)) { const p = townPlan(t), lv = new Set(p.flatMap(i => i.kind === 'word' ? [i.v.lv] : [])); expect(p.length, t).toBe(L[t].length); expect([...lv].sort(), t).toEqual([1, 2, 3, 4, 5]); expect(p.some(i => i.kind === 'scroll'), t).toBe(true); expect(p.length).toBeGreaterThanOrEqual(34); expect(p.length).toBeLessThanOrEqual(45); } });
  it('built towns are in the plan', () => { for (const t of JOURNEY.flatMap(j => j.towns)) expect(L[t.id], t.id).toBeTruthy(); });
});

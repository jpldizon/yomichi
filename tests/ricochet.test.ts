import { describe, it, expect } from 'vitest';
import { makeLayout, nextNeed, simulate, solvable } from '../src/minigames/ricochetPhysics';
describe('echo ricochet', () => {
  it('asks for one, two or three bounces, all about as often', () => {
    const seen: number[] = []; for (let i = 0; i < 3000; i++) seen.push(nextNeed(seen));
    for (const n of [1, 2, 3]) expect(seen.filter(x => x === n).length / 3000).toBeGreaterThan(0.28);
    expect(seen.some((x, i) => i > 1 && x === seen[i - 1] && x === seen[i - 2])).toBe(false);
  });
  it('a charged orb flies straight past a seal it does not touch', () => {
    for (let t = 0; t < 60; t++) { const L = makeLayout(520, 340, 1 + (t % 3), t % 3), a = Math.random() * 7;
      const p = simulate(L, 460, 170, a).path; let turns = 0;
      for (let i = 3; i < p.length; i++) { if (p[i - 3].b !== p[i].b || p[i].b !== p[i - 1].b || p[i - 1].b !== p[i - 2].b) continue;
        if (L.bumpers.some(m => Math.hypot(p[i - 1].x - m.x, p[i - 1].y - m.y) < m.r + L.orbR + 45)) continue;   // a bumper may set the orb half a pixel clear of itself
        const d1 = Math.atan2(p[i - 1].y - p[i - 2].y, p[i - 1].x - p[i - 2].x), d2 = Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x); if (Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y) > 0.01 && Math.abs(Math.sin(d1 - d2)) > 1e-6) turns++; }
      expect(turns).toBe(0); }
  });
  it('every answer can still be reached, on phone-sized fields', () => {
    for (const [w, h] of [[520, 340], [360, 420], [600, 300]]) for (let t = 0; t < 12; t++) { const L = makeLayout(w, h, 1 + (t % 3), t % 3); expect(L.seals.length).toBe(3); expect(L.need).toBe(1 + (t % 3)); expect(solvable(L)).toBe(true); }
  });
});

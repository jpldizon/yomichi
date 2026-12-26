import { describe, expect, it } from 'vitest';
import dotonbori from '../public/towns/dotonbori.json';
import shinsekai from '../public/towns/shinsekai.json';
import nakasu from '../public/towns/nakasu.json';
import { doorOnWall } from '../src/world/doors';

type Poi = { n: string; x: number; y: number; door: number[]; play?: boolean; painted?: unknown };
type T = { buildings: { p: number[][]; in?: number[] }[]; pois: Poi[] };
const inside = (p: number[][], x: number, y: number) => p.reduce((c, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !c : c; }, false);

describe('shop doors', () => {
  for (const [name, t] of [['dotonbori', dotonbori], ['shinsekai', shinsekai], ['nakasu', nakasu]] as unknown as [string, T][]) {
    it(`every shop you can enter in ${name} has its door on its wall, facing in`, () => {
      const shops = t.pois.map((p, j) => ({ p, j })).filter(({ p }) => p.play || p.painted);
      expect(shops.length).toBeGreaterThan(3);
      for (const { p, j } of shops) {
        const b = t.buildings.filter(q => q.in?.includes(j)).at(-1);
        if (p.painted) { expect(Math.hypot(p.x - p.door[0], p.y - p.door[1]), p.n).toBeGreaterThan(0.1); if (!b) continue; }
        expect(b, p.n).toBeTruthy();
        const L = Math.hypot(p.x - p.door[0], p.y - p.door[1]) || 1;
        const w = p.painted ? { x: p.door[0], y: p.door[1], dx: (p.x - p.door[0]) / L, dy: (p.y - p.door[1]) / L } : doorOnWall(b!.p, [p.door[0], p.door[1]]);
        expect(Math.hypot(w.x - p.door[0], w.y - p.door[1]), `${p.n} stays where it was`).toBeLessThan(1.5);
        expect(inside(b!.p, w.x, w.y), `${p.n}: you stand outside`).toBe(false);
        expect(inside(b!.p, w.x + w.dx * 2, w.y + w.dy * 2), `${p.n}: walking in goes in`).toBe(true);
      }
    });
  }
});

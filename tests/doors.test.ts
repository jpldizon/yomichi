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

describe('the streets of Shinsekai', () => {
  const t = shinsekai as unknown as { w: number; grid: string[]; play: number[][]; buildings: { p: number[][]; h: number; shrine?: boolean; f?: string; w?: number[] }[]; station: number[]; objects: [string, number, number][]; pois: Poi[] };
  const G = t.grid.map(r => r.replace(/([A-Z])(\d+)/g, (_m, c: string, n: string) => c.repeat(+n))), open = (x: number, y: number) => 'CDJ'.includes(G[y]?.[x] ?? 'A') && t.play.some(([a, b, c, d]) => x + .5 >= a && x + .5 <= c && y + .5 >= b && y + .5 <= d);
  it('is one place you can walk all of, from the station', () => {
    const seen = new Set<number>(), q = [[Math.floor(t.station[2]) + 3, Math.floor((t.station[1] + t.station[3]) / 2)]]; while (q.length) { const [x, y] = q.pop()!, k = y * t.w + x; if (seen.has(k) || !open(x, y)) continue; seen.add(k); q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    let all = 0; for (let y = 0; y < G.length; y++) for (let x = 0; x < t.w; x++) if (open(x, y)) all++;
    expect(seen.size / all).toBeGreaterThan(0.985); for (const p of t.pois) expect([...seen].some(k => Math.hypot(k % t.w + .5 - p.door[0], Math.floor(k / t.w) + .5 - p.door[1]) < 1.6), p.n).toBe(true);
  });
  it('no building stands where you walk, and nothing in the street stands in a wall', () => {
    let bad = 0; for (const b of t.buildings) { if (b.shrine) continue; const X = b.p.map(p => p[0]), Y = b.p.map(p => p[1]); if (Math.max(...X) < 180 || Math.min(...X) > 330 || Math.max(...Y) < 180 || Math.min(...Y) > 410) continue; for (let y = Math.floor(Math.min(...Y)); y < Math.max(...Y); y++) for (let x = Math.floor(Math.min(...X)); x < Math.max(...X); x++) if (open(x, y) && inside(b.p, x + .5, y + .5)) bad++; } expect(bad).toBe(0);
    for (const [k, x, y] of t.objects) expect(t.buildings.some(b => inside(b.p, x, y)), `${k} ${x},${y}`).toBe(false);
  });
});

import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crowdNow, crowdSize } from '../src/world/crowd';
import { PAINTED, anchor, free, paintedRoom, type PaintedRoom } from '../src/world/paintedRooms';

const FRI = new Date(2026, 11, 25), SAT = new Date(2026, 11, 26);
const reach = (R: PaintedRoom, standing: { x: number; y: number }[]) => { const seen = new Set<string>(), q: [number, number][] = [R.start]; while (q.length) { const [x, y] = q.pop()!, k = `${x},${y}`; if (seen.has(k) || !free(R, x, y, standing)) continue; seen.add(k); q.push([x + 10, y], [x - 10, y], [x, y + 10], [x, y - 10]); } return [...seen].map(k => k.split(',').map(Number)); };

describe('painted shops', () => {
  it('keep real hours: the konbini rush is in the morning, the afternoon is quiet, and nobody is ever alone', () => {
    expect(crowdSize('konbini', 8, false)).toBeGreaterThan(crowdSize('konbini', 15, false));
    expect(crowdSize('ramen', 12.5, false)).toBeGreaterThan(crowdSize('ramen', 15, false));
    for (const k of ['konbini', 'ramen', 'izakaya', 'teishoku', 'udon', 'sweets', 'boutique'] as const) for (const w of [true, false]) for (let h = 0; h < 24; h += 0.25) expect(crowdSize(k, h, w)).toBeGreaterThanOrEqual(1);
  });
  it('the same visit shows the same people; none twice', () => {
    for (const R of Object.values(PAINTED)) for (let h = 0; h < 24; h += 0.5) { const a = crowdNow(R.crowd, R.people, h, SAT, 5); expect(a).toEqual(crowdNow(R.crowd, R.people, h, SAT, 5)); expect(new Set(a).size).toBe(a.length); expect(a.length).toBe(Math.min(R.people.length, crowdSize(R.crowd, h, true))); }
    expect(crowdNow('ramen', PAINTED.ramen.people, 3, FRI, 5)).toEqual(['taxi']);
  });
  it('the counter, ticket machine and door can always be reached, whoever is standing about', () => {
    for (const [n, R] of Object.entries(PAINTED)) {
      const all = R.people.flatMap(p => p.spots ?? []), spots = reach(R, all); expect(spots.length, n).toBeGreaterThan(300);
      for (const t of [R.counter, R.exit, R.ticket, ...R.people.map(p => p.rival?.near)]) if (t) expect(spots.some(([x, y]) => Math.hypot(x - t.x, (y - t.y) * 1.5) < t.r), `${n} ${JSON.stringify(t)}`).toBe(true);
    }
  });
  it('everybody has been cut out', () => { for (const [k, R] of Object.entries(PAINTED)) for (const w of [...R.people.map(p => p.id), ...(R.staff ? [R.staff.who] : [])]) { expect(anchor(R.art, w), `${k} ${w}`).toBeTruthy(); expect(existsSync(`public/art/shops/${R.art}-${w}.webp`), `${k} ${w}`).toBe(true); } });
  it('no regular belongs to two shops', () => {
    const a = PAINTED.konbini1.people.map(p => p.id), b = PAINTED.konbini2.people.map(p => p.id); expect(a.some(x => b.includes(x))).toBe(false); expect(PAINTED.konbini1.staff!.who).not.toBe(PAINTED.konbini2.staff!.who);
    const seen = new Set<string>(); for (const [k, R] of Object.entries(PAINTED)) for (const id of [...R.people.map(p => p.id), ...(R.staff ? [R.staff.who] : [])]) { expect(seen.has(id), `${k} ${id}`).toBe(false); seen.add(id); }
    expect(paintedRoom({ n: 'うどん 道頓', x: 749, y: 522.5 })).toBe(PAINTED.udon);
  });
});

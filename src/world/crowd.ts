// Who is in a shop right now. Shops follow the real clock: a konbini is packed on the way to work and quiet while
// everyone is at the office; a ramen shop fills at lunch and after work. There is always at least one customer.
// The same people stay for a while (one "sitting"), then others take their place.
import { rng } from './interiors';

export type CrowdKind = 'ramen' | 'konbini' | 'izakaya' | 'teishoku' | 'udon' | 'sweets' | 'boutique' | 'shogi' | 'arcade' | 'coffee';
/** [from hour, customers] on workdays and on weekends. */
const RHYTHM: Record<CrowdKind, { work: [number, number][]; off: [number, number][] }> = {
  konbini: { work: [[0, 1], [6.5, 2], [7, 3], [9, 1], [12, 2], [13, 1], [17, 2], [20, 1]], off: [[0, 1], [9, 2], [14, 1], [17, 2], [20, 1]] },
  ramen: { work: [[0, 2], [2, 1], [11.5, 2], [12, 5], [13.25, 1], [17.5, 2], [18.5, 4], [21, 3]], off: [[0, 2], [2, 1], [11, 3], [12, 5], [14.5, 2], [17.5, 4], [21, 3]] },
  // these three count the Warlords player who is always there
  izakaya: { work: [[0, 1], [12, 2], [14, 1], [17.5, 2], [18.5, 3]], off: [[0, 2], [1, 1], [12, 2], [17, 3]] },
  teishoku: { work: [[0, 1], [7, 2], [9, 1], [11.5, 3], [13.5, 1], [17.5, 2], [18.5, 3], [21, 1]], off: [[0, 1], [9, 2], [11.5, 3], [14, 2], [21, 1]] },
  udon: { work: [[0, 1], [11.5, 3], [13.5, 1], [17.5, 2], [21, 1]], off: [[0, 1], [11, 3], [14, 2], [21, 1]] },
  sweets: { work: [[0, 1], [14, 2], [17, 1]], off: [[0, 1], [11, 2], [13, 3], [18, 1]] },
  // these three count the Warlords player too
  shogi: { work: [[0, 1], [13, 2], [16, 3], [21, 2]], off: [[0, 1], [10, 2], [13, 3], [21, 2]] },
  arcade: { work: [[0, 1], [12, 2], [14, 1], [17, 2], [19, 3], [23, 1]], off: [[0, 1], [10, 2], [13, 3], [22, 2]] },
  coffee: { work: [[0, 1], [7, 3], [10, 2], [12, 3], [14, 2], [18, 1]], off: [[0, 1], [8, 2], [10, 3], [17, 2], [20, 1]] },
  boutique: { work: [[0, 1], [17, 2], [20, 1]], off: [[0, 1], [12, 2], [15, 3], [19, 1]] },
};
export function crowdSize(kind: CrowdKind, hour: number, weekend: boolean): number {
  let n = 1; for (const [from, k] of RHYTHM[kind][weekend ? 'off' : 'work']) if (hour >= from) n = k; return n;
}
export interface Regular { id: string; hours: [number, number][]; rival?: unknown }
const inHours = (r: Regular, h: number) => r.hours.some(([a, b]) => a <= b ? h >= a && h < b : h >= a || h < b);
/** The people in now: those whose hours these are come first; others fill in when the shop is busier than that. */
export function crowdNow(kind: CrowdKind, people: Regular[], hour: number, day: Date, seed: number): string[] {
  const sitting = Math.floor(hour * 60 / (kind === 'konbini' ? 12 : 25)), r = rng(seed ^ (day.getFullYear() * 372 + day.getMonth() * 31 + day.getDate()) * 7919 ^ sitting * 104729);
  const n = crowdSize(kind, hour, day.getDay() === 0 || day.getDay() === 6);
  return people.map(p => ({ id: p.id, k: p.rival ? -1 : (inHours(p, hour) ? 0 : 1) + r.r() * 0.99 })).sort((a, b) => a.k - b.k).slice(0, n).map(p => p.id);
}

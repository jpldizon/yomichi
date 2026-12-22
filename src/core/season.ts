// Seasons follow the real Japanese calendar (the game clock is JST; see the working specification).
// Each tree type lists its states by date; the dates are typical for Osaka.

export type TreeState = 'winter' | 'spring' | 'summer' | 'autumn';

/** Month and day in Japan right now (JST = UTC+9, no daylight saving). */
export function jstMonthDay(now: Date = new Date()): { m: number; d: number } {
  const j = new Date(now.getTime() + 9 * 3600_000);
  return { m: j.getUTCMonth() + 1, d: j.getUTCDate() };
}

const md = (m: number, d: number) => m * 100 + d;

/** Cherry (sakura): blossoms late March to mid April, red leaves late October to November, bare in winter. */
export function sakuraState(now?: Date): TreeState {
  const { m, d } = jstMonthDay(now), v = md(m, d);
  if (v >= md(3, 25) && v <= md(4, 12)) return 'spring';
  if (v > md(4, 12) && v <= md(10, 20)) return 'summer';
  if (v > md(10, 20) && v <= md(11, 30)) return 'autumn';
  return 'winter';
}

/** Ginkgo: green from April, brilliant gold mid November to early December (Midōsuji), bare in winter. */
export function ginkgoState(now?: Date): TreeState {
  const { m, d } = jstMonthDay(now), v = md(m, d);
  if (v >= md(4, 1) && v <= md(11, 10)) return 'summer';
  if (v > md(11, 10) && v <= md(12, 10)) return 'autumn';
  return 'winter';
}

/** Dōtonbori street trees (small deciduous): white blossom and fresh leaves in April, green through summer,
 *  orange in November, bare from early December. */
export function streetTreeState(now?: Date): TreeState {
  const { m, d } = jstMonthDay(now), v = md(m, d);
  if (v >= md(4, 1) && v <= md(5, 5)) return 'spring';
  if (v > md(5, 5) && v <= md(10, 31)) return 'summer';
  if (v > md(10, 31) && v <= md(12, 5)) return 'autumn';
  return 'winter';
}

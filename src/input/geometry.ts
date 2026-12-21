export interface Pt { x: number; y: number; }

/** Shortest distance from point p to segment ab. */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + t * dx, cy = a.y + t * dy;
  return Math.hypot(p.x - cx, p.y - cy);
}

/** Does the stroke segment ab pass through a circle at c with radius r? */
export const segmentHitsCircle = (a: Pt, b: Pt, c: Pt, r: number): boolean =>
  distToSegment(c, a, b) <= r;

export interface StrokeSample extends Pt { t: number; }

export function strokeStats(s: StrokeSample[]) {
  if (s.length < 2) return { length: 0, duration: 0, dx: 0, dy: 0 };
  const first = s[0], last = s[s.length - 1];
  let length = 0;
  for (let i = 1; i < s.length; i++) length += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
  return { length, duration: last.t - first.t, dx: last.x - first.x, dy: last.y - first.y };
}

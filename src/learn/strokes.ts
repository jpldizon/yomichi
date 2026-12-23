// Stroke-order data (KanjiVG, CC BY-SA 3.0, https://kanjivg.tagaini.net) and stroke grading for the brush.
// Coordinates are KanjiVG's 109×109 box.

export interface CharStrokes { s: string[]; c: { e: string; o: string; n: number }[] }
const cache = new Map<string, Promise<CharStrokes | null>>();
export function loadStrokes(ch: string): Promise<CharStrokes | null> {
  let p = cache.get(ch);
  if (!p) {
    p = fetch(`strokes/${ch.codePointAt(0)!.toString(16)}.json`).then(r => r.ok ? r.json() as Promise<CharStrokes> : null).catch(() => null);
    cache.set(ch, p);
  }
  return p;
}

export interface Pt { x: number; y: number }
let probe: SVGPathElement | null = null;
/** N evenly spaced points along an SVG path (browser only). */
export function samplePath(d: string, n = 24): Pt[] {
  if (!probe) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
    probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.appendChild(probe); document.body.appendChild(svg);
  }
  probe.setAttribute('d', d);
  const L = probe.getTotalLength(), out: Pt[] = [];
  for (let i = 0; i < n; i++) { const p = probe.getPointAtLength((L * i) / (n - 1)); out.push({ x: p.x, y: p.y }); }
  return out;
}

export const pathLength = (pts: Pt[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

/** Resample a drawn polyline to N points evenly spaced along its length. */
export function resample(pts: Pt[], n = 24): Pt[] {
  if (pts.length < 2) return Array.from({ length: n }, () => ({ ...(pts[0] ?? { x: 0, y: 0 }) }));
  const L = pathLength(pts), step = L / (n - 1), out: Pt[] = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length && out.length < n; i++) {
    let a = pts[i - 1]; const b = pts[i];
    let seg = Math.hypot(b.x - a.x, b.y - a.y);
    while (acc + seg >= step && out.length < n) {
      const t = (step - acc) / seg;
      a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      out.push(a); seg = Math.hypot(b.x - a.x, b.y - a.y); acc = 0;
    }
    acc += seg;
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out;
}

export type StrokeGrade = 'perfect' | 'good' | 'ok' | 'reversed' | 'off';
/**
 * Grade a drawn stroke against the model stroke (both in 109-box coordinates): average distance between
 * evenly spaced points, so shape, position and direction all count. Short strokes (dots) are judged by
 * position more leniently.
 */
export function gradeStroke(drawn: Pt[], model: Pt[]): { grade: StrokeGrade; dist: number } {
  const n = model.length, d = resample(drawn, n);
  const mean = (a: Pt[], b: Pt[]) => a.reduce((s, p, i) => s + Math.hypot(p.x - b[i].x, p.y - b[i].y), 0) / n;
  const fwd = mean(d, model), rev = mean([...d].reverse(), model);
  const short = pathLength(model) < 14;
  const tol = short ? 1.6 : 1;
  if (pathLength(drawn) < pathLength(model) * (short ? 0.15 : 0.35)) return { grade: 'off', dist: fwd };
  if (fwd <= 5.5 * tol) return { grade: 'perfect', dist: fwd };
  if (fwd <= 9.5 * tol) return { grade: 'good', dist: fwd };
  if (fwd <= 13.5 * tol) return { grade: 'ok', dist: fwd };
  if (rev <= 10 * tol && rev < fwd * 0.6) return { grade: 'reversed', dist: fwd };
  return { grade: 'off', dist: fwd };
}

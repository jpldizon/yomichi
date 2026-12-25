// Warlords' painted miniatures: one atlas per army (tools/cut_warlords.py), scaled once per size and kept.
import ATLAS from './warlordsAtlas.json';
import type { Kind } from './warlordsSim';

type Frame = [x: number, y: number, w: number, h: number, cx: number, baseW: number, foot: number];
export type ArtName = keyof typeof ATLAS;
const F = ATLAS as unknown as Record<ArtName, Frame>;
export const UNOWNED = 4;
export const artOf = (k: Kind, pro: boolean): ArtName => (pro && k !== 'taisho' ? `${k}_pro` : k) as ArtName;

let sheets: HTMLImageElement[] | null = null, loading: Promise<boolean> | null = null;
/** Load the five atlases. False if they can't be fetched: the board then falls back to plain wooden pieces. */
export const loadWarArt = (): Promise<boolean> => loading ??= Promise.all([0, 1, 2, 3, 4].map(async i => { const im = new Image(); im.src = `art/war/${i}.webp`; await im.decode(); return im; }))
  .then(a => { sheets = a; return true; }).catch(() => { loading = null; return false; });
export const warArtReady = () => !!sheets;

const cache = new Map<string, HTMLCanvasElement>();
export const clearWarCache = () => cache.clear();
/** Draw a sprite with the middle of its base at x and its lowest point at foot. `w` is the width of the base (pieces) or of the whole tile (places). */
export function drawArt(g: CanvasRenderingContext2D, name: ArtName, seat: number, x: number, foot: number, w: number, dpr: number, dim = false) {
  const f = F[name], place = !(name in KIND_NAMES), k = w / (place ? f[2] : f[5]), dw = f[2] * k, dh = f[3] * k, key = `${name}|${seat}|${Math.round(w * dpr)}|${dim}`;
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = Math.ceil(dw * dpr); c.height = Math.ceil(dh * dpr);
    const q = c.getContext('2d')!; q.imageSmoothingQuality = 'high'; q.drawImage(sheets![seat], f[0], f[1], f[2], f[3], 0, 0, c.width, c.height);
    if (dim) { q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(28,22,34,.5)'; q.fillRect(0, 0, c.width, c.height); }
    cache.set(key, c);
  }
  g.drawImage(c, x - f[4] * k, foot - f[6] * k, dw, dh);
}
const KIND_NAMES: Record<string, 1> = Object.fromEntries(Object.keys(ATLAS).filter(k => !/^(castle|town|rock)/.test(k)).map(k => [k, 1]));

/** The same sprite as an HTML element, for the hand and the guide. */
export function artHtml(k: Kind, h: number, pro = false): string {
  const f = F[artOf(k, pro)], s = h / f[3];
  return `<i class="wr-pic" style="width:${f[2] * s}px;height:${h}px;background-image:url(art/war/0.webp);background-size:${1000 * s}px auto;background-position:${-f[0] * s}px ${-f[1] * s}px"></i>`;
}

const hash = (x: number, y: number, n: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c: number[], a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
const GRASS = [[104, 132, 62], [94, 122, 56], [116, 140, 68], [100, 126, 66]], LAND = [[52, 104, 196], [188, 58, 54], [128, 74, 178], [232, 166, 38]];

/** The wooden board and its tiles, painted once per change of land. P gives a tile's top corner. */
export function paintBoard(g: CanvasRenderingContext2D, N: number, A: number, P: (x: number, y: number) => { x: number; y: number }, land: (number | null)[]) {
  const poly = (pts: { x: number; y: number }[], fill: string | CanvasGradient) => { g.fillStyle = fill; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.fill(); };
  const m = 0.42, h = A * 0.62, up = (p: { x: number; y: number }, d: number) => ({ x: p.x, y: p.y + d });
  const T = P(-m, -m), R = P(N + m, -m), B = P(N + m, N + m), L = P(-m, N + m);
  // shadow on the table
  g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = A * 1.1; g.shadowOffsetY = A * 0.5 * g.getTransform().a; poly([up(T, 0), up(R, h), up(B, h), up(L, h)], '#150c08'); g.restore();
  const side = (a: { x: number; y: number }, b: { x: number; y: number }, c0: string, c1: string) => {
    const gr = g.createLinearGradient(0, B.y, 0, B.y + h); gr.addColorStop(0, c0); gr.addColorStop(1, c1); poly([a, b, up(b, h), up(a, h)], gr);
    g.strokeStyle = 'rgba(20,10,5,.35)'; g.lineWidth = 1; for (const t of [0.34, 0.68]) { g.beginPath(); g.moveTo(a.x, a.y + h * t); g.lineTo(b.x, b.y + h * t); g.stroke(); }
    g.strokeStyle = 'rgba(12,6,4,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a.x, a.y + h); g.lineTo(b.x, b.y + h); g.stroke();
  };
  side(L, B, '#6a4426', '#3c2415'); side(R, B, '#7d5230', '#4a2d1a');
  poly([T, R, B, L], '#8a5d36');
  g.strokeStyle = 'rgba(255,214,150,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L.x, L.y); g.lineTo(B.x, B.y); g.lineTo(R.x, R.y); g.stroke();
  g.strokeStyle = 'rgba(24,12,6,.7)'; g.beginPath(); g.moveTo(L.x, L.y); g.lineTo(T.x, T.y); g.lineTo(R.x, R.y); g.stroke();
  // the well the tiles sit in
  const e = 0.07; poly([P(-e, -e), P(N + e, -e), P(N + e, N + e), P(-e, N + e)], '#24160d');
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = land[y * N + x], a = P(x, y), base = GRASS[Math.floor(hash(x, y, 1) * 4)], c = o === null ? base : mix(base, LAND[o], 0.8), v = (hash(x, y, 2) - 0.5) * 16, col = c.map(q => Math.max(0, Math.min(255, q + v)));
    const q = 0.035, tl = { x: a.x, y: a.y + q * A }, tr = { x: a.x + A - 2 * q * A, y: a.y + A / 2 }, br = { x: a.x, y: a.y + A - q * A }, bl = { x: a.x - A + 2 * q * A, y: a.y + A / 2 };
    const gr = g.createLinearGradient(a.x - A, a.y, a.x + A, a.y + A); gr.addColorStop(0, css(mix(col, [255, 236, 190], 0.14))); gr.addColorStop(1, css(mix(col, [20, 14, 30], 0.14)));
    poly([tl, tr, br, bl], gr);
    g.save(); g.beginPath(); g.moveTo(tl.x, tl.y); g.lineTo(tr.x, tr.y); g.lineTo(br.x, br.y); g.lineTo(bl.x, bl.y); g.clip();
    for (let i = 0; i < 9; i++) {                      // soft tufts and worn patches
      const u = hash(x, y, 10 + i), w = hash(x, y, 30 + i), px = a.x + (u - w) * A, py = a.y + (u + w) * A / 2, big = i < 3, r = A * (big ? 0.2 + 0.16 * hash(x, y, 50 + i) : 0.05);
      g.fillStyle = css(mix(col, i & 1 ? [255, 240, 190] : [18, 26, 20], big ? 0.12 : 0.3), big ? 0.6 : 0.85); g.beginPath(); g.ellipse(px, py, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    g.lineWidth = 1; g.strokeStyle = css(mix(col, [255, 244, 210], 0.45), 0.7); g.beginPath(); g.moveTo(bl.x, bl.y); g.lineTo(tl.x, tl.y); g.lineTo(tr.x, tr.y); g.stroke();
    g.strokeStyle = css(mix(col, [10, 8, 14], 0.55), 0.8); g.beginPath(); g.moveTo(bl.x, bl.y); g.lineTo(br.x, br.y); g.lineTo(tr.x, tr.y); g.stroke();
  }
  // lantern light falls from the top left
  const li = g.createRadialGradient(L.x + (T.x - L.x) * 0.6, T.y, A, L.x + (T.x - L.x) * 0.6, T.y, A * N * 1.7); li.addColorStop(0, 'rgba(255,190,100,.2)'); li.addColorStop(0.5, 'rgba(120,60,60,.05)'); li.addColorStop(1, 'rgba(16,8,40,.34)');
  poly([T, R, B, L], li);
}

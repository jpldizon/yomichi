// Echo Ricochet physics: shared by the solver, the aim preview and the real shot (pure, testable).

export type Side = 'top' | 'left' | 'bottom' | 'none';   // 'none': all four walls closed (JP playtest, 22 Dec)
export interface Circle { x: number; y: number; r: number }
export interface Layout { W: number; H: number; open: Side; seals: Circle[]; bumpers: Circle[]; zone: { x0: number; y0: number; x1: number; y1: number }; orbR: number; need: number; speed: number }
export interface Sim { hit: number; bounces: number; exited: boolean; path: { x: number; y: number; b: number }[] }


// ---------- physics (shared by the solver, the preview and the real shot) ----------
export const DT = 1 / 240, MAX_T = 4.5;
export function simulate(L: Layout, x: number, y: number, ang: number, maxBounces = 99): Sim {
  let vx = Math.cos(ang) * L.speed, vy = Math.sin(ang) * L.speed, b = 0;
  const path = [{ x, y, b }];
  const r = L.orbR;
  for (let step = 0; step * DT < MAX_T; step++) {
    x += vx * DT; y += vy * DT;
    // walls (the open side lets the orb out)
    if (x < r) { if (L.open === 'left') return { hit: -1, bounces: b, exited: true, path }; x = r; vx = -vx; b++; path.push({ x, y, b }); }
    if (x > L.W - r) { x = L.W - r; vx = -vx; b++; path.push({ x, y, b }); }
    if (y < r) { if (L.open === 'top') return { hit: -1, bounces: b, exited: true, path }; y = r; vy = -vy; b++; path.push({ x, y, b }); }
    if (y > L.H - r) { if (L.open === 'bottom') return { hit: -1, bounces: b, exited: true, path }; y = L.H - r; vy = -vy; b++; path.push({ x, y, b }); }
    // bumpers reflect about the contact normal
    for (const m of L.bumpers) {
      const dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy);
      if (d < m.r + r) {
        const nx = dx / d, ny = dy / d, dot = vx * nx + vy * ny;
        if (dot < 0) { vx -= 2 * dot * nx; vy -= 2 * dot * ny; b++; path.push({ x, y, b }); }
        x = m.x + nx * (m.r + r + 0.5); y = m.y + ny * (m.r + r + 0.5);
      }
    }
    if (b > maxBounces) return { hit: -1, bounces: b, exited: false, path };
    // seals: harmless until charged; a charged orb locks on contact and is never pulled toward one (JP, 24 Dec: the pull
    // could drag a good shot into a wrong answer)
    if (b >= L.need) {
      for (let i = 0; i < L.seals.length; i++) {
        const s = L.seals[i], dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy);
        if (d < s.r + r) { path.push({ x, y, b }); return { hit: i, bounces: b, exited: false, path }; }
      }
    }
    if (step % 6 === 0) path.push({ x, y, b });
  }
  return { hit: -1, bounces: b, exited: false, path };
}

/** Every seal must be reachable with a legal (charged) shot from somewhere in the launch zone. */
export function solvable(L: Layout): boolean {
  const found = L.seals.map(() => false);
  const { x0, y0, x1, y1 } = L.zone;
  for (let gx = 0; gx < 4; gx++) for (let gy = 0; gy < 4; gy++) {
    const x = x0 + (x1 - x0) * (gx + 0.5) / 4, y = y0 + (y1 - y0) * (gy + 0.5) / 4;
    for (let a = 0; a < 360; a += 2) {
      const s = simulate(L, x, y, a * Math.PI / 180, L.need + 3);
      if (s.hit >= 0) found[s.hit] = true;
      if (found.every(Boolean)) return true;
    }
  }
  return false;
}

/** How many bounces charge the orb: 1 to 3, evenly, never the same number three times running. */
export function nextNeed(recent: number[], rand: () => number = Math.random): number {
  const [a, b] = recent.slice(-2), pool = [1, 2, 3].filter(n => !(a === n && b === n));
  return pool[Math.floor(rand() * pool.length)];
}

export function makeLayout(W: number, H: number, needWanted: number, bumpers: number): Layout {
  const R = Math.min(W, H) * 0.085, rand = (a: number, b: number) => a + Math.random() * (b - a);
  for (let attempt = 0; attempt < 40; attempt++) {
    const need = attempt < 30 ? needWanted : 1;            // never ship an unsolvable field
    const L: Layout = {
      W, H, need, open: 'none',
      seals: [], bumpers: [], orbR: R * 0.32, speed: Math.max(W, H) * 1.5,
      zone: { x0: W * 0.76, y0: R * 0.5, x1: W - R * 0.5, y1: H - R * 0.5 },
    };
    const clear = (c: Circle, min: number) => [...L.seals, ...L.bumpers].every(o => Math.hypot(o.x - c.x, o.y - c.y) > min);
    // answers spread out (JP, 22 Dec: neighbouring seals were impossible to choose between): one seal per
    // third of the answer area along its longer side, and well apart from each other
    const ax0 = R * 1.4, ax1 = W * 0.62, ay0 = R * 1.4, ay1 = H - R * 1.4, alongX = ax1 - ax0 >= ay1 - ay0;
    const minGap = R * (attempt < 20 ? 4.2 : 3.4);
    for (let i = 0, g = 0; i < 3 && g < 300; g++) {
      const band = (lo: number, hi: number) => { const w = (hi - lo) / 3; return rand(lo + w * i + R * 0.3, lo + w * (i + 1) - R * 0.3); };
      const c = alongX ? { x: band(ax0, ax1), y: rand(ay0, ay1), r: R } : { x: rand(ax0, ax1), y: band(ay0, ay1), r: R };
      if (clear(c, minGap)) { L.seals.push(c); i++; }
    }
    for (let i = 0, g = 0; i < (attempt < 30 ? bumpers : 0) && g < 300; g++) {
      const c = { x: rand(W * 0.25, W * 0.7), y: rand(R * 2, H - R * 2), r: R * 0.7 };
      if (clear(c, R * 2.4)) { L.bumpers.push(c); i++; }
    }
    if (L.seals.length === 3 && solvable(L)) return L;
  }
  throw new Error('no solvable layout');
}


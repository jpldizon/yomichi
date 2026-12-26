/**
 * Where a shop's door is and which way it faces, worked out from the wall itself: the nearest side of its building to
 * the mapped spot. The building can be moved or resized and the door stays on it, facing in.
 * Returns the standing spot 1 m out from the wall, and the direction that walks you in.
 */
export function doorOnWall(p: number[][], at: readonly [number, number], half = 1.2): { x: number; y: number; dx: number; dy: number } {
  const mx = p.reduce((s, q) => s + q[0], 0) / p.length, my = p.reduce((s, q) => s + q[1], 0) / p.length;
  let best = { d: Infinity, x: at[0], y: at[1], dx: 0, dy: -1 };
  p.forEach(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, by - ay); if (L < 0.5) return;
    const ux = (bx - ax) / L, uy = (by - ay) / L, m = Math.min(half, L / 2);
    const raw = (at[0] - ax) * ux + (at[1] - ay) * uy, near = Math.max(0, Math.min(L, raw)), t = Math.max(m, Math.min(L - m, raw));
    const d = Math.hypot(ax + ux * near - at[0], ay + uy * near - at[1]);
    let nx = -uy, ny = ux; if (nx * (mx - ax) + ny * (my - ay) < 0) { nx = -nx; ny = -ny; }   // pointing into the building
    if (d < best.d) best = { d, x: ax + ux * t - nx, y: ay + uy * t - ny, dx: nx, dy: ny };
  });
  return { x: best.x, y: best.y, dx: best.dx, dy: best.dy };
}

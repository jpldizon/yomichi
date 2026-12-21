import * as Phaser from 'phaser';

// Grey-box street for the controls prototype: a canal with two bridges and
// building blocks on both banks. Not the art direction (pending gate V2/V5).
export interface Rect { x: number; y: number; w: number; h: number; }

export const WORLD = { w: 2600, h: 1500 };
const CANAL = { y: 700, h: 150 };
const BRIDGES = [{ x: 700, w: 160 }, { x: 1700, w: 160 }];

export function buildStreet(scene: Phaser.Scene): Rect[] {
  const blockers: Rect[] = [];
  const g = scene.add.graphics();
  g.fillStyle(0x2a2a33, 1).fillRect(0, 0, WORLD.w, WORLD.h);

  // paving grid
  g.lineStyle(1, 0x34343f, 1);
  for (let x = 0; x <= WORLD.w; x += 80) g.lineBetween(x, 0, x, WORLD.h);
  for (let y = 0; y <= WORLD.h; y += 80) g.lineBetween(0, y, WORLD.w, y);

  // canal, split by bridges
  g.fillStyle(0x1d3b57, 1).fillRect(0, CANAL.y, WORLD.w, CANAL.h);
  let cx = 0;
  for (const b of BRIDGES) {
    blockers.push({ x: cx, y: CANAL.y, w: b.x - cx, h: CANAL.h });
    g.fillStyle(0x6b5a48, 1).fillRect(b.x, CANAL.y - 10, b.w, CANAL.h + 20);
    cx = b.x + b.w;
  }
  blockers.push({ x: cx, y: CANAL.y, w: WORLD.w - cx, h: CANAL.h });

  // building blocks along the top and bottom edges, with gaps for side streets
  const row = (y: number, h: number) => {
    let x = 40;
    while (x < WORLD.w - 200) {
      const w = 180 + Math.floor(Math.random() * 160);
      blockers.push({ x, y, w, h });
      g.fillStyle(0x3d3d4c, 1).fillRect(x, y, w, h);
      g.fillStyle(0x4b4b5e, 1).fillRect(x, y, w, 18);
      // lit shop front facing the street
      g.fillStyle(0xd9a441, 0.55).fillRect(x + 12, y + (y < CANAL.y ? h - 14 : 0), w - 24, 14);
      x += w + (Math.random() < 0.3 ? 120 : 24);
    }
  };
  row(0, 260);
  row(WORLD.h - 260, 260);

  // lanterns for scale
  for (let x = 120; x < WORLD.w; x += 240) {
    g.fillStyle(0xff8a3d, 0.9).fillCircle(x, CANAL.y - 26, 7);
    g.fillStyle(0xff8a3d, 0.9).fillCircle(x + 120, CANAL.y + CANAL.h + 26, 7);
  }
  return blockers;
}

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

import { describe, expect, it } from 'vitest';
// @ts-expect-error no node types in the app's config
import fs from 'node:fs';
import DRAWN from '../src/content/yokaiArt.json';
import { bossOf, foesIn, nextFoe } from '../src/content/yokai';
import { lineOf } from '../src/world/shopTalk';
describe('spirits', () => {
  it('every town has someone to meet, and never the same one twice running', () => { for (const t of ['dotonbori', 'shinsekai', 'nakasu']) { const n = foesIn(t).length; expect(n).toBeGreaterThan(0); let was = ''; for (let i = 0; i < 40; i++) { const f = nextFoe(t); if (n > 1) expect(f.art).not.toBe(was); was = f.art; } } });
  it('whoever is in the game has all three poses, and a great spirit all its lines', () => {
    for (const t of ['dotonbori', 'shinsekai', 'nakasu']) for (const f of [...foesIn(t), bossOf(t)]) if (f) { for (const p of ['idle', 'charge', 'lunge']) expect(fs.existsSync(`public/art/enemy/${f.art}-${p}.webp`), f.art).toBe(true); if (f.says) for (const n of ['1', '2', '2b', '3']) expect(lineOf(f.says + n)?.ja, f.says + n).toBeTruthy(); }
    expect(DRAWN.length).toBeGreaterThan(1);
  });
});

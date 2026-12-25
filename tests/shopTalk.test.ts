import { describe, expect, it } from 'vitest';
import { BOWLS, smallTalk, visit, type TalkId } from '../src/world/shopTalk';
import { PAINTED } from '../src/world/paintedRooms';
import { rng } from '../src/world/interiors';
describe('shop conversations', () => {
  it('every question can be answered with what is on the order card, and only one reply fits', () => {
    for (const id of ['ramen', 'konbini', 'kushi', 'udon', 'teishoku', 'sweets', 'boutique'] as TalkId[]) for (let s = 0; s < 300; s++) {
      const v = visit(id, rng(s).r, BOWLS[s % 4].id); let asked = 0;
      for (const t of v.turns) {
        expect(t.say === null || (!!t.say?.ja && !t.say.ja.includes('円}')), `${id} ${s}`).toBe(true);
        if (t.want === '*' || !t.replies.length) continue;
        expect(t.replies.filter(r => r.means === t.want).length, `${id} ${s} ${t.want}`).toBe(1); if (t.replies.length > 1) asked++;
        expect(new Set(t.replies.map(r => r.ja)).size).toBe(t.replies.length);
      }
      expect(v.order.length, id).toBe(asked); expect(v.order.every(Boolean)).toBe(true);
    }
  });
  it('every customer has something to say', () => { for (const R of Object.values(PAINTED)) for (const p of R.people) if (!p.rival) expect(smallTalk(p.id), p.id).toBeTruthy(); });
});

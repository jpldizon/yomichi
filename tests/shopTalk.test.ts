import { describe, expect, it } from 'vitest';
import { BOWLS, doorLine, partingLine, smallTalk, visit, type Step, type TalkId } from '../src/world/shopTalk';
import { PAINTED } from '../src/world/paintedRooms';
import { rng } from '../src/world/interiors';
const ALL: TalkId[] = ['ramen', 'konbini', 'kushi', 'udon', 'teishoku', 'sweets', 'boutique', 'standing', 'shogi', 'arcade', 'coffee'];
describe('shop conversations', () => {
  it('any answer moves the conversation on, and every one of them ends', () => {
    for (const id of ALL) for (let s = 0; s < 400; s++) {
      const R = rng(s).r, talk = visit(id, R, BOWLS[s % 4].id, s % 3, s % 2 === 0), seen: Step[] = []; let st = talk.next();
      while (!st.done) {
        const t = st.value; seen.push(t); expect(seen.length, `${id} ${s}`).toBeLessThan(30);
        expect(t.say || t.replies.length, `${id} ${s}`).toBeTruthy(); if (t.say) { expect(t.say.ja).toBeTruthy(); expect(t.say.ja + t.say.en).not.toContain('円}'); }
        expect(t.replies.length).toBeLessThanOrEqual(4); expect(new Set(t.replies.map(r => r.ja)).size).toBe(t.replies.length); for (const r of t.replies) expect(r.ja && r.en && r.means).toBeTruthy();
        st = talk.next(t.replies.length ? t.replies[Math.floor(R() * t.replies.length)].means : '');
      }
      expect(seen.length).toBeGreaterThan(1);
    }
  });
  it('staff react to what you said', () => {
    const run = (id: TalkId, answers: Record<string, string>) => { const talk = visit(id, () => 0.3), said: string[] = []; let st = talk.next(); while (!st.done) { const t = st.value; if (t.say) said.push(t.say.ja); const a = t.replies.find(r => Object.values(answers).includes(r.means)) ?? t.replies[0]; st = talk.next(a?.means ?? ''); } return said.join(' '); };
    expect(run('boutique', { a: 'jacket', b: 'unsure', c: 'try', d: 'buy' })).toContain('お測'); expect(run('boutique', { a: 'looking' })).toContain('ごゆっくりご覧'); expect(run('boutique', { a: 'big' })).toContain('小{ちい}さいサイズ');
    expect(run('konbini', { a: 'card' })).toContain('カードをお願'); expect(run('konbini', { a: 'cash' })).toContain('ちょうど');
  });
  it('every customer has something to say', () => { for (const R of Object.values(PAINTED)) for (const p of R.people) if (!p.rival) { expect(smallTalk(p.id).length, p.id).toBeGreaterThan(0); for (const l of smallTalk(p.id)) expect(l?.ja, p.id).toBeTruthy(); } });
  it('coming back is greeted as coming back', () => { for (const id of ['standing', 'shogi', 'arcade', 'coffee'] as TalkId[]) { expect(doorLine(id, 0)!.ja).toBeTruthy(); expect(doorLine(id, 1)!.ja).not.toBe(doorLine(id, 0)!.ja); expect(partingLine(id)!.ja).toBeTruthy(); } });
});

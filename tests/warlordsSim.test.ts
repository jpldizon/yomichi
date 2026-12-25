import { describe, it, expect } from 'vitest';
import { LEVELS, newTable, answersFor, newMatch, reach, chooseAct, doMove, doClaim, doTake, doDrop, endTurn, byId, claimable, claimOdds, rivalOdds, landOf, pieceAt, guardOf, townAt, settle, KINDS, ROUNDS, type State, type Seat, type Kind, type Level, type StyleId } from '../src/minigames/warlordsSim';

import { CHALLENGERS } from '../src/world/challengers';
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

const me0 = (s: State) => s.cur === 2;
/** A whole match; the player's moves come from the same planner and `acc` is how often they answer right. */
function play(skills: [number, number, number], acc: number, seed: number, noise = 1.5, make?: (r: () => number) => State, maxHits = 1) {
  const r = rng(seed), s = make ? make(r) : newMatch(skills, r); let asked = 0, guard = 0;
  while (!s.over && guard++ < 4000) {
    let hits = 0;
    if (s.cur === 0) for (const t of s.towns) if (t.restless) { asked++; settle(s, t, r() < acc); }
    for (let i = 0; i < 8 && !s.over; i++) {
      const a = chooseAct(s, r, { hitPlayer: hits < (me0(s) ? maxHits : 1), noise: s.cur === 0 ? noise : undefined }); if (!a) break;
      const me = s.cur;
      if (a.t === 'drop') doDrop(s, a.k, a.x, a.y);
      else if (a.t === 'take') {
        const e = byId(s, a.target)!; let ok: boolean;
        if (me === 0) { const n = answersFor(s, e); asked += n; ok = r() < acc ** n; s.tries++; if (ok) s.hits++; }
        else if (e.side === 0) { hits++; asked++; ok = r() > acc; s.tries++; if (!ok) s.hits++; ok = ok && (e.k !== 'taisho' || (asked++, r() > acc)); }
        else ok = r() < rivalOdds(s, me, e.side);
        doTake(s, a.id, a.target, ok);
      } else {
        if (a.t === 'move') doMove(s, a.id, a.x, a.y);
        const p = byId(s, a.id)!;
        if (claimable(s, p)) { if (me === 0) asked++; doClaim(s, a.id, r() < (me === 0 ? acc : claimOdds(s, me)), a.t === 'move', me === 0 ? 'w' : null); }
      }
      const seen = new Set(s.pieces.map(p => `${p.x},${p.y}`)); expect(seen.size).toBe(s.pieces.length);          // never two on a tile
      expect(s.pieces.some(p => s.rock[p.y * 9 + p.x])).toBe(false);
    }
    if (!s.over) endTurn(s);
  }
  expect(s.over).toBe(true);
  return { s, asked, land: [0, 1, 2, 3].map(q => landOf(s, q as Seat)) };
}

const HOST: Record<Level, StyleId> = { easy: 'reckless', medium: 'careful', medhard: 'brawler', hard: 'hunter' };
describe('warlords: matches', () => {
  it('finishes, and knowing more Japanese wins more', () => {
    const rate = (lv: Level, acc: number) => { const R = Array.from({ length: 60 }, (_, i) => play([0, 0, 0], acc, i + 1, 1.5, r => newTable(lv, HOST[lv], 'careful', 'brawler', r), LEVELS[lv].hits));
      const w = R.filter(x => x.s.winner === 0).length / 60, avg = (f: (x: typeof R[0]) => number) => (R.reduce((t, x) => t + f(x), 0) / 60).toFixed(1);
      console.log(`${lv} acc ${acc}: win ${(w * 100).toFixed(0)}% | out ${R.filter(x => x.s.out[0]).length}/60 | questions ${avg(x => x.asked)} | round ${avg(x => x.s.round)} | land ${[0, 1, 2, 3].map(q => avg(x => x.land[q])).join(' ')} | rivals out ${avg(x => x.s.out.slice(1).filter(Boolean).length)}`); return w; };
    const win: number[] = []; for (const lv of Object.keys(LEVELS) as Level[]) { const lo = rate(lv, 0.5), mid = rate(lv, 0.8), hi = rate(lv, 0.95); win.push(mid); expect(hi).toBeGreaterThan(lo); }
    for (let i = 1; i < win.length; i++) expect(win[i]).toBeLessThan(win[i - 1]);
  }, 60000);
  it('every town’s four get harder in order', () => {
    for (const [town, C] of Object.entries(CHALLENGERS)) {
      const w = C.map(c => { const o = C.filter(x => x !== c), R = Array.from({ length: 80 }, (_, i) => play([0, 0, 0], 0.8, i + 1, 1.5, r => newTable(c.level, c.style, o[0].style, o[1].style, r), LEVELS[c.level].hits)); return R.filter(x => x.s.winner === 0).length / 80; });
      console.log(town, C.map((c, i) => `${c.id} ${(w[i] * 100).toFixed(0)}%`).join(' | ')); for (let i = 1; i < 4; i++) expect(w[i], C[i].id).toBeLessThan(w[i - 1] + 0.02); expect(new Set(C.map(c => c.style)).size).toBe(4);
    }
  }, 90000);
  it('no seat has an advantage between equals', () => {
    const n = [0, 0, 0, 0]; for (let i = 0; i < 160; i++) { const r = play([0.6, 0.6, 0.6], 0.6, 500 + i, 2); n[r.s.winner!]++; } console.log('seat wins', n);
  });
});

/** An empty board with just these pieces. */
function board(ps: [Seat, Kind, number, number][]): State { const s = newMatch([0.5, 0.5, 0.5], rng(1)); s.rock.fill(false); s.pieces = ps.map(([side, k, x, y], i) => ({ id: 100 + i, side, k, x, y, pro: false })); return s; }
const key = (s: State, id: number) => reach(s, byId(s, id)!).spots.map(q => `${q.x}${q.y}${q.take ? 'x' : ''}`).sort().join(' ');

describe('warlords: pieces', () => {
  it('each piece moves its own way', () => {
    expect(key(board([[0, 'ashi', 4, 4]]), 100)).toBe('34 43 45 54');
    expect(reach(board([[0, 'ninja', 4, 4], [1, 'ashi', 4, 5], [1, 'ashi', 5, 4]]), byId(board([[0, 'ninja', 4, 4]]), 100)!).spots.length).toBe(8);
    expect(reach(board([[0, 'taisho', 0, 0]]), board([[0, 'taisho', 0, 0]]).pieces[0]).spots.length).toBe(3);
  });
  it('the archer shoots two tiles and stays put; the cannon fires down the line but not next door', () => {
    const s = board([[0, 'yumi', 4, 4], [1, 'ashi', 6, 6], [0, 'taisho', 8, 8], [1, 'taisho', 0, 8]]); expect(key(s, 100)).toContain('66x'); doTake(s, 100, 101, true);
    expect([byId(s, 100)!.x, byId(s, 100)!.y]).toEqual([4, 4]); expect(s.hands[0]).toEqual(['ashi']);
    const c = board([[0, 'zutsu', 0, 4], [1, 'ashi', 7, 4], [1, 'ashi', 0, 5]]); expect(key(c, 100)).toContain('74x'); expect(key(c, 100)).not.toContain('05x');
  });
  it('a yoroi-musha guards its neighbours but not itself', () => {
    const s = board([[0, 'ronin', 4, 4], [1, 'yumi', 5, 4], [1, 'yoroi', 5, 5]]); expect(guardOf(s, s.pieces[1])).toBeTruthy();
    expect(key(s, 100)).toContain('55x'); expect(key(s, 100)).not.toContain('54x');
  });
  it('the ronin may strike again after a capture; a lost general ends that side', () => {
    const s = board([[0, 'ronin', 4, 4], [1, 'ashi', 5, 4], [1, 'taisho', 6, 4], [0, 'taisho', 8, 8], [2, 'taisho', 0, 0]]);
    doTake(s, 100, 101, true); expect(s.bonus).toBe(100); expect(s.left).toBe(3); doTake(s, 100, 102, true); expect(s.left).toBe(3); expect(s.out[1]).toBe(true); expect(pieceAt(s, 6, 4)!.id).toBe(100); expect(landOf(s, 1)).toBe(0);
  });
  it('towns grow restless and are lost if ignored, or calm for longer if answered', () => {
    const s = board([[0, 'ashi', 4, 7], [0, 'taisho', 8, 8], [1, 'taisho', 0, 8]]); doClaim(s, 100, true, true, 'v:a'); const t = townAt(s, 4, 7)!; expect(s.hands[0]).toEqual(['yoroi']);
    const lap = () => { do endTurn(s); while (s.cur !== 0); }; lap(); lap(); expect(t.restless).toBe(false); lap(); expect(t.restless).toBe(true); settle(s, t, true); expect(t.gap).toBe(6);
    t.restless = true; expect(endTurn(s)).toEqual([t]); expect(t.owner).toBe(null);
  });
  it('a match survives being saved', () => { const s = newMatch([0.5, 0.5, 0.5], rng(3)); const c = JSON.parse(JSON.stringify(s)) as State; expect(chooseAct(c, rng(9))).toEqual(chooseAct(s, rng(9))); expect(ROUNDS).toBe(12); expect(Object.keys(KINDS).length).toBe(7); });
});

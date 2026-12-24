import { describe, it, expect } from 'vitest';
import { TowerSim, AB, UNITS, AI, aiDecide, aiRoundScore, roundReward, UNIT, CAP, START, PASSIVE_EVERY, MATCH, OVERTIME, ROUND, ROUND_GAP, type Difficulty, type Side, type UnitId } from '../src/minigames/towerSim';

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

/** A whole match between two AI profiles (the player side played by an AI too). */
function play(pa: Difficulty, pb: Difficulty, seed: number) {
  const r = rng(seed), sim = new TowerSim(r), gold = [START, START], plan = [{ holdUntil: 0 }, { holdUntil: 0 }] as { next?: never; holdUntil: number }[];
  const dt = 1 / 30; let nextPassive = PASSIVE_EVERY, nextRound = 6, think = 0, rounds = [0, 0];
  while (sim.winner === null && sim.t < MATCH + OVERTIME) {
    sim.step(dt);
    if (sim.t >= nextPassive) { gold[0] = Math.min(CAP, gold[0] + 1); gold[1] = Math.min(CAP, gold[1] + 1); nextPassive += sim.t > MATCH ? PASSIVE_EVERY / 2 : PASSIVE_EVERY; }
    if (sim.t >= nextRound + ROUND) {
      const tg = 2 + Math.floor(r() * 3), a = aiRoundScore(AI[pa], tg, r), b = aiRoundScore(AI[pb], tg, r);
      if (a > b) { gold[0] = Math.min(CAP, gold[0] + roundReward(sim.towersLost(0))); rounds[0]++; }
      else if (b > a) { gold[1] = Math.min(CAP, gold[1] + roundReward(sim.towersLost(1))); rounds[1]++; }
      else { gold[0] = Math.min(CAP, gold[0] + 1); gold[1] = Math.min(CAP, gold[1] + 1); }
      nextRound += ROUND + ROUND_GAP;
    }
    if (sim.t >= think) {
      think = sim.t + 0.5;
      for (const s of [0, 1] as Side[]) { const u = aiDecide(sim, AI[s ? pb : pa], gold[s], r, plan[s], s); if (u && UNIT[u].cost <= gold[s]) { gold[s] -= UNIT[u].cost; sim.spawn(s, u); } }
    }
  }
  const lost = [sim.towersLost(0), sim.towersLost(1)];
  const winner = sim.winner ?? (lost[1] > lost[0] ? 0 : lost[0] > lost[1] ? 1 : null);
  return { winner, t: sim.t, lost, rounds };
}

describe('tower battle sim', () => {
  it('matches end and last a reasonable time', () => {
    const res = Array.from({ length: 40 }, (_, i) => play('medium', 'medium', i + 1));
    const ts = res.map(r => r.t), avg = ts.reduce((a, b) => a + b, 0) / ts.length;
    console.log('medium v medium', { avg: Math.round(avg), wins0: res.filter(r => r.winner === 0).length, wins1: res.filter(r => r.winner === 1).length, draws: res.filter(r => r.winner === null).length, castles: res.filter(r => r.t < MATCH + OVERTIME - 0.1).length });
    expect(avg).toBeGreaterThan(60);
  });
  it('better Japanese wins more often, but not always', () => {
    for (const [a, b] of [['hard', 'easy'], ['medhard', 'medium'], ['medium', 'easy'], ['hard', 'medhard']] as [Difficulty, Difficulty][]) {
      const res = Array.from({ length: 40 }, (_, i) => play(a, b, 100 + i));
      const w = res.filter(r => r.winner === 0).length, l = res.filter(r => r.winner === 1).length;
      console.log(a, 'v', b, { w, l, d: 40 - w - l, avgT: Math.round(res.reduce((s, r) => s + r.t, 0) / 40), towers: res.map(r => r.lost.join('-')).slice(0, 10).join(' ') });
      expect(w).toBeGreaterThan(l);
    }
  });
});

const DT = 1 / 30;
const run = (sim: TowerSim, secs: number, each?: () => void) => { for (let i = 0; i < secs * 30; i++) { sim.step(DT); each?.(); } };
/** Put a unit straight onto the lane. */
const put = (sim: TowerSim, s: Side, id: UnitId, x: number) => { sim.spawn(s, id); const u = sim.units.at(-1)!; u.x = x; u.lane = 0; return u; };

describe('troop abilities', () => {
  it('ninja: unseen past troops and towers, then one big hit, then normal hits', () => {
    const sim = new TowerSim(() => 0.5), n = put(sim, 0, 'ninja', 45), guard = put(sim, 1, 'ashigaru', 50), outer = sim.blds.find(b => b.side === 1 && b.kind === 'outer')!;
    guard.stun = 99; let first = 0;
    run(sim, 6, () => { if (!n.stealth && !first) first = outer.max - outer.hp; if (n.stealth) expect(n.hp).toBe(n.def.hp); });
    expect(first).toBe(AB.ambush); expect(guard.hp).toBe(guard.def.hp); expect(outer.max - outer.hp).toBeGreaterThan(AB.ambush);
  });
  it('ninja: ambushes an archer on the way', () => {
    const sim = new TowerSim(() => 0.5); put(sim, 0, 'ninja', 45); const a = put(sim, 1, 'yumihei', 50);
    run(sim, 2); expect(a.hp).toBeLessThanOrEqual(0);
  });
  it('ronin: the third swing knocks up everyone in line', () => {
    const sim = new TowerSim(() => 0.5); put(sim, 0, 'ronin', 50); const a = put(sim, 1, 'yoroi', 51), b = put(sim, 1, 'yoroi', 56); a.stun = b.stun = 2.6;
    let up = 0; run(sim, 4, () => { up = Math.max(up, [a, b].filter(e => e.airUntil > sim.t).length); });
    expect(up).toBe(2); expect(b.hp).toBeLessThan(b.def.hp);
  });
  it('yumihei: the volley hits and slows everyone in range', () => {
    const sim = new TowerSim(() => 0.5); put(sim, 0, 'yumihei', 45); const foes = [50, 51, 52].map(x => put(sim, 1, 'ashigaru', x));
    run(sim, 0.5); for (const e of foes) { expect(e.hp).toBeLessThan(e.def.hp); expect(e.slowUntil).toBeGreaterThan(sim.t); }
  });
  it('yoroi: rushes to the front and shields the troops behind; alone it just walks', () => {
    const sim = new TowerSim(() => 0.5), a = put(sim, 0, 'ashigaru', 40); sim.spawn(0, 'yoroi'); const y = sim.units.at(-1)!;
    expect(y.charging).toBe(true); let ahead = false; run(sim, 7, () => { if (y.shieldUntil > sim.t && y.x > a.x) ahead = true; }); expect(ahead).toBe(true);
    const s2 = new TowerSim(() => 0.5); s2.spawn(0, 'yoroi'); expect(s2.units[0].charging).toBe(false);
    const s3 = new TowerSim(() => 0.5), f = put(s3, 0, 'ashigaru', 60), k = put(s3, 0, 'yoroi', 61); k.charging = false; k.shieldUntil = 99; f.stun = k.stun = 99;
    put(s3, 1, 'yumihei', 66); run(s3, 3); expect(f.hp).toBe(f.def.hp); expect(k.hp).toBeLessThan(k.def.hp);
  });
  it('no single troop beats every other when spammed on equal money', () => {
    const wins: Record<string, number> = {};
    for (const p of UNITS) for (const q of UNITS) { if (p.id === q.id) continue;
      const sim = new TowerSim(rng(7)), gold = [5, 5]; let next = 4;
      while (sim.winner === null && sim.t < MATCH + OVERTIME) { sim.step(DT); if (sim.t > next) { next += 4; gold[0]++; gold[1]++; }
        if (gold[0] >= p.cost) { gold[0] -= p.cost; sim.spawn(0, p.id); } if (gold[1] >= q.cost) { gold[1] -= q.cost; sim.spawn(1, q.id); } }
      const w = sim.winner ?? (sim.towersLost(1) > sim.towersLost(0) ? 0 : sim.towersLost(0) > sim.towersLost(1) ? 1 : null);
      if (w === 0) (wins[p.id] ??= 0, wins[p.id]++); if (w === 0) console.log('SPAM', p.id, 'beats', q.id); }
    for (const u of UNITS) expect(wins[u.id] ?? 0, u.id).toBeLessThan(UNITS.length - 1);
  });
});

import { describe, it, expect } from 'vitest';
import { TowerSim, AI, aiDecide, aiRoundScore, roundReward, UNIT, CAP, START, PASSIVE_EVERY, MATCH, OVERTIME, ROUND, ROUND_GAP, type Difficulty, type Side } from '../src/minigames/towerSim';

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

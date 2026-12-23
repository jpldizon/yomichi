import { describe, it, expect } from 'vitest';
import { Selection } from '../src/combat/selection';
import { segmentHitsCircle } from '../src/input/geometry';
import { Director } from '../src/combat/director';
import { resolveDefense, damageTaken, displayDamage, nextBranch } from '../src/combat/defense';
import { matchAnswer } from '../src/language/match';
import { normJa } from '../src/language/kana';

describe('kana selection', () => {
  it('arms a branch after three matching slashes', () => {
    const s = new Selection();
    expect(s.slashKana('reading')).toBeNull();
    expect(s.slashKana('reading')).toBeNull();
    expect(s.slashKana('reading')).toBe('reading');
    expect(s.armed()).toBe('reading');
  });
  it('off-branch slashes do not erase progress', () => {
    const s = new Selection();
    s.slashKana('grammar'); s.slashKana('grammar');
    s.slashKana('vocab'); s.slashKana('speaking');
    expect(s.count('grammar')).toBe(2);
    expect(s.slashKana('grammar')).toBe('grammar');
  });
  it('commit clears all progress so nothing carries into the next turn', () => {
    const s = new Selection();
    s.slashKana('vocab'); s.slashKana('vocab');
    for (let i = 0; i < 3; i++) s.slashKana('listening');
    expect(s.commit()).toBe('listening');
    expect(s.count('listening')).toBe(0);
    expect(s.count('vocab')).toBe(0);
    expect(s.commit()).toBeNull();
  });
});

describe('slash geometry', () => {
  it('detects a segment through a circle', () => {
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 10 }, 20)).toBe(true);
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 40 }, 20)).toBe(false);
  });
});

describe('encounter director', () => {
  it('gives at least measured response time plus margin during challenges', () => {
    const d = new Director();
    [1200, 1800, 2400, 1500].forEach(ms => d.recordResponse(ms));
    expect(d.telegraphMs('challenge')).toBeGreaterThanOrEqual(2400 + 400);
    expect(d.telegraphMs('free')).toBeLessThan(d.telegraphMs('challenge'));
  });
});

describe('kanji defense', () => {
  it('parry, block and fail', () => {
    expect(resolveDefense(true, false, 0.3)).toBe('parry');
    expect(resolveDefense(true, false, 0.8)).toBe('block');
    expect(resolveDefense(false, true, 0.2)).toBe('fail');
    expect(resolveDefense(false, false, 1)).toBe('fail');
  });
  it('damage follows the provisional tuning', () => {
    expect(damageTaken(20, 'parry')).toBe(0);
    expect(damageTaken(20, 'block')).toBe(10);
    expect(damageTaken(20, 'fail')).toBe(20);
    expect(displayDamage(4321)).toBe(1000);
  });
});

describe('kana stream', () => {
  it('leans toward the branch being built but still offers others', () => {
    const counts = { reading: 0, listening: 2, grammar: 0, speaking: 0, vocab: 0 };
    const seen = new Set<string>();
    let lead = 0;
    for (let i = 0; i < 400; i++) { const b = nextBranch(counts, null); seen.add(b); if (b === 'listening') lead++; }
    expect(lead / 400).toBeGreaterThan(0.45);
    expect(seen.size).toBe(5);
  });
});

describe('spoken answers', () => {
  it('matches kanji or kana transcripts', () => {
    expect(matchAnswer('いいえ、大丈夫です', ['いいえ、大丈夫{だいじょうぶ}です'], { contains: true }).ok).toBe(true);
    expect(matchAnswer('らーめんをひとつください', ['ラーメンを一{ひと}つください'], { contains: true }).ok).toBe(true);
    expect(normJa('カタカナ')).toBe('かたかな');
  });
});

import { kanaRound, kanaLabels, steerBranch } from '../src/combat/defense';
describe('kana rounds', () => {
  it('always include the target among distinct look-alike options', () => {
    for (let i = 0; i < 200; i++) {
      const r = kanaRound(3);
      expect(r.options).toContain(r.target);
      expect(new Set(r.options).size).toBe(r.options.length);
      expect(r.options.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('kana prompts never ask for a plain match', () => {
  it('romaji prompt, kana pieces; reverse; katakana to hiragana', () => {
    const opts = ['ら', 'る', 'ろ'];
    expect(kanaLabels('romaji', 'ら', opts)).toEqual({ prompt: 'ra', labels: opts });
    expect(kanaLabels('reverse', 'ら', opts)).toEqual({ prompt: 'ら', labels: ['ra', 'ru', 'ro'] });
    expect(kanaLabels('script', 'ら', opts).prompt).toBe('ラ');
    for (let i = 0; i < 100; i++) {
      const r = kanaRound(3);
      for (const m of ['romaji', 'reverse', 'script'] as const) {
        const l = kanaLabels(m, r.target, r.options);
        expect(l.labels).not.toContain(l.prompt); // the prompt never appears verbatim on a piece
      }
    }
  });
});

describe('branch steering', () => {
  it('leans 60% toward the established branch and never offers the last off-branch twice in a row', () => {
    let same = 0;
    for (let i = 0; i < 1000; i++) if (steerBranch('grammar', null) === 'grammar') same++;
    expect(same / 1000).toBeGreaterThan(0.52); expect(same / 1000).toBeLessThan(0.68);
    expect(steerBranch('grammar', 'vocab', () => 0.9)).not.toBe('vocab');
  });
});

import { sakuraState, ginkgoState, streetTreeState } from '../src/core/season';
describe('seasons (JST calendar)', () => {
  it('cherry trees follow the Japanese calendar', () => {
    expect(sakuraState(new Date('2026-12-22T12:00:00Z'))).toBe('winter');
    expect(sakuraState(new Date('2027-04-01T03:00:00Z'))).toBe('spring');
    expect(sakuraState(new Date('2027-07-15T03:00:00Z'))).toBe('summer');
    expect(sakuraState(new Date('2027-11-10T03:00:00Z'))).toBe('autumn');
    // 23:00 UTC on 24 March is already 25 March in Japan
    expect(sakuraState(new Date('2027-03-24T23:00:00Z'))).toBe('spring');
    expect(ginkgoState(new Date('2026-11-25T03:00:00Z'))).toBe('autumn');
    expect(ginkgoState(new Date('2026-12-22T12:00:00Z'))).toBe('winter');
    expect(ginkgoState(new Date('2027-06-01T03:00:00Z'))).toBe('summer');
    expect(streetTreeState(new Date('2026-12-22T12:00:00Z'))).toBe('winter');
    expect(streetTreeState(new Date('2027-04-15T03:00:00Z'))).toBe('spring');
    expect(streetTreeState(new Date('2027-11-15T03:00:00Z'))).toBe('autumn');
  });
});

import { gradeTiming, timingDamage } from '../src/minigames/timing';
describe('Character Slash timing', () => {
  it('grades the release point against the ideal zone, and timing only scales damage', () => {
    expect(gradeTiming(0.78, 0.78, 0.1)).toBe('perfect');
    expect(gradeTiming(0.85, 0.78, 0.1)).toBe('good');
    expect(gradeTiming(0.5, 0.78, 0.1)).toBe('poor');
    expect(timingDamage.perfect).toBeGreaterThan(timingDamage.good);
    expect(timingDamage.poor).toBeGreaterThan(0);   // a correct answer always lands
  });
});

import { makeLayout, simulate } from '../src/minigames/ricochetPhysics';
describe('Echo Ricochet layouts', () => {
  it('every answer seal is reachable with a legal charged shot, at every difficulty and screen shape', () => {
    for (const [W, H] of [[360, 330], [700, 300], [340, 480]]) for (const need of [1, 2, 3]) for (let n = 0; n < 6; n++) {
      const L = makeLayout(W, H, need, need - 1);
      expect(L.seals).toHaveLength(3);
      const found = [false, false, false];
      const { x0, y0, x1, y1 } = L.zone;
      for (let gx = 0; gx < 4 && !found.every(Boolean); gx++) for (let gy = 0; gy < 4; gy++)
        for (let a = 0; a < 360; a += 2) { const s = simulate(L, x0 + (x1 - x0) * (gx + 0.5) / 4, y0 + (y1 - y0) * (gy + 0.5) / 4, a * Math.PI / 180, L.need + 3); if (s.hit >= 0) found[s.hit] = true; }
      expect(found).toEqual([true, true, true]);
    }
  });
  it('an uncharged orb passes through seals', () => {
    const L = makeLayout(400, 300, 3, 0);
    const s = L.seals[0];
    // aim straight at a seal from just beside it: zero bounces, so it must not hit
    const sim = simulate({ ...L, open: 'left' }, s.x + s.r * 2.5, s.y, Math.PI, 0);
    expect(sim.hit).toBe(-1);
  });
});

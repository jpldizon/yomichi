import { describe, it, expect } from 'vitest';
import { Selection } from '../src/combat/selection';
import { segmentHitsCircle } from '../src/input/geometry';
import { FlickDetector, isDodgeSwipe } from '../src/input/dodge';
import { Director } from '../src/combat/director';
import { resolveDefense, damageTaken, displayDamage, nextBranch } from '../src/combat/defense';
import { spokenMatches, normJa } from '../src/combat/content';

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
  it('commit resets only the used branch', () => {
    const s = new Selection();
    s.slashKana('vocab');
    for (let i = 0; i < 3; i++) s.slashKana('listening');
    expect(s.commit()).toBe('listening');
    expect(s.count('listening')).toBe(0);
    expect(s.count('vocab')).toBe(1);
    expect(s.commit()).toBeNull();
  });
});

describe('slash geometry', () => {
  it('detects a segment through a circle', () => {
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 10 }, 20)).toBe(true);
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 40 }, 20)).toBe(false);
  });
});

describe('dodge candidates', () => {
  it('flick fires on a fast centre-to-edge push only', () => {
    const f = new FlickDetector();
    expect(f.update(0.1, 0)).toBe(false);
    expect(f.update(0.95, 80)).toBe(true);
    expect(f.update(0.95, 90)).toBe(false); // fires once
    const g = new FlickDetector();
    g.update(0.1, 0);
    expect(g.update(0.95, 400)).toBe(false); // too slow: just running
  });
  it('swipe dodges only when nothing was cut', () => {
    const stroke = [{ x: 0, y: 0, t: 0 }, { x: 60, y: 0, t: 80 }, { x: 120, y: 0, t: 150 }];
    expect(isDodgeSwipe(stroke, false)).toBe(true);
    expect(isDodgeSwipe(stroke, true)).toBe(false);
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
    expect(spokenMatches('いいえ、大丈夫です', ['いいえだいじょうぶです'])).toBe(true);
    expect(spokenMatches('ラーメンを一つください', ['らーめんをひとつください'])).toBe(true);
    expect(normJa('カタカナ')).toBe('かたかな');
  });
});

import { kanaRound, kanaLabels } from '../src/combat/defense';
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

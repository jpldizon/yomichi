import { describe, it, expect } from 'vitest';
import { Selection } from '../src/combat/selection';
import { segmentHitsCircle } from '../src/input/geometry';
import { FlickDetector, isDodgeSwipe } from '../src/input/dodge';
import { Director } from '../src/combat/director';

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

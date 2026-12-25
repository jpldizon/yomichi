import { describe, expect, it } from 'vitest';
import { CALL_AT, heldNow, studyDay, townState, type TownItem } from '../src/learn/town';
const item = (i: number, o: Partial<TownItem> = {}): TownItem => ({ key: `vocab|v:${i}`, set: true, held: true, fading: false, strong: false, ...o });
const many = (n: number, o: (i: number) => Partial<TownItem> = () => ({})) => Array.from({ length: n }, (_, i) => item(i, o(i)));
const DAY = 86400_000, noon = new Date(2026, 11, 25, 12).getTime();
describe('a town', () => {
  it('goes learning → boss → cleared', () => {
    expect(townState(many(10, i => ({ held: i < 9 })), false).phase).toBe('learning');
    expect(townState(many(10), false).phase).toBe('boss'); expect(townState(many(10), true).phase).toBe('cleared');
  });
  it('opens the next town before everything here is done', () => {
    expect(townState(many(10, i => ({ held: i < 6 })), false).nextOpen).toBe(false);
    const s = townState(many(10, i => ({ held: i < 7 })), false); expect(s.nextOpen).toBe(true); expect(s.phase).toBe('learning');
  });
  it('gold tarnishes as words fade, calls you back, and shines again', () => {
    const f = (n: number) => townState(many(10, i => ({ strong: true, fading: i < n })), true);
    expect(f(0)).toMatchObject({ perfect: true, calling: false, ring: 1 }); expect(f(1).perfect).toBe(false); expect(f(1).calling).toBe(false);
    expect(f(CALL_AT)).toMatchObject({ calling: true, phase: 'cleared' }); expect(f(5).ring).toBe(0.5);
  });
  it('counts only right answers, unaided, on a later day (days end at 4 am)', () => {
    const m = [{ key: 'vocab|v:店', at: noon }], ev = (t: number, o = {}) => [{ t, key: 'vocab|v:店|spoken', ok: true, ...o }];
    expect(heldNow(m, ev(noon + 3600_000))).toEqual([]); expect(heldNow(m, ev(new Date(2026, 11, 26, 2).getTime()))).toEqual([]);
    expect(heldNow(m, ev(noon + DAY))).toEqual(['vocab|v:店']); expect(heldNow(m, ev(noon + DAY, { ok: false }))).toEqual([]); expect(heldNow(m, ev(noon + DAY, { kind: 'assisted' }))).toEqual([]);
    expect(heldNow(m, [{ t: noon + DAY, key: 'vocab|v:店員', ok: true }])).toEqual([]); expect(studyDay(noon)).toBeLessThan(studyDay(noon + DAY));
  });
});

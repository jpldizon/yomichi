import { describe, expect, it } from 'vitest';
import { roomLight } from '../src/learn/room';

describe('Soul Script room light', () => {
  it('is plain day at noon, sunset in the evening and night after dark', () => {
    expect(roomLight(12)).toEqual({ sunset: 0, night: 0 });
    expect(roomLight(17.7)).toEqual({ sunset: 1, night: 0 });
    expect(roomLight(22).night).toBe(1);
    expect(roomLight(2).night).toBe(1);
  });
  it('fades without jumps, all the way round the clock', () => {
    for (let h = 0; h < 24; h += 0.05) {
      const a = roomLight(h), b = roomLight((h + 0.05) % 24);
      expect(Math.abs(a.night - b.night)).toBeLessThan(0.06);
      if (a.night < 1 && b.night < 1) expect(Math.abs(a.sunset - b.sunset)).toBeLessThan(0.06);
    }
  });
});

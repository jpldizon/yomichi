import { beforeEach, describe, expect, it, vi } from 'vitest';
describe('sound comes back to full after speaking', () => {
  const log: string[] = [];
  beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); log.length = 0; vi.stubGlobal('window', globalThis); vi.stubGlobal('navigator', { audioSession: { set type(t: string) { log.push(t); } } }); });
  it('records, then plays at full volume, then respects the silent switch', async () => {
    const r = await import('../src/speech/route'); let woke = 0; r.onRouteBack(() => { woke++; });
    r.micOpening(); r.micClosed(); vi.advanceTimersByTime(1000); expect(log).toEqual(['play-and-record', 'playback', 'ambient']); expect(woke).toBe(2);
  });
  it('speaking again straight away is not cut off by the switch back', async () => {
    const r = await import('../src/speech/route'); r.micOpening(); r.micClosed(); r.micOpening(); vi.advanceTimersByTime(1000); expect(log.at(-1)).toBe('play-and-record');
  });
});

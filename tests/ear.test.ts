import { describe, expect, it } from 'vitest';
import { Ear, tidySpeech } from '../src/speech/endpoint';
/** 2 s of room, then talking (syllables with gaps), then room again; loudness every 50 ms. */
const run = (room: number, voice: number) => { const e = new Ear(); let ended = 0; for (let i = 0; i < 240; i++) { const t = i * 50, talk = i >= 40 && i < 90, v = room * (0.9 + 0.2 * ((i * 7) % 5) / 5) + (talk && i % 6 < 4 ? voice : 0); e.push(v, t); if (e.started && !ended && t - e.lastVoice >= 1000) ended = t; } return { e, ended }; };
describe('hearing when someone talks', () => {
  it('hears loud, quiet and noisy-room voices, and notices when they stop', () => { for (const [room, voice] of [[0.002, 0.1], [0.0015, 0.008], [0.01, 0.03], [0.03, 0.06]]) { const r = run(room, voice); expect(r.e.started, `${room} ${voice}`).toBe(true); expect(r.ended).toBeGreaterThan(4400); expect(r.ended).toBeLessThan(6200); } });
  it('a steady room is not speech', () => { for (const room of [0.0005, 0.01, 0.05]) expect(run(room, 0).e.started).toBe(false); });
  it('knows when the meter gives nothing at all', () => { const e = new Ear(); for (let i = 0; i < 50; i++) e.push(0, i * 50); expect(e.alive).toBe(false); });
  it('trims the wait around the words, lifts a quiet voice, and leaves plain silence alone', () => {
    const x = new Float32Array(16000 * 10).map((_, i) => (Math.sin(i * 12.9) * 0.0008) + (i > 64000 && i < 96000 ? Math.sin(i * 0.08) * 0.03 : 0)), y = tidySpeech(x);
    expect(y.length / 16000).toBeGreaterThan(2.4); expect(y.length / 16000).toBeLessThan(3.2); expect(Math.max(...y)).toBeGreaterThan(0.5); expect(tidySpeech(new Float32Array(16000)).length).toBe(16000);
  });
});

import { describe, expect, it } from 'vitest';
// @ts-expect-error node types aren't part of the game's build
import { existsSync, statSync } from 'node:fs';
import FILES from '../src/speech/reazonFiles.json';
import { fbank, parseTokens } from '../src/speech/reazon';
import { gradeSpeech } from '../src/speech/grade';
import { toKanaReading } from '../src/speech/reading';

describe('Japanese speech engine', () => {
  it('ships every part of the model at the size the loader expects', () => {
    for (const f of Object.values(FILES)) for (const [part, size] of f.parts as [string, number][]) { expect(existsSync(`public/speech/${part}`)).toBe(true); expect(statSync(`public/speech/${part}`).size).toBe(size); }
  });
  it('turns sound into one row of 80 features per 10 ms, with a tone in the right place', () => {
    const { data, frames } = fbank(Float32Array.from({ length: 16000 }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 1000 * i / 16000)));
    expect(frames).toBe(100);
    const row = [...data.slice(50 * 80, 51 * 80)], top = row.indexOf(Math.max(...row)); expect(top).toBeGreaterThan(24); expect(top).toBeLessThan(32);
  });
  it('reads the token list, spaces included', () => { expect(parseTokens('<blk>\t0\nあ\t1\n▁ 2\n')).toEqual(['<blk>', 'あ', '▁']); });
  it('accepts a right answer that was written down in kana', () => {
    const h = 'とおくにやまがみえます'; expect(gradeSpeech([h, toKanaReading(h)], ['遠{とお}くに山{やま}が見{み}えます']).ok).toBe(true);
  });
});

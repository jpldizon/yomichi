import { describe, it, expect } from 'vitest';
import { absorbs, faceAt, comboMult, physicalGrade, recovery, angDiff, type EclipseStats } from '../src/minigames/eclipseCore';
import { stripCloser, stripCloserReading } from '../src/speech/endpoint';

const S = (o: Partial<EclipseStats>): EclipseStats => ({ arrived: 0, absorbed: 0, wrong: 0, maxCombo: 0, gold: 0, purple: 0, score: 0, ...o });

describe('Spirit Eclipse shield', () => {
  it('the gold half faces phi; the purple half faces away', () => {
    expect(faceAt(0, 0)).toBe('gold'); expect(faceAt(Math.PI, 0)).toBe('purple');
    expect(faceAt(-Math.PI / 2 + 0.1, -Math.PI / 2)).toBe('gold');
    expect(absorbs('gold', 0.2, 0)).toBe(true); expect(absorbs('purple', 0.2, 0)).toBe(false);
    expect(absorbs('purple', Math.PI - 0.2, 0)).toBe(true);
  });
  it('the seam between halves is forgiving either way', () => {
    expect(absorbs('gold', Math.PI / 2 + 0.05, 0)).toBe(true);
    expect(absorbs('purple', Math.PI / 2 - 0.05, 0)).toBe(true);
  });
  it('angles wrap', () => { expect(Math.abs(angDiff(3.1, -3.1))).toBeLessThan(0.1); });
  it('combo multipliers', () => { expect([1, 5, 10, 20].map(comboMult)).toEqual([1, 1.5, 2, 3]); });
});

describe('Spirit Eclipse recovery', () => {
  it('wrong Japanese restores nothing, however good the play', () => {
    expect(recovery('wrong', S({ arrived: 10, absorbed: 10, maxCombo: 10, gold: 5, purple: 5 }), 100)).toEqual({ hp: 0, light: 0 });
  });
  it('correct Japanese with poor play still restores something; good play restores more; partial less', () => {
    const poor = recovery('correct', S({ arrived: 10, absorbed: 2, maxCombo: 1, gold: 1, purple: 1 }), 100).hp;
    const great = recovery('correct', S({ arrived: 10, absorbed: 10, maxCombo: 10, gold: 5, purple: 5 }), 100).hp;
    const part = recovery('partial', S({ arrived: 10, absorbed: 10, maxCombo: 10, gold: 5, purple: 5 }), 100).hp;
    expect(poor).toBeGreaterThan(0); expect(great).toBeGreaterThan(poor); expect(part).toBeLessThan(great); expect(great).toBeLessThanOrEqual(40);
  });
  it('talking longer does not raise recovery: it is normalised by opportunities', () => {
    const short = physicalGrade(S({ arrived: 4, absorbed: 4, maxCombo: 4 }));
    const long = physicalGrade(S({ arrived: 40, absorbed: 36, maxCombo: 4 }));
    expect(long).toBeLessThanOrEqual(short);
  });
  it('purple energy restores light', () => {
    expect(recovery('correct', S({ arrived: 6, absorbed: 6, purple: 6 }), 100).light).toBe(2);
    expect(recovery('correct', S({ arrived: 6, absorbed: 6, gold: 6 }), 100).light).toBe(0);
  });
});

describe('spoken closer', () => {
  it('strips a trailing 以上です but keeps 以上 inside the answer', () => {
    expect(stripCloser('お会計をお願いします。以上です。')).toBe('お会計をお願いします');
    expect(stripCloser('お会計お願いします 以上')).toBe('お会計お願いします');
    expect(stripCloser('二十歳以上の方はこちらです')).toBe('二十歳以上の方はこちらです');
    expect(stripCloserReading('おかいけいおねがいしますいじょうです')).toBe('おかいけいおねがいします');
  });
});

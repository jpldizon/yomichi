import { describe, it, expect } from 'vitest';
import { checkBuild, checkConj, gradeParticle } from '../src/minigames/forgeCheck';
import { cycleKana, flickDir } from '../src/ui/flickKeyboard';
import { CURRICULUM } from '../src/content/curriculum';
import { toWritten } from '../src/language/furigana';
import { Generator } from '../src/learning/generator';
import { Learner } from '../src/learning/learner';

describe('Grammar Forge grading', () => {
  it('build: the right pieces in any order are right; only the original order is natural', () => {
    expect(checkBuild([0, 1, 2], 3)).toEqual({ ok: true, natural: true });
    expect(checkBuild([1, 0, 2], 3)).toEqual({ ok: true, natural: false });
    expect(checkBuild([0, 3, 2], 3).ok).toBe(false);      // a decoy instead of a piece
    expect(checkBuild([0, 1], 3).ok).toBe(false);         // missing a piece
    expect(checkBuild([0, 1, 2, 3], 3).ok).toBe(false);   // an extra decoy
  });
  it('particles: exact, accepted alternatives, wrong', () => {
    expect(gradeParticle('を', 'を', false)).toBe('exact');
    expect(gradeParticle('に', 'へ', true)).toBe('ok');
    expect(gradeParticle('まで', 'に', true)).toBe('ok');
    expect(gradeParticle('に', 'へ', false)).toBe('wrong');   // not a destination of motion
    expect(gradeParticle('は', 'が', false)).toBe('ok');
    expect(gradeParticle('を', 'が', false)).toBe('wrong');
    expect(gradeParticle('で', 'に', false)).toBe('wrong');
  });
  it('conjugation: kana answer, katakana typed, wrong form detected', () => {
    expect(checkConj('かいました', 'かいました', '買いました').ok).toBe(true);
    expect(checkConj('カイマシタ', 'かいました', '買いました').ok).toBe(true);
    const w = checkConj('かいます', 'かいました', '買いました');
    expect(w.ok).toBe(false); expect(w.stemOk).toBe(true);
    expect(checkConj('かえりました', 'かいました', '買いました').ok).toBe(false);
  });
});

describe('flick keyboard', () => {
  it('cycles dakuten, handakuten and small kana', () => {
    expect(cycleKana('は')).toBe('ば'); expect(cycleKana('ば')).toBe('ぱ'); expect(cycleKana('ぱ')).toBe('は');
    expect(cycleKana('つ')).toBe('っ'); expect(cycleKana('っ')).toBe('づ');
    expect(cycleKana('や')).toBe('ゃ'); expect(cycleKana('か')).toBe('が'); expect(cycleKana('ん')).toBe('ん');
  });
  it('reads flick directions', () => {
    expect(flickDir(3, 4)).toBe(0); expect(flickDir(-30, 2)).toBe(1); expect(flickDir(2, -30)).toBe(2);
    expect(flickDir(30, 5)).toBe(3); expect(flickDir(0, 30)).toBe(4);
  });
});

describe('forge sentences', () => {
  const F = CURRICULUM.forge;
  it('there is material at every level', () => {
    for (const lv of [5, 4, 3, 2]) expect(F.filter(f => f.lv === lv).length).toBeGreaterThan(5);
  });
  it('every sentence is well formed and reassembles to its source sentence', () => {
    const src = new Map(CURRICULUM.sentences.map(s => [s.id, toWritten(s.ja).replace(/[、。]/g, '')]));
    for (const f of F) {
      expect(f.pieces.length).toBeGreaterThanOrEqual(2);
      expect(f.pieces.some(p => p.p)).toBe(true);
      expect(/^[\u3041-\u309f\u30fc]+$/.test(f.pred.conjR), f.id + ' ' + f.pred.conjR).toBe(true);
      const whole = f.pieces.map(p => toWritten(p.w) + p.p).join('') + f.pred.conj;
      expect(whole, f.id).toBe(src.get(f.id.slice(2)));
    }
  });
  it('the generator builds a forge with decoys and a tray holding every needed particle', () => {
    const g = new Generator(new Learner());
    for (let i = 0; i < 30; i++) {
      const c = g.forForge();
      const need = c.s.pieces.map(p => p.p).filter(Boolean);
      for (const p of need) expect(c.particles).toContain(p);
      expect(c.decoys.length).toBeGreaterThan(0);
      for (const d of c.decoys) expect(c.s.pieces.map(p => toWritten(p.w))).not.toContain(toWritten(d));
    }
  });
});

import { makeLayout } from '../src/minigames/ricochetPhysics';
describe('Echo Ricochet layout', () => {
  it('answer seals are spread apart on phone-sized fields and all walls are closed', () => {
    for (const [W, H] of [[360, 420], [520, 260], [390, 500], [800, 300]]) for (let k = 0; k < 15; k++) {
      const L = makeLayout(W, H, 2, 1);
      expect(L.open).toBe('none');
      const R = L.seals[0].r;
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(L.seals[i].x - L.seals[j].x, L.seals[i].y - L.seals[j].y)).toBeGreaterThan(R * 3.3);
    }
  });
});

describe('Kotodama Gaeshi rows', () => {
  it('six spirits, 2–4 matches, and no innocent also fits the prompt', () => {
    const g = new Generator(new Learner());
    for (let n = 0; n < 60; n++) {
      const kind = (['meaning', 'reading', 'kanji'] as const)[n % 3];
      const r = g.forGaeshi(kind, n % 7 === 0);
      const m = r.spirits.filter(s => s.match);
      expect(r.spirits.length).toBe(6);
      expect(m.length).toBeGreaterThanOrEqual(2); expect(m.length).toBeLessThanOrEqual(4);
      expect(new Set(r.spirits.map(s => s.w)).size).toBe(6);
      const inn = r.spirits.filter(s => !s.match);
      if (r.kind === 'kanji') { const k = r.prompt.match(/>(.)</)![1]; for (const s of inn) expect(s.w).not.toContain(k); for (const s of m) expect(s.w).toContain(k); }
      if (r.kind === 'reading') { const reads = new Set(m.map(s => s.r)); for (const s of inn) expect(reads.has(s.r)).toBe(false); }
      if (r.kind === 'meaning') { const gl = m.map(s => s.m.toLowerCase()); for (const s of inn) expect(gl).not.toContain(s.m.toLowerCase()); }
    }
  });
});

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

import { gradeStroke, resample, type Pt } from '../src/learn/strokes';
describe('brush stroke grading', () => {
  const line = (x0: number, y0: number, x1: number, y1: number, n = 24): Pt[] => Array.from({ length: n }, (_, i) => ({ x: x0 + (x1 - x0) * i / (n - 1), y: y0 + (y1 - y0) * i / (n - 1) }));
  const model = line(20, 50, 90, 50);
  it('an accurate stroke is perfect, a sloppy one good or ok', () => {
    expect(gradeStroke(line(21, 51, 89, 49, 40), model).grade).toBe('perfect');
    expect(['good', 'ok']).toContain(gradeStroke(line(24, 58, 86, 57, 40), model).grade);
  });
  it('the wrong direction is caught, and a stroke in the wrong place fails', () => {
    expect(gradeStroke(line(90, 50, 20, 50, 40), model).grade).toBe('reversed');
    expect(gradeStroke(line(20, 90, 90, 90, 40), model).grade).toBe('off');
    expect(gradeStroke(line(50, 50, 55, 50, 10), model).grade).toBe('off');   // a dab is not a stroke
  });
  it('resampling keeps the ends', () => {
    const r = resample(line(0, 0, 10, 0, 5), 11);
    expect(r.length).toBe(11); expect(r[0].x).toBe(0); expect(Math.round(r[10].x)).toBe(10);
  });
});

import { nextSession } from '../src/learn/ofuda';
describe('workshop curriculum', () => {
  it('Dōtonbori opens with the eating-and-drinking session and the ～たい scroll', () => {
    const s = nextSession('dotonbori');
    expect(s.flatMap(it => it.kind === 'word' ? [it.v.w] : [])).toEqual(['食べる', '飲む', '水', '肉', '店', 'お茶']);
    expect(s.flatMap(it => it.kind === 'scroll' ? [it.g.pat] : [])).toEqual(['～たい']);
  });
});

import { CURRICULUM as CUR } from '../src/content/curriculum';
describe('combat eligibility', () => {
  const words = ['駅', '電車', '行く', '次', '降りる', '切符', '買う', '水', '飲む', '食べる', '店', '肉'];
  const g = new Generator(new Learner());
  g.eligibleWords = () => words.map(w => `vocab|v:${w}`);
  const ready = new Set(words);
  it('vocabulary only comes from learned words', () => {
    for (let i = 0; i < 20; i++) { const r = g.forGaeshi('meaning'); for (const s of r.spirits.filter(x => x.match)) expect(ready.has(s.w)).toBe(true); }
  });
  it('every word you banish and spell is one you have learned, in the kanji round too', () => {
    const own = [...words, '食べ物', '飲み物', '電気', '店員'], h = new Generator(new Learner()), has = new Set(own); h.eligibleWords = () => own.map(w => `vocab|v:${w}`); let kanji = 0;
    for (let i = 0; i < 60; i++) { const r = h.forGaeshi('kanji', i % 3 === 0); if (r.kind === 'kanji') kanji++; for (const s of r.spirits.filter(x => x.match)) expect(has.has(s.w), s.w).toBe(true); expect(r.spirits.length).toBe(6); }
    expect(kanji).toBeGreaterThan(10);
    const fresh = new Generator(new Learner()); for (let i = 0; i < 10; i++) expect(fresh.forGaeshi('kanji').kind).not.toBe('kanji');   // nothing learned yet: ask by meaning
  });
  it('listening sentences only use learned kanji words', () => {
    const byId = new Map(CUR.sentences.map(s => [s.id, s]));
    for (let i = 0; i < 20; i++) {
      const c = g.forBranch('listening');
      const s = byId.get(c.key.split('|')[1])!;
      const plain = s.ja.replace(/\{[^}]*\}/g, '');
      for (const k of s.kw ?? []) expect(ready.has(k) || words.some(w => w.includes(k) && plain.includes(w)), `${plain} needs ${k}`).toBe(true);
    }
  });
});

import { addOfuda, resetOfuda } from '../src/learn/ofuda';
describe('workshop progression', () => {
  it('after every N5 word and pattern, sessions move on to N4', async () => {
    const n5w = CUR.vocab.filter(v => v.lv === 5 && v.m).map(v => ({ key: `vocab|${v.id}`, set: true }));
    const n5g = CUR.grammar.filter(g => Number(g.lv) === 5).map(g => ({ key: `grammar|${g.id}`, set: true }));
    addOfuda([...n5w, ...n5g], 'dotonbori');
    const s = nextSession('dotonbori');
    const byW = new Map(CUR.vocab.map(v => [v.id, v]));
    for (const it of s) {
      if (it.kind === 'word') expect(byW.get(it.v.id)!.lv).toBe(4);
      else expect(Number(it.g.lv)).toBe(4);
    }
    expect(s.length).toBeGreaterThanOrEqual(6);
    await resetOfuda().catch(() => undefined);
  });
});

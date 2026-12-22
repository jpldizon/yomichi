import { describe, it, expect } from 'vitest';
import { World } from '../src/dialogue/world';
import { matchResponse, type ResponseSet } from '../src/dialogue/responses';

const DAY = 86_400_000;
describe('NPC memory', () => {
  it('remembers meetings, the player name once told, relationship and things that happened', () => {
    let t = 0; const w = new World(undefined, () => t);
    w.setPlayerName('ジュリアン');
    expect(w.meet('chef')).toBe(true);
    expect(w.address('chef')).toBe('お客さん');
    w.learnName('chef');
    expect(w.address('chef')).toBe('ジュリアンさん');
    expect(w.address('clerk')).toBe('お客さん');          // other NPCs don't know it yet
    w.count('chef', 'ramen'); w.count('chef', 'ramen');
    expect(w.flag('chef', 'ramen')).toBe(2);
    expect(w.rel('chef', 150)).toBe(100);
    t += 3 * DAY;
    expect(w.meet('chef')).toBe(false);
    expect(Math.round(w.daysSince('chef'))).toBe(0);     // last updated by meet()
    w.topic('chef', 'weather'); w.topic('chef', 'menu'); w.topic('chef', 'weather');
    expect(w.npc('chef').topics).toEqual(['menu', 'weather']);
  });
});

const order: ResponseSet = { id: 'order', expects: 'polite', responses: [
  { id: 'takoyaki', wordings: [{ text: 'たこ焼{や}きをください', register: 'polite' }, { text: 'たこ焼{や}きをお願{ねが}いします', register: 'polite' }, { text: 'たこ焼{や}きちょうだい', register: 'plain' }] },
  { id: 'ramen', wordings: [{ text: 'ラーメンをください', register: 'polite' }] },
] };

describe('response sets', () => {
  it('accepts any wording, typed in kana or kanji', () => {
    expect(matchResponse('たこやきをおねがいします', order, 'typed').response?.id).toBe('takoyaki');
    expect(matchResponse('たこ焼きをください', order, 'typed').ok).toBe(true);
  });
  it('flags right meaning with the wrong politeness as partial', () => {
    const m = matchResponse('たこやきちょうだい', order, 'typed');
    expect(m.ok).toBe(true); expect(m.registerMismatch).toBe(true); expect(m.score).toBe(0.5);
  });
  it('spoken: near-miss transcript still picks the right response; noise is uncertain', () => {
    expect(matchResponse(['タッフ焼きをください', 'たっふやきをください'], order, 'spoken').response?.id).toBe('takoyaki');
    expect(matchResponse(['ご視聴ありがとうございました'], order, 'spoken').uncertain).toBe(true);
  });
  it('something unrelated typed is not a response', () => {
    expect(matchResponse('すみません', order, 'typed').ok).toBe(false);
  });
});

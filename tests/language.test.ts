import { describe, it, expect } from 'vitest';
import { toHira, normJa } from '../src/language/kana';
import { parseFurigana, toWritten, toReading, furiganaHtml } from '../src/language/furigana';
import { conjugateVerb as v, conjugateAdj as a } from '../src/language/conjugate';
import { matchAnswer } from '../src/language/match';

describe('kana', () => {
  it('converts and normalises', () => {
    expect(toHira('コーヒー')).toBe('こーひー');
    expect(normJa('ｶﾀｶﾅ、です。')).toBe('かたかなです');
  });
});

describe('furigana', () => {
  const m = '駅{えき}に着{つ}いたら、電話{でんわ}してください。';
  it('parses markup', () => {
    expect(parseFurigana('着{つ}いた')).toEqual([{ text: '着', ruby: 'つ' }, { text: 'いた' }]);
    expect(toWritten(m)).toBe('駅に着いたら、電話してください。');
    expect(toReading(m)).toBe('えきについたら、でんわしてください。');
  });
  it('hides readings over known words', () => {
    expect(furiganaHtml('駅{えき}', () => true)).toBe('駅');
    expect(furiganaHtml('駅{えき}')).toBe('<ruby>駅<rt>えき</rt></ruby>');
  });
  it('keeps kana before a kanji run outside the ruby', () => {
    expect(parseFurigana('お茶{ちゃ}')).toEqual([{ text: 'お' }, { text: '茶', ruby: 'ちゃ' }]);
  });
});

describe('conjugation', () => {
  it('godan', () => {
    expect(v('書く', 'godan', 'te')).toBe('書いて');
    expect(v('泳ぐ', 'godan', 'ta')).toBe('泳いだ');
    expect(v('話す', 'godan', 'masu')).toBe('話します');
    expect(v('待つ', 'godan', 'nai')).toBe('待たない');
    expect(v('死ぬ', 'godan', 'te')).toBe('死んで');
    expect(v('遊ぶ', 'godan', 'ta')).toBe('遊んだ');
    expect(v('読む', 'godan', 'potential')).toBe('読める');
    expect(v('帰る', 'godan', 'volitional')).toBe('帰ろう');
    expect(v('買う', 'godan', 'nai')).toBe('買わない');
    expect(v('買う', 'godan', 'passive')).toBe('買われる');
    expect(v('ある', 'godan', 'nai')).toBe('ない');
  });
  it('行く is special in te/ta only', () => {
    expect(v('行く', 'godan', 'te')).toBe('行って');
    expect(v('行く', 'godan', 'nai')).toBe('行かない');
    expect(v('持って行く', 'godan', 'ta')).toBe('持って行った');
  });
  it('ichidan and irregular', () => {
    expect(v('食べる', 'ichidan', 'te')).toBe('食べて');
    expect(v('食べる', 'ichidan', 'causative')).toBe('食べさせる');
    expect(v('勉強する', 'suru', 'potential')).toBe('勉強できる');
    expect(v('する', 'suru', 'ba')).toBe('すれば');
    expect(v('来る', 'kuru', 'nai')).toBe('来ない');
    expect(v('くる', 'kuru', 'nai')).toBe('こない');
    expect(v('持って来る', 'kuru', 'te')).toBe('持って来て');
  });
  it('adjectives', () => {
    expect(a('高い', 'i-adj', 'past')).toBe('高かった');
    expect(a('いい', 'i-adj', 'negative')).toBe('よくない');
    expect(a('静か', 'na-adj', 'past-negative')).toBe('静かじゃなかった');
  });
});

describe('answer matching', () => {
  it('accepts kanji or kana, ignores punctuation', () => {
    expect(matchAnswer('駅', ['駅{えき}']).ok).toBe(true);
    expect(matchAnswer('えき。', ['駅{えき}']).ok).toBe(true);
    expect(matchAnswer('エキ', ['駅{えき}']).ok).toBe(true);
    expect(matchAnswer('えさ', ['駅{えき}']).ok).toBe(false);
  });
  it('flags a near miss and accepts transcripts that contain the answer', () => {
    expect(matchAnswer('たべまし', ['食{た}べました']).close).toBe(true);
    expect(matchAnswer('ええと大丈夫です', ['大丈夫{だいじょうぶ}です'], { contains: true }).ok).toBe(true);
  });
});

import { toHira as toHira2 } from '../src/language/kana';
import { matchAnswer as matchAnswer2 } from '../src/language/match';
describe('small ヶ in place names', () => {
  it('reads as が and matches typed kana', () => {
    expect(toHira2('ヶ')).toBe('が');
    expect(matchAnswer2('じょうどがはま', ['浄土{じょうど}ヶ浜{はま}']).ok).toBe(true);
  });
});

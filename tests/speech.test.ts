import { describe, it, expect } from 'vitest';
import { gradeSpeech } from '../src/speech/grade';
import { toKanaReading } from '../src/speech/reading';

// transcripts from JP's offline Whisper base test on his iPhone (22 Dec 2026)
const heard = (t: string) => [t, toKanaReading(t)];

describe('spoken answers: right answers pass despite recognizer slips', () => {
  it('passes the near-misses the phone produced', () => {
    expect(gradeSpeech(heard('ふくろうは、いりません。'), ['袋{ふくろ}はいりません']).ok).toBe(true);
    expect(gradeSpeech(heard('タッフ焼きをひとつください'), ['たこ焼{や}きを一{ひと}つください']).ok).toBe(true);
    expect(gradeSpeech(heard('これはいくらですか?'), ['これはいくらですか']).ok).toBe(true);
  });
  it('homophones pass when the reading is known, and are never marked wrong when it isn\'t', () => {
    expect(gradeSpeech(['次の液でおります', 'つぎのえきでおります'], ['次{つぎ}の駅{えき}で降{お}ります']).ok).toBe(true);
    const g = gradeSpeech(heard('次の液でおります'), ['次{つぎ}の駅{えき}で降{お}ります']);
    expect(g.ok || g.uncertain).toBe(true);
  });
  it('accepts any of several valid answers', () => {
    expect(gradeSpeech(heard('結構です'), ['大丈夫{だいじょうぶ}です', '結構{けっこう}です']).ok).toBe(true);
  });
});

describe('spoken answers: plausible wrong answers are rejected', () => {
  const wrong: [string, string, string][] = [
    ['日本語{にほんご}が分{わ}かりません', '日本語が分かります', 'negation'],
    ['静{しず}かにしてください', '静かにしないでください', 'negation'],
    ['この店{みせ}は高{たか}くない', 'この店は高い', 'negation'],
    ['窓{まど}を開{あ}けてもいいですか', '窓を開けてはいけないですか', 'negation'],
    ['昨日{きのう}は雨{あめ}が降{ふ}りました', '昨日は雨が降ります', 'tense'],
    ['昨日{きのう}は雨{あめ}が降{ふ}りました', '昨日は雨が降りませんでした', 'negation'],
    ['駅{えき}まで歩{ある}いて行{い}きました', '駅まで歩いて行きたいです', ''],
    ['切符{きっぷ}を買{か}いました', '切手を買いました', 'word'],
  ];
  for (const [answer, said, issue] of wrong) it(`${said} ≠ ${answer.replace(/\{.*?\}/g, '')}`, () => {
    const g = gradeSpeech(heard(said), [answer]);
    expect(g.ok).toBe(false);
    expect(g.uncertain).toBe(false);          // genuinely incorrect Japanese, not "unclear"
    if (issue) expect(g.issue).toBe(issue);
  });
  it('a word swapped for an unknown word is never counted as correct', () => {
    const g = gradeSpeech(heard('美容院はどこですか'), ['病院{びょういん}はどこですか']);
    expect(g.ok).toBe(false);
  });
  it('does not accept something closer to a wrong option', () => {
    const g = gradeSpeech(heard('ラーメンをください'), ['餃子{ぎょうざ}をください'], ['ラーメンをください']);
    expect(g.ok).toBe(false); expect(g.uncertain).toBe(false);
  });
  it('calls unrelated noise uncertain, so the player retries instead of being marked wrong', () => {
    expect(gradeSpeech(heard('ご視聴ありがとうございました'), ['駅{えき}はどこですか']).uncertain).toBe(true);
    expect(gradeSpeech(heard(''), ['駅{えき}はどこですか']).uncertain).toBe(true);
  });
});

describe('vowel length and small kana', () => {
  it('びよういん is not accepted for 病院', () => {
    expect(gradeSpeech(heard('びよういんに行きます'), ['病院{びょういん}に行{い}きます']).ok).toBe(false);
  });
});

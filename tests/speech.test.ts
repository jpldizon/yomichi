import { describe, it, expect } from 'vitest';
import { gradeSpeech } from '../src/speech/grade';
import { toKanaReading } from '../src/speech/reading';

// transcripts from JP's offline Whisper base test on his iPhone (22 Dec 2026)
const heard = (t: string) => [t, toKanaReading(t)];

describe('spoken answer grading', () => {
  it('passes the near-misses the phone produced', () => {
    expect(gradeSpeech(heard('ふくろうは、いりません。'), ['袋{ふくろ}はいりません']).ok).toBe(true);
    expect(gradeSpeech(heard('タッフ焼きをひとつください'), ['たこ焼{や}きを一{ひと}つください']).ok).toBe(true);
    expect(gradeSpeech(heard('これはいくらですか?'), ['これはいくらですか']).ok).toBe(true);
  });
  it('treats homophones by sound once the reading is known', () => {
    // 液 isn't in the curriculum, so the node test reads it via a reading the dictionary would give
    expect(gradeSpeech(['次の液でおります', 'つぎのえきでおります'], ['次{つぎ}の駅{えき}で降{お}ります']).ok).toBe(true);
  });
  it('accepts any of several valid answers', () => {
    expect(gradeSpeech(heard('結構です'), ['大丈夫{だいじょうぶ}です', '結構{けっこう}です']).ok).toBe(true);
  });
  it('fails a clear wrong answer, and does not accept something closer to a wrong option', () => {
    const g = gradeSpeech(heard('ラーメンをください'), ['餃子{ぎょうざ}をください'], ['ラーメンをください']);
    expect(g.ok).toBe(false); expect(g.uncertain).toBe(false);
  });
  it('calls unrelated noise uncertain, so the player retries instead of being marked wrong', () => {
    expect(gradeSpeech(heard('ご視聴ありがとうございました'), ['駅{えき}はどこですか']).uncertain).toBe(true);
    expect(gradeSpeech(heard(''), ['駅{えき}はどこですか']).uncertain).toBe(true);
  });
});

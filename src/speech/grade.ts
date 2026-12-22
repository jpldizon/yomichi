// Grading a spoken answer when the game knows what was expected. Exact transcripts are unreliable
// (Whisper base: homophones and one-sound slips), so overall closeness is lenient, compared in kana so
// 駅/液 agree. But closeness alone accepts real mistakes in long sentences (分かります for 分かりません,
// 切手 for 切符), so three checks sit on top:
//   1. negation must match        2. past/non-past must match
//   3. every content word must be heard. If another real word took its place, that's wrong Japanese;
//      if it's garble (タッフ for たこ), the audio was unclear: retry, record nothing.
// The match percentage is how close the transcript is, never a pronunciation score.

import { answerForms } from '../language/match';
import { normJa, toHira } from '../language/kana';
import { parseFurigana, toReading, toWritten } from '../language/furigana';
import { CURRICULUM } from '../content/curriculum';

export type SpeechIssue = 'negation' | 'tense' | 'word' | 'different';
export interface SpeechGrade { ok: boolean; uncertain: boolean; similarity: number; nearestWrong: number; matched?: string; issue?: SpeechIssue; missing?: string }

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const sim = (a: string, b: string) => !a || !b ? 0 : Math.max(0, 1 - lev(a, b) / Math.max(a.length, b.length));

function windowSim(h: string, f: string): number {
  if (h.length <= f.length + 2) return 0;
  let top = 0;
  for (let i = 0; i + f.length <= h.length; i++) top = Math.max(top, sim(h.slice(i, i + f.length), f));
  return top * 0.95; // small discount for needing to skip words
}
/** Best similarity of a transcript (as written and as read) to any form of the given answers. */
function best(heard: string[], answers: string[]): [number, string | undefined] {
  let top = 0, which: string | undefined;
  for (const a of answers) for (const f of answerForms(a)) for (const h of heard) {
    const s = Math.max(sim(h, f), windowSim(h, f));
    if (s > top) { top = s; which = a; }
  }
  return [top, which];
}

// ---- structural checks (on kana) ----
const NEG = /ない|なかっ|ません|なくて|ないで|ずに|へん|ひん|じゃな|ではな/g;
const negCount = (k: string) => (k.match(NEG) ?? []).length;
function pastCount(k: string): number {
  const core = k.replace(/[かよねなのわぞさ]+$/, '');
  let n = (k.match(/ました|でした|かった|だった/g) ?? []).length;
  if (!/(ました|でした|かった|だった)$/.test(core) && /(った|いた|した|んだ|いだ|えた|きた|てた)$/.test(core)) n++;
  return n;
}
// content words of the expected answer: kanji runs with readings of 2+ kana, and katakana words
function contentUnits(markup: string): { written: string; reading: string }[] {
  const units: { written: string; reading: string }[] = [];
  for (const s of parseFurigana(markup)) {
    if (s.ruby && s.ruby.length >= 2) units.push({ written: s.text, reading: toHira(s.ruby) });
    else if (!s.ruby) for (const m of s.text.matchAll(/[ァ-ヺー]{2,}/g)) units.push({ written: m[0], reading: toHira(m[0]) });
  }
  return units;
}
// differences only in vowel length or small kana change the word (びょういん/びよういん, おばさん/おばあさん):
// never forgiven as a recognizer slip
const BIG: Record<string, string> = { ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お', ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', っ: 'つ' };
const skeleton = (s: string) => [...s].map(c => BIG[c] ?? c).join('').replace(/[ーあいうえおやゆよつ]/g, '');
function heardUnit(u: { written: string; reading: string }, written: string, kana: string): boolean {
  if (written.includes(u.written) || kana.includes(u.reading)) return true;
  if (u.reading.length < 4) return false;          // short words must be heard as they are
  for (let i = 0; i + u.reading.length - 1 <= kana.length; i++)
    for (const len of [u.reading.length - 1, u.reading.length, u.reading.length + 1]) {
      const seg = kana.slice(i, i + len);
      if (lev(seg, u.reading) <= 1 && skeleton(seg) !== skeleton(u.reading)) return true;
    }
  return false;
}
// A known word (from the curriculum) in the transcript that isn't in the answer means a different word was
// said (切手 for 切符). Unknown kanji stay "unclear": they may be a homophone of the right word (液 for 駅).
const KANJI_WORDS = new Set(CURRICULUM.vocab.filter(v => /[\u4e00-\u9fff]/.test(v.w)).map(v => v.w.replace(/[\u3040-\u309f]+$/, '')));
function otherRealWord(written: string, answerWritten: string): boolean {
  return (written.match(/[\u4e00-\u9fff々]+/g) ?? []).some(run => !answerWritten.includes(run) && KANJI_WORDS.has(run));
}

export const THRESHOLD = { pass: 0.75, heardSomething: 0.45, margin: 0.05 };

/**
 * `heard` = [transcript as written, its kana reading]. Correct: close to an accepted answer, closer to it
 * than to any wrong option, and passing the checks. Uncertain: nothing like any option, or a content word
 * lost to garble; retry, don't grade.
 */
export function gradeSpeech(heard: string[], accepted: string[], wrong: string[] = []): SpeechGrade {
  const forms = heard.map(normJa).filter(Boolean);
  if (!forms.length) return { ok: false, uncertain: true, similarity: 0, nearestWrong: 0 };
  const [s, matched] = best(forms, accepted);
  const [w] = wrong.length ? best(forms, wrong) : [0];
  const base = { similarity: s, nearestWrong: w, matched };
  if (s < THRESHOLD.heardSomething && w < THRESHOLD.heardSomething) return { ok: false, uncertain: true, ...base };
  if (s < THRESHOLD.pass || s < w + THRESHOLD.margin) return { ok: false, uncertain: false, issue: 'different', ...base };

  const ans = matched!, ansKana = normJa(toReading(ans)), ansWritten = normJa(toWritten(ans));
  const hWritten = forms[0], hKana = normJa(forms[forms.length - 1]);
  if (negCount(hKana) !== negCount(ansKana)) return { ok: false, uncertain: false, issue: 'negation', ...base };
  if (pastCount(hKana) !== pastCount(ansKana)) return { ok: false, uncertain: false, issue: 'tense', ...base };
  for (const u of contentUnits(ans)) {
    if (heardUnit(u, hWritten, hKana)) continue;
    const wrongWord = otherRealWord(hWritten, ansWritten);
    return { ok: false, uncertain: !wrongWord, issue: 'word', missing: u.written, ...base };
  }
  return { ok: true, uncertain: false, ...base };
}

/** Short feedback for a failed spoken answer (shown under the transcript). */
export const ISSUE_TEXT: Record<SpeechIssue, string> = {
  negation: 'Check positive vs negative', tense: 'Check the tense (past / non-past)',
  word: 'A word didn’t match', different: 'That’s a different sentence',
};

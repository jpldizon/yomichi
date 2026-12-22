// Furigana markup used by all content: every kanji run is followed by its reading in braces,
// e.g. 駅{えき}に着{つ}いた. Okurigana stays outside the braces.

import { hasKanji } from './kana';

export interface Segment { text: string; ruby?: string }

const SEG_RE = /([^{}]+?)\{([^{}]+)\}|([^{}]+)/g;

/** Split markup into segments; a segment with ruby is a kanji run and its reading. */
export function parseFurigana(markup: string): Segment[] {
  const out: Segment[] = [];
  for (const m of markup.matchAll(SEG_RE)) {
    if (m[1] !== undefined) {
      // the braces belong to the trailing kanji run only; anything before it is plain text
      const run = m[1].match(/([\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]+)$/);
      if (run && run.index! > 0) out.push({ text: m[1].slice(0, run.index) });
      out.push({ text: run ? run[1] : m[1], ruby: m[2] });
    } else if (m[3]) out.push({ text: m[3] });
  }
  return out;
}

/** The sentence as written (kanji and kana). */
export const toWritten = (markup: string) => parseFurigana(markup).map(s => s.text).join('');

/** The sentence read aloud, all kana. */
export const toReading = (markup: string) => parseFurigana(markup).map(s => s.ruby ?? s.text).join('');

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/**
 * HTML with <ruby> over kanji runs. `known(text, reading)` hides the reading over words the learner
 * already knows, so furigana fades as proficiency grows (the spec's adaptive furigana).
 */
export function furiganaHtml(markup: string, known: (text: string, reading: string) => boolean = () => false): string {
  return parseFurigana(markup).map(s =>
    s.ruby && hasKanji(s.text) && !known(s.text, s.ruby)
      ? `<ruby>${esc(s.text)}<rt>${esc(s.ruby)}</rt></ruby>`
      : esc(s.text)).join('');
}

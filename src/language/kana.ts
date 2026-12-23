// Kana utilities shared by the matcher, furigana and the challenge generator.

const KATA_START = 0x30a1, KATA_END = 0x30f6, SHIFT = 0x60;

/** Katakana → hiragana (ー and other marks are kept). */
export function toHira(s: string): string {
  // small ヶ/ヵ in place names (霞ヶ関, 鶴ヶ城) are read が/か; they have no hiragana form of their own
  s = s.replace(/ヶ/g, 'が').replace(/ヵ/g, 'か');
  let out = '';
  for (const c of s) { const n = c.charCodeAt(0); out += n >= KATA_START && n <= KATA_END ? String.fromCharCode(n - SHIFT) : c; }
  return out;
}

/** Hiragana → katakana. */
export function toKata(s: string): string {
  let out = '';
  for (const c of s) { const n = c.charCodeAt(0); out += n >= KATA_START - SHIFT && n <= KATA_END - SHIFT ? String.fromCharCode(n + SHIFT) : c; }
  return out;
}

export const KANJI_RE = /[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]/;
export const hasKanji = (s: string) => KANJI_RE.test(s);
export const isKana = (s: string) => /^[\u3040-\u30ffー]+$/.test(s);

/**
 * Normalise Japanese for comparison: full-width/half-width unified (NFKC), katakana → hiragana,
 * punctuation, brackets and spaces removed. Long-vowel marks stay (コーヒー ≠ コヒ).
 */
export function normJa(s: string): string {
  return toHira(s.normalize('NFKC'))
    .replace(/[\s、。，．,.!?！？「」『』（）()【】・…~〜]/g, '')
    .toLowerCase();
}

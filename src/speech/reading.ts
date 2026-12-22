// Fallback kana reading for a transcript when the worker's dictionary isn't loaded yet:
// words from the curriculum are replaced by their readings (longest first).

import { CURRICULUM } from '../content/curriculum';
import { toHira, hasKanji } from '../language/kana';

const WORDS = CURRICULUM.vocab.filter(v => hasKanji(v.w)).map(v => [v.w, v.r] as const).sort((a, b) => b[0].length - a[0].length);

export function toKanaReading(text: string): string {
  let out = text;
  for (const [w, r] of WORDS) if (out.includes(w)) out = out.split(w).join(r);
  return toHira(out);
}

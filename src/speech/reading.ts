// Kana reading of a transcript, so spoken answers can be compared by sound. Uses the kuromoji
// morphological analyzer (dictionary fetched once from the CDN and kept for offline use by the service
// worker); until it is available, words from the curriculum are substituted by their readings.

import { CURRICULUM } from '../content/curriculum';
import { toHira, hasKanji } from '../language/kana';

const KUROMOJI = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/build/kuromoji.js';
const DICT = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/';

interface Token { surface_form: string; reading?: string }
interface Tokenizer { tokenize(s: string): Token[] }
let tokenizer: Tokenizer | null = null, loading: Promise<void> | null = null;

/** Load the analyzer (needs the network the first time only). */
export function loadReadingDictionary(): Promise<void> {
  if (tokenizer) return Promise.resolve();
  return loading ??= new Promise<void>((resolve, reject) => {
    const w = window as unknown as { kuromoji?: { builder(o: { dicPath: string }): { build(cb: (e: unknown, t: Tokenizer) => void): void } } };
    const build = () => w.kuromoji!.builder({ dicPath: DICT }).build((e, t) => { if (e) { loading = null; reject(e); } else { tokenizer = t; resolve(); } });
    if (w.kuromoji) return build();
    const s = document.createElement('script'); s.src = KUROMOJI; s.onload = build; s.onerror = () => { loading = null; reject(new Error('reading dictionary unavailable')); };
    document.head.appendChild(s);
  });
}
export const readingDictionaryReady = () => !!tokenizer;

// fallback: longest-first substitution of curriculum words by their readings
const WORDS = CURRICULUM.vocab.filter(v => hasKanji(v.w)).map(v => [v.w, v.r] as const).sort((a, b) => b[0].length - a[0].length);

export function toKanaReading(text: string): string {
  if (tokenizer) return toHira(tokenizer.tokenize(text).map(t => t.reading && t.reading !== '*' ? t.reading : t.surface_form).join(''));
  let out = text;
  for (const [w, r] of WORDS) if (out.includes(w)) out = out.split(w).join(r);
  return toHira(out);
}

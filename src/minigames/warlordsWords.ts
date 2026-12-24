// The questions in a warlords match. A word is asked as a ladder of steps that each need something the step before
// didn't give away: by ear (hear it → which kanji is it → use it in a sentence) or by eye (what does it mean → type its
// reading → use it in a sentence). The weaker of the two comes first. Everything is untimed.

import { CURRICULUM, type Vocab } from '../content/curriculum';
import { hasKanji, normJa, toHira } from '../language/kana';
import { toWritten } from '../language/furigana';

export type Step = 'hear' | 'write' | 'mean' | 'read' | 'recall' | 'use';
export const FACET: Record<Step, string> = { hear: '|listen', write: '|write', mean: '', read: '|kana', recall: '|recall', use: '|use' };
export const TYPED: Step[] = ['read', 'use'];
export const gloss = (v: Vocab) => v.m.split(/;/)[0].split(',').slice(0, 2).join(',').replace(/\s*\([^)]*\)/g, '').trim() || v.m;
export const keyOf = (v: Vocab, st: Step) => `vocab|${v.id}${FACET[st]}`;

export function ladder(v: Vocab, recall: (key: string) => number | null, rand: () => number = Math.random, prefer?: 'ear' | 'eye'): Step[] {
  const use: Step[] = v.bl ? ['use'] : [];
  if (!hasKanji(v.w)) return rand() < 0.5 ? ['hear', ...use] : ['recall', ...use];
  const ear = recall(keyOf(v, 'hear')), eye = recall(keyOf(v, 'mean'));
  const first = prefer ?? (ear === null && eye !== null ? 'ear' : eye === null && ear !== null ? 'eye' : ear !== null && eye !== null && Math.abs(ear - eye) > 0.05 ? (ear < eye ? 'ear' : 'eye') : rand() < 0.5 ? 'ear' : 'eye');
  // after typing the reading, a sentence that takes the very same kana would only repeat it
  return first === 'ear' ? ['hear', 'write', ...use] : ['mean', 'read', ...(v.bl && !same(v.bl.ans, v.r) ? use : [])];
}

const POOL = CURRICULUM.vocab.filter(v => v.m && v.pos !== 'other' && v.w.length <= 8);
function shuffle<T>(xs: T[], rand: () => number): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const senses = (v: Vocab) => new Set(v.m.toLowerCase().split(/[;,]/).map(x => x.replace(/\([^)]*\)/g, '').replace(/^to /, '').trim()).filter(Boolean));

/** Four choices (the word and three it could be mistaken for, never one that is also right). */
export function choices(v: Vocab, st: Step, rand: () => number = Math.random): Vocab[] {
  const mine = senses(v), clash = (x: Vocab) => x.id === v.id || x.w === v.w || x.r === v.r || [...senses(x)].some(g => [...mine].some(m => m === g || (m.length > 3 && g.includes(m)) || (g.length > 3 && m.includes(g))));
  const near = POOL.filter(x => Math.abs(x.lv - v.lv) <= 1 && !clash(x) && hasKanji(x.w) === hasKanji(v.w));
  const chars = [...v.w].filter(c => hasKanji(c));
  const score = (x: Vocab) => (x.pos === v.pos ? 2 : 0) + (st === 'write' ? (chars.some(c => x.w.includes(c)) ? 3 : 0) + (x.w.length === v.w.length ? 1 : 0) : 0) + (st === 'hear' && x.r[0] === v.r[0] ? 1 : 0) + rand() * 1.5;
  const out: Vocab[] = [];
  for (const [x] of near.map(x => [x, score(x)] as const).sort((a, b) => b[1] - a[1])) { if (!out.some(o => gloss(o) === gloss(x) || o.w === x.w || o.r === x.r)) out.push(x); if (out.length === 3) break; }
  return shuffle([v, ...out], rand);
}

const same = (a: string, b: string) => normJa(toHira(a)) === normJa(toHira(b));
export function typedOk(v: Vocab, st: Step, answer: string): boolean {
  if (st === 'read') return [v.r, ...(v.alt ?? [])].some(a => same(answer, a));
  const b = v.bl!; return [b.ans, ...(b.alts ?? [])].some(a => same(answer, a));
}
export const sentence = (v: Vocab) => v.bl ? toWritten(v.bl.pre) + toWritten(v.bl.surf) + toWritten(v.bl.post) : '';

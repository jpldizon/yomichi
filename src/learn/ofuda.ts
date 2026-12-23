// Ofuda: the words the player has made at a shrine. Combat may only use these (when Playtest mode is off).
// Saved in its own slot. In Playtest mode nothing is saved: ofuda made then last only until the app reloads.

import { loadSlot, saveSlot } from '../save/db';
import { settings } from '../core/settings';
import { CURRICULUM, type Vocab, type GrammarPoint } from '../content/curriculum';

export interface Ofuda { key: string; at: number; town: string; set: boolean }
interface OfudaState { v: 1; made: Record<string, Ofuda>; sessions: Record<string, number> }
const SLOT = 'ofuda';
let state: OfudaState = { v: 1, made: {}, sessions: {} };

export async function loadOfuda() {
  const s = await loadSlot<OfudaState>(SLOT);
  if (s && s.v === 1) state = s;
}
const save = () => { if (!settings.playtest) void saveSlot(SLOT, state); };

export const hasOfuda = (key: string) => key in state.made;
export const ofudaKeys = () => Object.keys(state.made);
/** Combat-ready: the ink was set by unassisted recall (an ofuda that exists but isn't set is still being learned). */
export const readyKeys = () => Object.values(state.made).filter(o => o.set).map(o => o.key);
/** Ofuda made but not yet set: they come back in the next session's drying-ink round. */
export const unsetKeys = () => Object.values(state.made).filter(o => !o.set).map(o => o.key);
export const sessionsDone = (town: string) => state.sessions[town] ?? 0;
export function addOfuda(keys: { key: string; set: boolean }[], town: string) {
  for (const k of keys) {
    const prev = state.made[k.key];
    state.made[k.key] = { key: k.key, at: prev?.at ?? Date.now(), town: prev?.town ?? town, set: k.set || !!prev?.set };
  }
  state.sessions[town] = (state.sessions[town] ?? 0) + 1;
  save();
}
export async function resetOfuda() { state = { v: 1, made: {}, sessions: {} }; await saveSlot(SLOT, state); }

// ---------- town curricula ----------
const VOCAB = CURRICULUM.vocab;
const byWord = new Map(VOCAB.map(v => [v.w, v]));
const hasKanji = (s: string) => /[\u3400-\u9fff]/.test(s);

export type LearnItem = { kind: 'word'; v: Vocab; key: string } | { kind: 'scroll'; g: GrammarPoint; key: string };
const word = (v: Vocab): LearnItem => ({ kind: 'word', v, key: `vocab|${v.id}` });
// grammar in level order (N5 first), then curriculum order within a level
const GRAMMAR_ORDER = [5, 4, 3, 2].flatMap(lv => CURRICULUM.grammar.filter(g => Number(g.lv) === lv && g.exPlain.includes(g.target)));

/** The next grammar scroll: the first N5 point not yet made, preferring one whose example uses known words. */
function nextScroll(extraWords: string[]): LearnItem | null {
  const known = new Set([...ofudaKeys().filter(k => k.startsWith('vocab|')).map(k => k.slice(8)), ...extraWords]);
  const todo = GRAMMAR_ORDER.filter(g => !hasOfuda(`grammar|${g.id}`));
  const fits = todo.find(g => (g.kw ?? []).every(k => known.has(k)));
  const g = fits ?? todo[0];
  return g ? { kind: 'scroll', g, key: `grammar|${g.id}` } : null;
}

/** Dōtonbori opens with a hand-picked session (eating and drinking); later sessions are built from N5. */
const TOWNS: Record<string, { name: string; shrine: string; first: string[] }> = {
  dotonbori: { name: 'Dōtonbori', shrine: '難波八阪神社 Namba Yasaka Shrine', first: ['食べる', '飲む', '水', '肉', '店', 'お茶'] },
};
export const townInfo = (town: string) => TOWNS[town] ?? TOWNS.dotonbori;

/**
 * The next session's six words: never already made; words sharing kanji with ones you have come first (kanji
 * families), new kanji per session are capped so a session never stacks up unknown characters.
 */
export function nextSession(town: string, size = 6): LearnItem[] {
  const words = nextWords(town, size);
  const scroll = nextScroll(words.map(v => v.w));
  // a session is its words plus one grammar scroll; with a scroll, one word fewer (six or seven items in all)
  return [...(scroll && sessionsDone(town) > 0 ? words.slice(0, size - 1) : words).map(word), ...(scroll ? [scroll] : [])];
}

export function nextWords(town: string, size = 6): Vocab[] {
  const t = townInfo(town);
  if (sessionsDone(town) === 0) {
    const first = t.first.map(w => byWord.get(w)).filter((v): v is Vocab => !!v && !hasOfuda(`vocab|${v.id}`));
    if (first.length >= 4) return first.slice(0, size);
  }
  const known = new Set(ofudaKeys().flatMap(k => [...(byWord.get(k.split('|')[1]?.slice(2) ?? '')?.w ?? '')].filter(ch => hasKanji(ch))));
  // the lowest level that still has words to learn: N5, then N4, N3, N2
  const lvl = [5, 4, 3, 2].find(lv => VOCAB.some(v => v.lv === lv && v.m && !hasOfuda(`vocab|${v.id}`))) ?? 2;
  const pool = VOCAB.filter(v => v.lv === lvl && v.m && !hasOfuda(`vocab|${v.id}`));
  const score = (v: Vocab) => {
    const ks = [...v.w].filter(ch => hasKanji(ch));
    const fresh = ks.filter(ch => !known.has(ch)).length;
    return (ks.some(ch => known.has(ch)) ? -3 : 0) + fresh + (v.bl ? -1 : 0) + Math.random() * 1.5;
  };
  const out: Vocab[] = []; let newKanji = 0;
  for (const v of [...pool].sort((a, b) => score(a) - score(b))) {
    const fresh = [...v.w].filter(ch => hasKanji(ch) && !known.has(ch));
    if (newKanji + fresh.length > 6) continue;
    out.push(v); newKanji += fresh.length; fresh.forEach(ch => known.add(ch));
    if (out.length >= size) break;
  }
  return out;
}

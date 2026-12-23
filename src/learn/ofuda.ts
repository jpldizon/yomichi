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
export function addOfuda(keys: { key: string; set: boolean }[], town: string, newSession = true) {
  for (const k of keys) {
    const prev = state.made[k.key];
    state.made[k.key] = { key: k.key, at: prev?.at ?? Date.now(), town: prev?.town ?? town, set: k.set || !!prev?.set };
  }
  if (newSession) state.sessions[town] = (state.sessions[town] ?? 0) + 1;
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

/** Dōtonbori opens with a hand-picked session (eating and drinking); later sessions are built from N5. */
const TOWNS: Record<string, { name: string; shrine: string; keeper: Keeper; first: string[] }> = {
  dotonbori: { name: 'Dōtonbori', shrine: '難波八阪神社 Namba Yasaka Shrine', keeper: 'takeda', first: ['食べる', '飲む', '水', '肉', '店', 'お茶'] },
};
/** The shrine keepers who teach in 言霊の間; towns alternate between them (names and lines: language review, 23 Dec). */
export type Keeper = 'takeda' | 'mori';
export const KEEPERS: Record<Keeper, { name: string; greet: string; en: string; img: string }> = {
  takeda: { name: '武田{たけだ}先生{せんせい}', greet: 'こんにちは。今日{きょう}も一緒{いっしょ}に学{まな}びましょう。', en: 'Hello. Let’s learn together again today.', img: 'art/npc/keeper-takeda.webp' },
  mori: { name: '森{もり}先生{せんせい}', greet: 'こんにちは！今日{きょう}もがんばりましょう！', en: 'Hello! Let’s do our best again today!', img: 'art/npc/keeper-mori.webp' },
};
export const townInfo = (town: string) => TOWNS[town] ?? TOWNS.dotonbori;

// ---------- the journey: all ofuda shared equally by Japan's 47 prefectures ----------
// Every prefecture gets an equal slice of every level. Inside a prefecture its towns come in three tiers of about
// the same size: easy (mostly N5/N4), medium (mostly N3), hard (mostly N2) — each still mixing every level.
// Towns of the same tier split that tier's set evenly, so every shrine has its own fixed set.
export type Tier = 'easy' | 'medium' | 'hard';
/** Prefectures in travel order, each with its towns (towns are added as they are built). */
export const JOURNEY: { pref: string; towns: { id: string; tier: Tier }[] }[] = [
  { pref: 'Osaka', towns: [{ id: 'dotonbori', tier: 'easy' }] },
];
const N_PREF = 47;
const TIERS: Tier[] = ['easy', 'medium', 'hard'];
/** Share of each level's words that goes to each tier (easy, medium, hard): with our level sizes the tiers come out equal. */
const TIER_MIX: Record<number, [number, number, number]> = { 5: [0.8, 0.13, 0.07], 4: [0.64, 0.29, 0.07], 3: [0.26, 0.51, 0.23], 2: [0.12, 0.26, 0.62], 1: [0.05, 0.2, 0.75] };
let wordOrder: Vocab[] | null = null;
/** The whole curriculum in teaching order: lowest level first, kanji families together, a town's opening words first. */
function teachingOrder(): Vocab[] {
  if (wordOrder) return wordOrder;
  const used = new Set<string>(), known = new Set<string>(), out: Vocab[] = [];
  const take = (v: Vocab) => { out.push(v); used.add(v.id); [...v.w].filter(hasKanji).forEach(k => known.add(k)); };
  for (const t of JOURNEY.flatMap(p => p.towns)) for (const w of TOWNS[t.id]?.first ?? []) { const v = byWord.get(w); if (v && !used.has(v.id)) take(v); }
  for (const lv of [5, 4, 3, 2, 1]) {
    // greedy: a word that shares a kanji you have comes first, then the one with the fewest new kanji
    const left = new Set(VOCAB.filter(v => v.lv === lv && !used.has(v.id)));
    while (left.size) {
      let best: Vocab | null = null, bs = Infinity;
      for (const v of left) {
        const ks = [...v.w].filter(hasKanji);
        const sc = (ks.some(k => known.has(k)) ? -3 : 0) + ks.filter(k => !known.has(k)).length + (v.bl ? -1 : 0);
        if (sc < bs) { bs = sc; best = v; if (sc <= -4) break; }
      }
      take(best!); left.delete(best!);
    }
  }
  return (wordOrder = out);
}
const share = <T,>(xs: T[], i: number, n: number) => xs.slice(Math.round(xs.length * i / n), Math.round(xs.length * (i + 1) / n));
/** Split one prefecture's slice of a level between the tiers by TIER_MIX (in teaching order: easy gets the earliest). */
function tierSlice<T>(xs: T[], lv: number, tier: Tier): T[] {
  const mix = TIER_MIX[lv] ?? TIER_MIX[2], t = TIERS.indexOf(tier);
  const from = mix.slice(0, t).reduce((a, b) => a + b, 0), to = from + mix[t];
  return xs.slice(Math.round(xs.length * from), Math.round(xs.length * to));
}
/** The items of one prefecture's tier: every level's prefecture slice, then that tier's part of it. */
function tierItems(p: number, tier: Tier): LearnItem[] {
  const order = teachingOrder(), out: LearnItem[] = [];
  for (const lv of [5, 4, 3, 2, 1]) out.push(...tierSlice(share(order.filter(v => v.lv === lv), p, N_PREF), lv, tier).map(word));
  for (const lv of [5, 4, 3, 2, 1]) out.push(...tierSlice(share(GRAMMAR_ORDER.filter(g => Number(g.lv) === lv), p, N_PREF), lv, tier)
    .map(g => ({ kind: 'scroll' as const, g, key: `grammar|${g.id}` })));
  return out;
}
/** A shrine's fixed set, in teaching order (easier first). */
export function townPlan(town: string): LearnItem[] {
  const p = Math.max(0, JOURNEY.findIndex(j => j.towns.some(t => t.id === town)));
  const me = JOURNEY[p]?.towns.find(t => t.id === town) ?? { id: town, tier: 'easy' as Tier };
  const same = (JOURNEY[p]?.towns ?? [me]).filter(t => t.tier === me.tier), i = Math.max(0, same.findIndex(t => t.id === town));
  const all = tierItems(p, me.tier);
  return [...share(all.filter(x => x.kind === 'word'), i, same.length), ...share(all.filter(x => x.kind === 'scroll'), i, same.length)];
}
export type OfudaStatus = 'set' | 'drying' | 'none';
export const statusOf = (key: string): OfudaStatus => state.made[key] ? (state.made[key].set ? 'set' : 'drying') : 'none';
/** Progress at a town's shrine: how many of its set are complete (ink set). */
export function townProgress(town: string) {
  const plan = townPlan(town);
  return { plan, set: plan.filter(it => statusOf(it.key) === 'set').length, made: plan.filter(it => hasOfuda(it.key)).length, total: plan.length };
}

/** The next session: the shrine's unmade words in order (five, or six in the first session) plus one of its scrolls. */
export function nextSession(town: string, size = 6): LearnItem[] {
  const plan = townPlan(town).filter(it => !hasOfuda(it.key));
  const words = plan.filter(it => it.kind === 'word');
  const known = new Set([...ofudaKeys().filter(k => k.startsWith('vocab|')).map(k => k.slice(8)), ...words.slice(0, size).map(it => it.kind === 'word' ? it.v.w : '')]);
  const scrolls = plan.filter((it): it is Extract<LearnItem, { kind: 'scroll' }> => it.kind === 'scroll');
  const scroll = scrolls.find(it => (it.g.kw ?? []).every(k => known.has(k))) ?? scrolls[0];
  const n = scroll && sessionsDone(town) > 0 ? size - 1 : size;
  return [...words.slice(0, n), ...(scroll ? [scroll] : [])];
}

/** Practice: set ofuda (any town), the weakest first by the given memory score (lower = weaker). */
export function practiceSession(weak: (key: string) => number, words = 6): LearnItem[] {
  const all = Object.values(state.made).filter(o => o.set).map(o => o.key);
  const byKey = new Map<string, LearnItem>();
  for (const v of VOCAB) byKey.set(`vocab|${v.id}`, word(v));
  for (const g of CURRICULUM.grammar) byKey.set(`grammar|${g.id}`, { kind: 'scroll', g, key: `grammar|${g.id}` });
  const items = all.map(k => byKey.get(k)).filter((x): x is LearnItem => !!x).sort((a, b) => weak(a.key) - weak(b.key));
  return [...items.filter(it => it.kind === 'word').slice(0, words), ...items.filter(it => it.kind === 'scroll').slice(0, 1)];
}

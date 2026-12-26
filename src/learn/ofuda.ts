// Ofuda: the words the player has made at a shrine. Combat may only use these (when Playtest mode is off).
// Saved in its own slot. In Playtest mode nothing is saved: ofuda made then last only until the app reloads.

import DRAWN from '../content/yokaiArt.json';
import { loadSlot, saveSlot } from '../save/db';
import { settings } from '../core/settings';
import LOCKED from '../content/townWords.json';
import { CURRICULUM, type Vocab, type GrammarPoint } from '../content/curriculum';

import { pace, type Batch, type Pace } from './pacing';
import { heldNow, studyDay, townState, type TownState } from './town';
import type { Learner } from '../learning/learner';

export interface Ofuda { key: string; at: number; town: string; set: boolean; /** got right again on a later day */ held?: boolean }
interface OfudaState { v: 1; made: Record<string, Ofuda>; sessions: Record<string, number>; batch?: Batch; /** when each town's great spirit was first beaten */ beaten?: Record<string, number> }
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
    state.made[k.key] = { key: k.key, at: prev?.at ?? Date.now(), town: prev?.town ?? town, set: k.set || !!prev?.set, held: prev?.held };
  }
  if (newSession) { state.sessions[town] = (state.sessions[town] ?? 0) + 1; state.batch = { keys: keys.filter(k => k.set).map(k => k.key), at: Date.now() }; }
  save();
}
/** Whether the shrine will teach the next set yet (pacing.ts). Playtest mode records no answers, so nothing is held back there. */
let learnerNow: (() => Learner) | null = null;
export const setPaceLearner = (f: () => Learner) => { learnerNow = f; };
export function paceNow(): Pace {
  if (settings.playtest || !learnerNow) return pace(undefined, [], 0, Date.now());
  const L = learnerNow(); return pace(state.batch, L.state.evidence, L.due(readyKeys()).length, Date.now());
}
/** The last set's ofuda still waiting to be used: practice and the games bring these up first. */
export const waitingKeys = () => { const p = paceNow(); return p.wait ? [] : p.pending; };
/** Mark the ofuda that have stuck: got right, unaided, on a later day than they were made. */
let heldUpTo = 0;
export function syncHeld() {
  if (settings.playtest || !learnerNow) return;
  const ev = learnerNow().state.evidence, open = Object.values(state.made).filter(o => o.set && !o.held); if (!open.length || !ev.length) return;
  let i = ev.length; while (i > 0 && ev[i - 1].t > heldUpTo) i--;
  const keys = heldNow(open, ev.slice(i)); heldUpTo = ev[ev.length - 1].t;
  if (keys.length) { for (const k of keys) state.made[k].held = true; save(); }
}
export function townNow(town: string): TownState {
  syncHeld(); const L = learnerNow?.(), plan = townPlan(town), fading = new Set(L && !settings.playtest ? L.due(plan.map(p => p.key)) : []);
  return townState(plan.map(p => { const o = state.made[p.key]; return { key: p.key, set: !!o?.set, held: !!o?.held, fading: fading.has(p.key), strong: !!L?.isKnown(p.key) }; }), !!state.beaten?.[town]);
}
export function beatTown(town: string) { state.beaten ??= {}; state.beaten[town] ??= Date.now(); save(); }
/** What a fight in this town should ask about first: the last lesson's ofuda, then what is fading, then what hasn't come back on a later day yet. */
export function townNeeds(town: string): string[] {
  const w = waitingKeys(); if (w.length) return w;
  const T = townNow(town); if (T.fading.length) return T.fading;
  const today = studyDay(Date.now()); return townPlan(town).map(p => state.made[p.key]).filter(o => o?.set && !o.held && studyDay(o.at) < today).map(o => o.key);
}

/** Tell the player the moment the next set opens, wherever they are. */
let wasOpen: boolean | null = null;
export function notePace() { const o = paceNow().open; if (o && wasOpen === false) window.dispatchEvent(new CustomEvent('yomichi-next-set')); wasOpen = o; }
export async function resetOfuda() { state = { v: 1, made: {}, sessions: {} }; await saveSlot(SLOT, state); }

// ---------- town curricula ----------
const VOCAB = CURRICULUM.vocab;

export type LearnItem = { kind: 'word'; v: Vocab; key: string } | { kind: 'scroll'; g: GrammarPoint; key: string };
const word = (v: Vocab): LearnItem => ({ kind: 'word', v, key: `vocab|${v.id}` });
// grammar in level order (N5 first), then curriculum order within a level

/** Dōtonbori opens with a hand-picked session (eating and drinking); later sessions are built from N5. */
const TOWNS: Record<string, { name: string; shrine: string; first: string[] }> = {
  dotonbori: { name: 'Dōtonbori', shrine: '難波八阪神社 Namba Yasaka Shrine', first: ['食べる', '飲む', '水', '肉', '店', 'お茶'] },
  shinsekai: { name: 'Shinsekai', shrine: '今宮戎神社 Imamiya Ebisu Shrine', first: [] },
  nakasu: { name: 'Nakasu & Hakata', shrine: '櫛田神社 Kushida Shrine', first: [] },
};
/** The eight regions; each has its own shrine keeper (names and lines: language review, 23 Dec). */
export type Region = 'hokkaido' | 'tohoku' | 'kanto' | 'chubu' | 'kansai' | 'chugoku' | 'shikoku' | 'kyushu';
/** `call`: what they call out from the gate; `voice`: whose clips they use. */
export interface Keeper { name: string; greet: string; en: string; img: string; call?: string; voice?: string }
export const KEEPERS: Record<Region, Keeper> = {
  hokkaido: { name: '高木{たかぎ}先生{せんせい}', greet: 'こんにちは。今日{きょう}もゆっくり学{まな}びましょう。', en: 'Hello. Let’s take our time learning today.', img: 'art/npc/keeper-hokkaido.webp' },
  tohoku: { name: '今野{こんの}先生{せんせい}', greet: 'おお、よく来{き}たね。さあ、お入{はい}り。', en: 'Oh, you made it! Come on in.', img: 'art/npc/keeper-tohoku.webp' },
  kanto: { name: '森{もり}先生{せんせい}', greet: 'こんにちは！今日{きょう}もがんばりましょう！', en: 'Hello! Let’s do our best again today!', img: 'art/npc/keeper-mori.webp' },
  chubu: { name: '早川{はやかわ}先生{せんせい}', greet: 'あ、来{き}た来{き}た！さっそく始{はじ}めましょう！', en: 'Oh, there you are! Let’s start right away!', img: 'art/npc/keeper-chubu.webp' },
  kansai: { name: '武田{たけだ}先生{せんせい}', greet: 'こんにちは。今日{きょう}も一緒{いっしょ}に学{まな}びましょう。', en: 'Hello. Let’s learn together again today.', img: 'art/npc/keeper-takeda.webp' },
  chugoku: { name: '山本{やまもと}先生{せんせい}', greet: 'こんにちは。では、今日{きょう}の勉強{べんきょう}を始{はじ}めます。', en: 'Hello. Now, let’s begin today’s lesson.', img: 'art/npc/keeper-chugoku.webp' },
  shikoku: { name: '大西{おおにし}先生{せんせい}', greet: 'あら、いらっしゃい！お茶{ちゃ}でも飲{の}みますか？', en: 'Oh, welcome! How about some tea?', img: 'art/npc/keeper-shikoku.webp' },
  kyushu: { name: '田中{たなか}先生{せんせい}', greet: 'おう、元気{げんき}か！今日{きょう}もしっかりやろう！', en: 'Hey, how’ve you been? Let’s give it our all today!', img: 'art/npc/keeper-kyushu.webp' },
};
/** Prefecture → region (the usual eight-region grouping; Okinawa with Kyushu). */
const REGION_OF: Record<string, Region> = Object.fromEntries(Object.entries({
  hokkaido: ['Hokkaido'], tohoku: ['Aomori', 'Iwate', 'Miyagi', 'Akita', 'Yamagata', 'Fukushima'],
  kanto: ['Ibaraki', 'Tochigi', 'Gunma', 'Saitama', 'Chiba', 'Tokyo', 'Kanagawa'],
  chubu: ['Niigata', 'Toyama', 'Ishikawa', 'Fukui', 'Yamanashi', 'Nagano', 'Gifu', 'Shizuoka', 'Aichi'],
  kansai: ['Mie', 'Shiga', 'Kyoto', 'Osaka', 'Hyogo', 'Nara', 'Wakayama'], chugoku: ['Tottori', 'Shimane', 'Okayama', 'Hiroshima', 'Yamaguchi'],
  shikoku: ['Tokushima', 'Kagawa', 'Ehime', 'Kochi'], kyushu: ['Fukuoka', 'Saga', 'Nagasaki', 'Kumamoto', 'Oita', 'Miyazaki', 'Kagoshima', 'Okinawa'],
} as Record<Region, string[]>).flatMap(([r, ps]) => ps.map(p => [p, r as Region])));
/** The keeper at a town's shrine: the one for its prefecture's region. */
/** Towns with a keeper of their own; the others share their region's. */
const TOWN_KEEPERS: Record<string, Keeper> = {
  shinsekai: { name: '辻{つじ}先生{せんせい}', greet: 'はい、いらっしゃい！特等席{とくとうせき}、空{あ}いてるよ。今日{きょう}も楽{たの}しく覚{おぼ}えよか！', en: 'Come in, come in! The best seat in the house is free. Let’s have fun learning today, too!', img: 'art/npc/keeper-tsuji.webp', call: '練習{れんしゅう}、していかへん？', voice: 'vv-metan' },
  nakasu: { name: '田中{たなか}先生{せんせい}', greet: 'おう、元気{げんき}しとったか！今日{きょう}もしっかりやるばい！', en: 'Hey, how’ve you been? Let’s give it our all today!', img: 'art/npc/keeper-kyushu.webp', call: 'おーい、練習{れんしゅう}していかんね！', voice: 'vv-aoyama' },
};
export function keeperOf(town: string): Keeper {
  if (TOWN_KEEPERS[town] && (DRAWN.includes(TOWN_KEEPERS[town].img) || Object.values(KEEPERS).some(k => k.img === TOWN_KEEPERS[town].img))) return TOWN_KEEPERS[town];
  const pref = JOURNEY.find(j => j.towns.some(t => t.id === town))?.pref ?? 'Osaka';
  return KEEPERS[REGION_OF[pref] ?? 'kansai'];
}
export const townInfo = (town: string) => TOWNS[town] ?? TOWNS.dotonbori;

// ---------- the journey: every word and scroll has its town, for good ----------
// content/townWords.json gives each of the 160 planned towns its own fixed set (26 Dec 2026): about 40 each, every level from N5 to
// N1 in every town, easy towns leaning to N5/N4, hard ones to N2/N1. It was made once and is never made again, so building a new
// town can't change what an old one teaches. A town joins JOURNEY when it is built.
export type Tier = 'easy' | 'medium' | 'hard';
/** Prefectures in travel order, each with the towns built so far. */
export const JOURNEY: { pref: string; towns: { id: string; tier: Tier }[] }[] = [
  { pref: 'Osaka', towns: [{ id: 'dotonbori', tier: 'easy' }, { id: 'shinsekai', tier: 'medium' }] },
  { pref: 'Fukuoka', towns: [{ id: 'nakasu', tier: 'easy' }] },
];
const TOWN_WORDS = LOCKED as Record<string, string[]>;
let itemByKey: Map<string, LearnItem> | null = null;
/** A shrine's fixed set, in teaching order (easier first). */
export function townPlan(town: string): LearnItem[] {
  itemByKey ??= new Map<string, LearnItem>([...VOCAB.map(v => [`vocab|${v.id}`, word(v)] as [string, LearnItem]), ...CURRICULUM.grammar.map(g => [`grammar|${g.id}`, { kind: 'scroll', g, key: `grammar|${g.id}` }] as [string, LearnItem])]);
  return (TOWN_WORDS[town] ?? TOWN_WORDS.dotonbori).flatMap(k => itemByKey!.get(k) ?? []);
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
  const all = Object.values(state.made).filter(o => o.set).map(o => o.key), waiting = new Set(waitingKeys()), first = (k: string) => waiting.has(k) ? 0 : 1;
  const byKey = new Map<string, LearnItem>();
  for (const v of VOCAB) byKey.set(`vocab|${v.id}`, word(v));
  for (const g of CURRICULUM.grammar) byKey.set(`grammar|${g.id}`, { kind: 'scroll', g, key: `grammar|${g.id}` });
  const items = all.map(k => byKey.get(k)).filter((x): x is LearnItem => !!x).sort((a, b) => first(a.key) - first(b.key) || weak(a.key) - weak(b.key));
  return [...items.filter(it => it.kind === 'word').slice(0, words), ...items.filter(it => it.kind === 'scroll').slice(0, 1)];
}

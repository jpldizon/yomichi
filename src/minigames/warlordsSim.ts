// Warlords (review game, prototype): the rules, with no rendering and no Japanese, so matches can be simulated.
// A mix of a small Civ-like map and shogi (agreed with JP, 24 Dec): four warlords on a 9×9 board, each piece moves its
// own way, no health. A captured piece joins your hand and can be dropped back on your land; a piece promotes when you
// win a combo. Lose your 大将 and you are out; otherwise the most land after 12 rounds wins.
// Whether an attack, a defence or a claim succeeds is decided outside (by the player's answers, or by chance between
// rivals) and passed in as `ok`. State is plain JSON so a match can be saved between turns.

export type Seat = 0 | 1 | 2 | 3;      // 0 = the player
export type Kind = 'ashi' | 'ninja' | 'ronin' | 'yumi' | 'yoroi' | 'zutsu' | 'taisho';
export interface KindDef { ja: string; mark: string; value: number; en: string; pro: string }
export const KINDS: Record<Kind, KindDef> = {
  ashi: { ja: '足軽', mark: '足', value: 1, en: 'Moves one step straight.', pro: 'Now moves two steps straight, or one diagonally.' },
  ninja: { ja: '忍者', mark: '忍', value: 2.5, en: 'Jumps in an L over anything in the way.', pro: 'Now also steps one in any direction.' },
  ronin: { ja: '浪人', mark: '浪', value: 3, en: 'One step any way. After a capture it may act again for free.', pro: 'Now moves up to two steps any way.' },
  yumi: { ja: '弓兵', mark: '弓', value: 3, en: 'Walks one step straight. Captures from up to two tiles away without moving.', pro: 'Now shoots three tiles.' },
  yoroi: { ja: '鎧武者', mark: '鎧', value: 4, en: 'One step any way. Friends next to it can’t be captured until it falls.', pro: 'Now moves up to two steps any way.' },
  zutsu: { ja: '大筒', mark: '筒', value: 5, en: 'Walks one step straight. Fires along a straight line at any distance, but not at the next tile.', pro: 'Now also fires diagonally.' },
  taisho: { ja: '大将', mark: '将', value: 12, en: 'Your general. One step any way. Lose it and you’re out.', pro: '' },
};
export interface Piece { id: number; side: Seat; k: Kind; x: number; y: number; pro: boolean }
export interface Town { x: number; y: number; castle: boolean; gift: Kind | null; owner: Seat | null; given: Seat[]; word: string | null; held: number; gap: number; restless: boolean }
export interface State {
  v: 2; round: number; cur: Seat; left: number; nextId: number;
  land: (Seat | null)[]; rock: boolean[]; towns: Town[]; pieces: Piece[]; hands: Kind[][]; out: boolean[];
  acted: number[]; bonus: number | null; winner: Seat | null; over: boolean; skills: number[]; asked: string[]; missed: string[]; hits: number; tries: number;
  styles: (StyleId | null)[]; moves: number[]; tough: Kind[];
}
export interface Spot { x: number; y: number; take?: Piece }
export type Act = { t: 'move'; id: number; x: number; y: number } | { t: 'take'; id: number; target: number } | { t: 'claim'; id: number; x: number; y: number } | { t: 'drop'; k: Kind; x: number; y: number };

export const N = 9, ROUNDS = 12, MOVES = 2;
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ALL = [...ORTH, ...DIAG];
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const on = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N;
const at = (x: number, y: number) => y * N + x;
const turn = ([x, y]: number[]): number[] => [N - 1 - y, x];
/** Seat → quarter turns from the top corner: you sit at the bottom, then left, top, right. */
const TURNS = [2, 3, 0, 1];
type Rand = () => number;
/** Moving last is an advantage (nobody can answer the final move), so earlier seats get a head start in round one. */
const firstMoves = (seat: Seat) => [4, 3, 2, 1][seat];

/** How a rival likes to play. 1 is ordinary; towns can mix their own people from these. */
export interface Style { attack: number; towns: number; care: number; hunt: number; drops: number; grudge: 'leader' | 'you' | 'none' }
export type StyleId = 'reckless' | 'careful' | 'brawler' | 'hunter' | 'collector' | 'schemer' | 'rival' | 'counter';
export const STYLES: Record<StyleId, Style> = {
  reckless: { attack: 1.2, towns: 0.8, care: 0.15, hunt: 0.3, drops: 1, grudge: 'none' },      // charges in, leaves pieces hanging
  careful: { attack: 0.6, towns: 1.5, care: 1.7, hunt: 0, drops: 0.8, grudge: 'none' },         // towns first, never risks a piece it needn't
  brawler: { attack: 1.7, towns: 0.9, care: 0.6, hunt: 0.4, drops: 1.7, grudge: 'leader' },     // picks fights with whoever is ahead, throws captures straight back in
  hunter: { attack: 1.15, towns: 1.05, care: 1.2, hunt: 1.3, drops: 1.2, grudge: 'you' },       // works its way toward your general
  collector: { attack: 0.45, towns: 1.8, care: 0.3, hunt: 0, drops: 0.7, grudge: 'none' },      // races for towns, forgets to guard
  schemer: { attack: 0.75, towns: 0.95, care: 1.3, hunt: 0, drops: 2.2, grudge: 'none' },      // avoids fights, drops captures where they hurt
  rival: { attack: 1.4, towns: 1.2, care: 0.9, hunt: 0.2, drops: 0.9, grudge: 'you' },      // comes for you, whoever is winning
  counter: { attack: 1.35, towns: 1.1, care: 2, hunt: 0.3, drops: 1, grudge: 'leader' },      // guards everything and waits for a mistake
};
/** Challenger levels. skill = how well the challenger knows its words and how far it looks ahead; side = the two others
 *  at the table; moves = its moves a turn; hits = attacks on you a turn; tough = its pieces that take two right answers. */
export type Level = 'easy' | 'medium' | 'medhard' | 'hard';
export interface LevelDef { skill: number; side: number; reserve: Kind[]; moves: number; hits: number; tough: Kind[] }
export const LEVELS: Record<Level, LevelDef> = {
  easy: { skill: 0.05, side: 0.05, reserve: [], moves: 2, hits: 1, tough: [] },
  medium: { skill: 0.75, side: 0.45, reserve: ['ronin', 'yoroi'], moves: 2, hits: 1, tough: ['yoroi', 'zutsu'] },
  medhard: { skill: 0.85, side: 0.6, reserve: ['ronin', 'ronin', 'yoroi', 'zutsu'], moves: 2, hits: 2, tough: ['yoroi', 'zutsu', 'ronin'] },
  hard: { skill: 0.97, side: 0.7, reserve: ['ronin', 'yoroi', 'zutsu', 'ninja'], moves: 3, hits: 2, tough: ['ashi', 'ninja', 'ronin', 'yumi', 'yoroi', 'zutsu'] },
};
/** The seats at a table: the challenger sits opposite you (seat 2). */
export function newTable(lv: Level, host: StyleId, left: StyleId, right: StyleId, rand: Rand = Math.random): State {
  const L = LEVELS[lv], s = newMatch([L.side, L.skill, L.side], rand, L.reserve);
  s.styles = [null, left, host, right]; s.moves = [MOVES, MOVES, L.moves, MOVES]; s.tough = L.tough; return s;
}
/** How many right answers in a row it takes to capture this piece. */
export const answersFor = (s: State, e: Piece) => e.k === 'taisho' ? 3 : e.side === 2 && s.tough.includes(e.k) ? 2 : 1;
export function newMatch(skills: [number, number, number], rand: Rand = Math.random, reserve: Kind[] = []): State {
  const land: (Seat | null)[] = Array(N * N).fill(null), rock: boolean[] = Array(N * N).fill(false);
  const s: State = { v: 2, round: 1, cur: 0, left: firstMoves(0), nextId: 1, land, rock, towns: [], pieces: [], hands: [[], [], [...reserve], []], out: [false, false, false, false],
    acted: [], bonus: null, winner: null, over: false, skills: [1, ...skills], asked: [], missed: [], hits: 0, tries: 0, styles: [null, null, null, null], moves: [MOVES, MOVES, MOVES, MOVES], tough: [] };
  // mountains: the same in every quarter, so no seat has better ground
  const spots = [[3, 3], [3, 0], [5, 2], [3, 2]].sort(() => rand() - 0.5).slice(0, 2);
  for (const p of spots) { let q = p; for (let i = 0; i < 4; i++) { rock[at(q[0], q[1])] = true; q = turn(q); } }
  const town = (x: number, y: number, o: Partial<Town>) => s.towns.push({ x, y, castle: false, gift: null, owner: null, given: [], word: null, held: 0, gap: 3, restless: false, ...o });
  town(4, 4, { gift: 'zutsu' }); town(4, 1, { gift: 'yoroi' }); town(4, 7, { gift: 'yoroi' }); town(1, 4, { gift: 'yumi' }); town(7, 4, { gift: 'yumi' });
  const army: [Kind, number, number][] = [['taisho', 1, 1], ['ashi', 2, 1], ['ashi', 1, 2], ['ronin', 2, 2], ['ninja', 2, 0], ['yumi', 0, 2]];
  for (const side of [0, 1, 2, 3] as Seat[]) {
    const place = (x: number, y: number) => { let q = [x, y]; for (let i = 0; i < TURNS[side]; i++) q = turn(q); return q; };
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) { const q = place(x, y); land[at(q[0], q[1])] = side; }
    for (const [k, x, y] of army) { const q = place(x, y); s.pieces.push({ id: s.nextId++, side, k, x: q[0], y: q[1], pro: false }); }
    const c = place(1, 1); town(c[0], c[1], { castle: true, owner: side });
  }
  return s;
}

export const pieceAt = (s: State, x: number, y: number) => s.pieces.find(p => p.x === x && p.y === y);
export const byId = (s: State, id: number) => s.pieces.find(p => p.id === id);
export const townAt = (s: State, x: number, y: number) => s.towns.find(t => t.x === x && t.y === y);
export const landOf = (s: State, side: Seat) => s.land.filter(o => o === side).length;
export const isRanged = (k: Kind) => k === 'yumi' || k === 'zutsu';
/** The 鎧武者 standing guard over this piece, if any: it has to be taken first. */
export const guardOf = (s: State, p: Piece) => p.k === 'yoroi' ? undefined
  : s.pieces.find(g => g.k === 'yoroi' && g.side === p.side && Math.max(Math.abs(g.x - p.x), Math.abs(g.y - p.y)) === 1);

/** Everywhere a piece can go or capture. `guarded` lists enemies it could reach but that are being shielded. */
export function reach(s: State, p: Piece): { spots: Spot[]; guarded: Piece[] } {
  const spots: Spot[] = [], guarded: Piece[] = [];
  const hit = (e: Piece) => { if (e.side === p.side) return; if (guardOf(s, e)) guarded.push(e); else if (!spots.some(q => q.take === e)) spots.push({ x: e.x, y: e.y, take: e }); };
  const slide = (dirs: number[][], n: number, take: boolean) => {
    for (const [dx, dy] of dirs) for (let i = 1; i <= n; i++) {
      const x = p.x + dx * i, y = p.y + dy * i; if (!on(x, y) || s.rock[at(x, y)]) break;
      const e = pieceAt(s, x, y); if (e) { if (take) hit(e); break; }
      if (!spots.some(q => q.x === x && q.y === y)) spots.push({ x, y });
    }
  };
  switch (p.k) {
    case 'ashi': slide(ORTH, p.pro ? 2 : 1, true); if (p.pro) slide(DIAG, 1, true); break;
    case 'ninja':
      for (const [dx, dy] of JUMPS) { const x = p.x + dx, y = p.y + dy; if (!on(x, y) || s.rock[at(x, y)]) continue; const e = pieceAt(s, x, y); if (e) hit(e); else spots.push({ x, y }); }
      if (p.pro) slide(ALL, 1, true); break;
    case 'ronin': case 'yoroi': slide(ALL, p.pro ? 2 : 1, true); break;
    case 'taisho': slide(ALL, 1, true); break;
    case 'yumi': slide(ORTH, 1, false);
      for (const [dx, dy] of ALL) for (let i = 1; i <= (p.pro ? 3 : 2); i++) { const x = p.x + dx * i, y = p.y + dy * i; if (!on(x, y) || s.rock[at(x, y)]) break; const e = pieceAt(s, x, y); if (e) hit(e); } break;
    case 'zutsu': slide(ORTH, 1, false);
      for (const [dx, dy] of p.pro ? ALL : ORTH) for (let i = 1; i < N; i++) { const x = p.x + dx * i, y = p.y + dy * i; if (!on(x, y) || s.rock[at(x, y)]) break; const e = pieceAt(s, x, y); if (e) { if (i > 1) hit(e); break; } } break;
  }
  return { spots, guarded };
}
export const dropSpots = (s: State, side: Seat): Spot[] => s.land.flatMap((o, i) => o === side && !s.rock[i] && !pieceAt(s, i % N, Math.floor(i / N)) ? [{ x: i % N, y: Math.floor(i / N) }] : []);
export const canAct = (s: State, p: Piece) => p.side === s.cur && (s.bonus === p.id || (s.left > 0 && !s.acted.includes(p.id)));
/** A town this piece is standing on that isn't its own yet. */
export const claimable = (s: State, p: Piece) => { const t = townAt(s, p.x, p.y); return t && t.owner !== p.side ? t : undefined; };

function spend(s: State, id: number | null) {
  if (id !== null && s.bonus === id) { s.bonus = null; return; }      // the 浪人's second strike is free
  s.bonus = null; s.left--; if (id !== null) s.acted.push(id);
}
const paint = (s: State, x: number, y: number, side: Seat | null) => { if (on(x, y) && !s.rock[at(x, y)]) s.land[at(x, y)] = side; };
function arrive(s: State, p: Piece) { if (!townAt(s, p.x, p.y)) paint(s, p.x, p.y, p.side); }

export function doMove(s: State, id: number, x: number, y: number) { const p = byId(s, id)!; p.x = x; p.y = y; arrive(s, p); spend(s, id); }
/** Claim the town a piece stands on. Pass free when it follows straight on from the move there. */
export function doClaim(s: State, id: number, ok: boolean, free: boolean, word: string | null = null) {
  const p = byId(s, id)!, t = claimable(s, p)!;
  if (!free) spend(s, id);
  if (!ok) return;
  t.owner = p.side; t.word = word; t.held = 0; t.gap = 3; t.restless = false;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const e = on(p.x + dx, p.y + dy) ? pieceAt(s, p.x + dx, p.y + dy) : undefined; if (!e || e.side === p.side) paint(s, p.x + dx, p.y + dy, p.side); }
  if (t.gift && !t.given.includes(p.side)) { t.given.push(p.side); s.hands[p.side].push(t.gift); }
}
export function doTake(s: State, id: number, targetId: number, ok: boolean) {
  const p = byId(s, id)!, e = byId(s, targetId)!, free = s.bonus === id;
  spend(s, id);
  if (!ok) return;
  s.pieces = s.pieces.filter(q => q !== e);
  if (e.k !== 'taisho') s.hands[p.side].push(e.k);
  if (!isRanged(p.k)) { p.x = e.x; p.y = e.y; arrive(s, p); }
  if (p.k === 'ronin' && !free) s.bonus = id;
  if (e.k === 'taisho') {                                                // out: its army leaves the board, its land stays to be fought over
    s.out[e.side] = true; s.pieces = s.pieces.filter(q => q.side !== e.side); s.hands[e.side] = [];
    for (const t of s.towns) if (t.owner === e.side) { t.owner = null; t.word = null; }
    s.land = s.land.map(o => o === e.side ? null : o);
  }
  const alive = ([0, 1, 2, 3] as Seat[]).filter(q => !s.out[q]);
  if (s.out[0] || alive.length === 1) finish(s);
}
export function doDrop(s: State, k: Kind, x: number, y: number) { const h = s.hands[s.cur]; h.splice(h.indexOf(k), 1); s.pieces.push({ id: s.nextId, side: s.cur, k, x, y, pro: false }); spend(s, null); s.acted.push(s.nextId++); }
export function settle(s: State, t: Town, ok: boolean) {
  t.restless = false; t.held = 0;
  if (ok) { t.gap *= 2; return; }
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (on(t.x + dx, t.y + dy) && s.land[at(t.x + dx, t.y + dy)] === t.owner && !pieceAt(s, t.x + dx, t.y + dy)) paint(s, t.x + dx, t.y + dy, null);
  t.owner = null; t.word = null;
}
function finish(s: State) {
  s.over = true;
  const rank = ([0, 1, 2, 3] as Seat[]).filter(q => !s.out[q]).sort((a, b) => landOf(s, b) - landOf(s, a) || b - a);   // a tie goes to the rival: you need the lead
  s.winner = rank[0] ?? null;
}
/** End the current turn. Returns the player's towns lost to unrest. */
export function endTurn(s: State): Town[] {
  const lost: Town[] = [];
  if (s.cur === 0) for (const t of s.towns) if (t.owner === 0 && t.restless) { settle(s, t, false); lost.push(t); }
  do { s.cur = ((s.cur + 1) % 4) as Seat; if (s.cur === 0) s.round++; } while (s.out[s.cur] && s.cur !== 0);
  s.left = s.round === 1 ? firstMoves(s.cur) : s.moves[s.cur]; s.acted = []; s.bonus = null;
  if (s.round > ROUNDS) { s.round = ROUNDS; finish(s); return lost; }
  // a held town asks for its word again after a while; each right answer doubles the wait
  if (s.cur === 0) for (const t of s.towns) if (t.owner === 0 && t.word && ++t.held >= t.gap) t.restless = true;
  return lost;
}

// ---------- rivals ----------
/** Chance that one rival's attack on another works. */
export const rivalOdds = (s: State, a: Seat, d: Seat) => Math.max(0.25, Math.min(0.85, 0.55 + (s.skills[a] - s.skills[d]) * 0.6));
export const claimOdds = (s: State, a: Seat) => 0.5 + s.skills[a] * 0.45;
const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Whether an enemy could capture this piece where it stands. */
export function threatened(s: State, p: Piece): boolean { return s.pieces.some(e => e.side !== p.side && cheb(e.x, e.y, p.x, p.y) <= (e.k === 'zutsu' ? N : 3) && reach(s, e).spots.some(q => q.take === p)); }

const PLAIN: Style = { attack: 1, towns: 1, care: 1, hunt: 0, drops: 1, grudge: 'none' };
type Look = { hitPlayer: boolean; noise?: number };
/** Every move for the side to play with how good it looks: what it wins, what it leaves hanging, and the side's own taste. */
function rate(s: State, o: Look): [number, Act][] {
  const me = s.cur, st = s.styles[me] ? STYLES[s.styles[me]!] : PLAIN;
  const mine = s.pieces.filter(p => canAct(s, p)), acts: [number, Act][] = [];
  const goals = s.towns.filter(t => t.owner !== me), foes = ([0, 1, 2, 3] as Seat[]).filter(q => q !== me && !s.out[q]).sort((a, b) => landOf(s, b) - landOf(s, a));
  const mark = st.grudge === 'you' ? 0 : foes[0], spite = st.grudge === 'none' ? 0.6 : 1.8;
  const boss = s.pieces.find(p => p.side === me && p.k === 'taisho'), alarm = !!boss && threatened(s, boss);
  const prey = st.hunt ? s.pieces.find(p => p.k === 'taisho' && p.side === mark) : undefined;
  const worth = (x: number, y: number) => { const l = s.land[at(x, y)]; return l === me ? 0 : l === null ? 0.7 : l === mark ? 1.3 : 1; };
  const near = (x: number, y: number) => goals.length ? Math.min(...goals.map(t => cheb(x, y, t.x, t.y) + (pieceAt(s, t.x, t.y)?.side === me ? 3 : 0))) : 0;
  const odds = (e: Piece) => e.side === 0 ? (s.tries - s.hits + 1.5) / (s.tries + 3.5) : rivalOdds(s, me, e.side);      // they notice how well you answer
  for (const p of mine) {
    const v = KINDS[p.k].value + (p.pro ? 1.5 : 0), hanging = threatened(s, p) ? v * 0.35 * st.care : 0, tn = claimable(s, p);
    if (tn) acts.push([5 * st.towns + (tn.gift ? 1 : 0) + (tn.owner === mark ? 1 : 0), { t: 'claim', id: p.id, x: p.x, y: p.y }]);
    for (const q of reach(s, p).spots) {
      const ox = p.x, oy = p.y;
      if (q.take) {
        const e = q.take; if (e.side === 0 && !o.hitPlayer) continue;
        const k = odds(e);
        let sc = (KINDS[e.k].value + (e.pro ? 1.5 : 0)) * k * 1.3 * st.attack + (e.side === mark ? spite * k : 0) + (cheb(e.x, e.y, boss?.x ?? 99, boss?.y ?? 99) <= 2 ? 1 : 0) + (prey && cheb(e.x, e.y, prey.x, prey.y) === 1 ? st.hunt : 0);
        if (!isRanged(p.k)) { s.pieces = s.pieces.filter(z => z !== e); p.x = q.x; p.y = q.y; if (threatened(s, p)) sc -= v * 0.35 * k * st.care; p.x = ox; p.y = oy; s.pieces.push(e); }
        acts.push([sc, { t: 'take', id: p.id, target: e.id }]);
      } else {
        const t = townAt(s, q.x, q.y);
        let sc = worth(q.x, q.y) + (near(ox, oy) - near(q.x, q.y)) * 0.6 * st.towns + (t && t.owner !== me ? (4.5 + (t.gift ? 1 : 0)) * st.towns : 0) + hanging;
        if (prey && p.k !== 'taisho') sc += (cheb(ox, oy, prey.x, prey.y) - cheb(q.x, q.y, prey.x, prey.y)) * 0.55 * st.hunt;
        p.x = q.x; p.y = q.y; if (threatened(s, p)) sc -= p.k === 'taisho' ? v * 0.8 : v * 0.35 * st.care; p.x = ox; p.y = oy;
        if (p.k === 'taisho') sc -= alarm ? -3 : 2.5;
        if (tn) sc -= 5;
        acts.push([sc, { t: 'move', id: p.id, x: q.x, y: q.y }]);
      }
    }
  }
  if (s.left > 0) for (const k of new Set(s.hands[me])) for (const q of dropSpots(s, me)) {
    const guard = boss && cheb(q.x, q.y, boss.x, boss.y) === 1 && k === 'yoroi' ? (alarm ? 6 : 1) : 0;
    const front = s.pieces.some(e => e.side !== me && cheb(e.x, e.y, q.x, q.y) <= 2) ? 0.7 : 0;
    acts.push([(1 + KINDS[k].value * 0.4 + front) * st.drops - near(q.x, q.y) * 0.25 + guard + (prey ? (4 - cheb(q.x, q.y, prey.x, prey.y)) * 0.12 * st.hunt : 0), { t: 'drop', k, x: q.x, y: q.y }]);
  }
  return acts;
}
/** Play an act as if it works, on a copy: used to look one move further ahead. */
function after(s: State, a: Act): State {
  const c = JSON.parse(JSON.stringify(s)) as State;
  if (a.t === 'drop') doDrop(c, a.k, a.x, a.y);
  else if (a.t === 'take') doTake(c, a.id, a.target, true);
  else { if (a.t === 'move') doMove(c, a.id, a.x, a.y); if (claimable(c, byId(c, a.id)!)) doClaim(c, a.id, true, a.t === 'move'); }
  return c;
}
/** One move for the side to play, or null to stop. Stronger rivals also plan the move after it. */
export function chooseAct(s: State, rand: Rand, o: Look = { hitPlayer: true }): Act | null {
  const skill = s.skills[s.cur], noise = o.noise ?? (1 - skill) * 5; let acts = rate(s, o);
  if (!acts.length) return null;
  if (skill >= 0.75 && s.cur !== 0 && s.left > 1) {
    acts = acts.sort((a, b) => b[0] - a[0]).slice(0, 7).map(([v, a]) => { const c = after(s, a); const next = c.over || c.left <= 0 ? 0 : Math.max(0, ...rate(c, { ...o, hitPlayer: o.hitPlayer && a.t !== 'take' }).map(x => x[0])); return [v + next * 0.6, a] as [number, Act]; });
  }
  let best = acts[0], bs = -Infinity;
  for (const a of acts) { const v = a[0] + rand() * (noise + 0.3); if (v > bs) { bs = v; best = a; } }
  return bs > 0 ? best[1] : null;
}

// The railway: real lines, real stops in order, real distances and fares. Everything else (the phone app, the machines,
// the stop bar, the ride) reads it from here, so adding a line is adding a row.
export interface Station { id: string; ja: string; en: string; no: string; km: number; /** minutes from the stop before */ min: number }
export interface Line { id: string; ja: string; en: string; color: string; op: string; stops: Station[]; /** what the signs call each direction, down the list and up it */ dirs: [Dir, Dir] }
/** `sign`: on the platform signs and in the app; `bound`: where these trains end. */
export interface Dir { sign: string; app: string; bound: string }
const s = (id: string, ja: string, en: string, no: string, km: number, min: number): Station => ({ id, ja, en, no, km, min });
export const MIDOSUJI: Line = {
  id: 'midosuji', ja: '御堂筋線', en: 'Midosuji Line', color: '#e5171f', op: 'osakametro',
  dirs: [{ sign: '天王寺・なかもず方面', app: 'なかもず方面', bound: 'nm' }, { sign: '梅田・新大阪方面', app: '新大阪方面', bound: 'so' }],
  stops: [s('so', '新大阪', 'Shin-Osaka', 'M13', 2.9, 0), s('nn', '西中島南方', 'Nishinakajima-Minamigata', 'M14', 3.6, 2), s('nk', '中津', 'Nakatsu', 'M15', 5.4, 3), s('um', '梅田', 'Umeda', 'M16', 6.4, 2),
    s('yo', '淀屋橋', 'Yodoyabashi', 'M17', 7.7, 2), s('hm', '本町', 'Hommachi', 'M18', 8.6, 2), s('ss', '心斎橋', 'Shinsaibashi', 'M19', 9.6, 2), s('nb', 'なんば', 'Namba', 'M20', 10.5, 2), s('dk', '大国町', 'Daikokucho', 'M21', 11.7, 2),
    s('dz', '動物園前', 'Dobutsuen-mae', 'M22', 12.9, 2), s('tn', '天王寺', 'Tennoji', 'M23', 13.9, 2), s('sw', '昭和町', 'Showacho', 'M24', 15.7, 3), s('nt', '西田辺', 'Nishitanabe', 'M25', 17, 2), s('ng', '長居', 'Nagai', 'M26', 18.3, 2),
    s('ab', 'あびこ', 'Abiko', 'M27', 19.5, 2), s('kt', '北花田', 'Kitahanada', 'M28', 21.4, 3), s('sk', '新金岡', 'Shinkanaoka', 'M29', 22.9, 2), s('nm', 'なかもず', 'Nakamozu', 'M30', 24.5, 3)],
};
/** Sanyō Shinkansen, Nozomi stops only: distances along the line, minutes from the published timetable (March 2026). */
export const SANYO: Line = {
  id: 'sanyo', ja: '山陽新幹線', en: 'Sanyō Shinkansen', color: '#2a5caa', op: 'jrwest',
  dirs: [{ sign: '山陽・九州方面', app: 'のぞみ 博多行き', bound: 'xf' }, { sign: '広島・新大阪方面', app: 'のぞみ 東京行き', bound: 'xo' }],
  stops: [s('xo', '新大阪', 'Shin-Osaka', '', 0, 0), s('xk', '新神戸', 'Shin-Kobe', '', 36.9, 12), s('xy', '岡山', 'Okayama', '', 180.3, 33), s('xh', '広島', 'Hiroshima', '', 341.6, 36), s('xr', '小倉', 'Kokura', '', 555.1, 52), s('xf', '博多', 'Hakata', '', 622.3, 15)],
};
/** Fukuoka City Subway Airport Line. */
export const KUKO: Line = {
  id: 'kuko', ja: '空港線', en: 'Airport Line', color: '#f08300', op: 'fukuoka',
  dirs: [{ sign: '福岡空港方面', app: '福岡空港方面', bound: 'k13' }, { sign: '天神・姪浜方面', app: '姪浜方面', bound: 'k1' }],
  stops: ([['姪浜', 'Meinohama', 0, 0], ['室見', 'Muromi', 1.5, 2], ['藤崎', 'Fujisaki', 2.3, 2], ['西新', 'Nishijin', 3.4, 2], ['唐人町', 'Tojinmachi', 4.6, 2], ['大濠公園', 'Ohorikoen', 5.4, 2], ['赤坂', 'Akasaka', 6.5, 2], ['天神', 'Tenjin', 7.3, 2], ['中洲川端', 'Nakasu-Kawabata', 8.1, 1], ['祇園', 'Gion', 9.1, 2], ['博多', 'Hakata', 9.8, 1], ['東比恵', 'Higashi-Hie', 11, 3], ['福岡空港', 'Fukuoka Airport', 13.1, 3]] as [string, string, number, number][])
    .map(([ja, en, km, min], i) => s(`k${i + 1}`, ja, en, `K${String(i + 1).padStart(2, '0')}`, km, min)),
};
export const LINES: Line[] = [MIDOSUJI, SANYO, KUKO];
/** Stations where you change by walking out of one set of gates and into another, and the walk in minutes. */
export const TRANSFERS: [string, string, number][] = [['so', 'xo', 10], ['xf', 'k11', 8]];
export const transferAt = (st: string): string | undefined => { const t = TRANSFERS.find(q => q[0] === st || q[1] === st); return t && (t[0] === st ? t[1] : t[0]); };
/** Which station a town's street stairs lead to, and how long the walk from the middle of the town is. */
export const TOWN_STATION: Record<string, { st: string; walk: number; ja: string }> = { dotonbori: { st: 'nb', walk: 5, ja: '道頓堀' }, shinsekai: { st: 'dz', walk: 5, ja: '新世界' }, nakasu: { st: 'k9', walk: 3, ja: '中洲・博多' } };
export const townAt = (st: string) => Object.keys(TOWN_STATION).find(t => TOWN_STATION[t].st === st);
export const lineOf = (st: string) => LINES.find(l => l.stops.some(q => q.id === st))!;
export const station = (id: string) => lineOf(id).stops.find(q => q.id === id)!;
export const at = (l: Line, id: string) => l.stops.findIndex(q => q.id === id);
/** Osaka Metro fares by distance (adult, 2026). */
const FARE: Record<string, [number, number][]> = { osakametro: [[3, 190], [7, 240], [13, 290], [19, 340], [Infinity, 390]], fukuoka: [[3, 210], [7, 260], [11, 300], [Infinity, 340]] };
/** A reserved Nozomi seat, fare and express charge together (ordinary season). Only the towns that exist are sold. */
export const NOZOMI_YEN = 16020;
export function fare(a: string, b: string): number {
  if (a === b) return 0;
  const l = lineOf(a); if (l.op === 'jrwest') return NOZOMI_YEN; const km = Math.abs(station(a).km - station(b).km); return FARE[l.op].find(([to]) => km <= to + 1e-9)![1];
}
/** 0: down the list of stops, 1: up it. */
export const dirTo = (l: Line, from: string, to: string): 0 | 1 => at(l, to) > at(l, from) ? 0 : 1;
export function nextStop(l: Line, from: string, dir: 0 | 1): Station | null { return at(l, from) === at(l, l.dirs[dir].bound) ? null : l.stops[at(l, from) + (dir ? -1 : 1)] ?? null; }
export interface Route { line: Line; from: string; to: string; dir: 0 | 1; stops: Station[]; ride: number; walk: number; total: number; fare: number; /** every train of the trip in order (one, unless you change) */ legs?: Route[] }
/** One train from stop to stop on the same line. */
export function leg(from: string, to: string): Route {
  const line = lineOf(from), i = at(line, from), j = at(line, to), dir = dirTo(line, from, to), stops = i < j ? line.stops.slice(i, j + 1) : line.stops.slice(j, i + 1).reverse();
  const ride = line.stops.slice(Math.min(i, j) + 1, Math.max(i, j) + 1).reduce((n, q) => n + q.min, 0); return { line, from, to, dir, stops, ride, walk: 0, total: ride, fare: fare(from, to) };
}
/** How to get from one place to another, changing trains where lines meet. */
export function routes(fromTown: string, toTown: string): Route[] {
  const A = TOWN_STATION[fromTown], B = TOWN_STATION[toTown]; if (!A || !B || A.st === B.st) return [];
  const goal = lineOf(B.st), found: { st: string; legs: Route[]; walk: number; seen: string[] }[] = [{ st: A.st, legs: [], walk: 0, seen: [lineOf(A.st).id] }];
  while (found.length) {
    const p = found.shift()!, l = lineOf(p.st);
    if (l.id === goal.id) { const legs = p.st === B.st ? p.legs : [...p.legs, leg(p.st, B.st)], sum = (k: 'ride' | 'fare') => legs.reduce((n, q) => n + q[k], 0), walk = A.walk + B.walk + p.walk; return [{ ...legs[0], to: legs.length > 1 ? legs[0].to : B.st, ride: sum('ride'), walk, total: walk + sum('ride') + 2 * legs.length, fare: sum('fare'), legs }]; }
    for (const [a, b, w] of TRANSFERS) for (const [x, y] of [[a, b], [b, a]]) if (at(l, x) >= 0 && !p.seen.includes(lineOf(y).id)) found.push({ st: y, legs: p.st === x ? p.legs : [...p.legs, leg(p.st, x)], walk: p.walk + w, seen: [...p.seen, lineOf(y).id] });
  }
  return [];
}
/** Prices on the machine: every fare you can buy from here. */
export const faresFrom = (st: string) => [...new Set(lineOf(st).stops.map(q => fare(st, q.id)).filter(Boolean))].sort((a, b) => a - b);

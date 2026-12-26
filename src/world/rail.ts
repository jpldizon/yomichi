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
export const LINES: Line[] = [MIDOSUJI];
/** Which station a town's street stairs lead to, and how long the walk from the middle of the town is. */
export const TOWN_STATION: Record<string, { st: string; walk: number; ja: string }> = { dotonbori: { st: 'nb', walk: 5, ja: '道頓堀' }, shinsekai: { st: 'dz', walk: 5, ja: '新世界' } };
export const townAt = (st: string) => Object.keys(TOWN_STATION).find(t => TOWN_STATION[t].st === st);
export const lineOf = (st: string) => LINES.find(l => l.stops.some(q => q.id === st))!;
export const station = (id: string) => lineOf(id).stops.find(q => q.id === id)!;
export const at = (l: Line, id: string) => l.stops.findIndex(q => q.id === id);
/** Osaka Metro fares by distance (adult, 2026). */
const FARE: Record<string, [number, number][]> = { osakametro: [[3, 190], [7, 240], [13, 290], [19, 340], [Infinity, 390]] };
export function fare(a: string, b: string): number {
  if (a === b) return 0;
  const l = lineOf(a), km = Math.abs(station(a).km - station(b).km); return FARE[l.op].find(([to]) => km <= to + 1e-9)![1];
}
/** 0: down the list of stops, 1: up it. */
export const dirTo = (l: Line, from: string, to: string): 0 | 1 => at(l, to) > at(l, from) ? 0 : 1;
export function nextStop(l: Line, from: string, dir: 0 | 1): Station | null { return at(l, from) === at(l, l.dirs[dir].bound) ? null : l.stops[at(l, from) + (dir ? -1 : 1)] ?? null; }
export interface Route { line: Line; from: string; to: string; dir: 0 | 1; stops: Station[]; ride: number; walk: number; total: number; fare: number }
/** How to get from one place to another. (With one line there is one way; more lines will give more.) */
export function routes(fromTown: string, toTown: string): Route[] {
  const A = TOWN_STATION[fromTown], B = TOWN_STATION[toTown]; if (!A || !B || A.st === B.st) return [];
  return LINES.filter(l => at(l, A.st) >= 0 && at(l, B.st) >= 0).map(line => {
    const i = at(line, A.st), j = at(line, B.st), dir = dirTo(line, A.st, B.st), stops = i < j ? line.stops.slice(i, j + 1) : line.stops.slice(j, i + 1).reverse();
    const ride = line.stops.slice(Math.min(i, j) + 1, Math.max(i, j) + 1).reduce((n, q) => n + q.min, 0), walk = A.walk + B.walk;
    return { line, from: A.st, to: B.st, dir, stops, ride, walk, total: walk + ride + 2, fare: fare(A.st, B.st) };
  }).sort((a, b) => a.total - b.total);
}
/** Prices on the machine: every fare you can buy from here. */
export const faresFrom = (st: string) => [...new Set(lineOf(st).stops.map(q => fare(st, q.id)).filter(Boolean))].sort((a, b) => a - b);

// What people say in shops: the real exchanges you have when you order, pay or try something on. The Japanese is in
// content/shopTalk.json (language review, 25 Dec 2026). The staff phrase their
// questions differently from visit to visit, and you answer however you like.
import DATA from '../content/shopTalk.json';

export interface Said { ja: string; en: string; /** said in these pieces, when the whole has too many versions to record */ parts?: string[] }
export interface Reply extends Said { means: string }
export type TalkId = 'ramen' | 'konbini' | 'kushi' | 'udon' | 'teishoku' | 'sweets' | 'boutique' | 'standing' | 'shogi' | 'arcade' | 'coffee' | 'yatai' | 'hakata' | 'market' | 'nightramen' | 'dolls' | 'motsunabe';
const LINES = DATA.lines as Record<string, Said>;
const REPLIES = DATA.replies as unknown as Record<string, Reply[]>;
type Skewers = { items: Reply[]; counters: { n: number; ja: string; en: string }[] };
const SKEWERS = DATA.replies as unknown as Record<'T4' | 'S4', Skewers>;
export const lineOf = (id: string) => LINES[id];

/** What each answer adds to your order. */
const WANT: Record<string, Record<string, string>> = {
  R2: { firm: 'firm noodles', normal: 'normal noodles', soft: 'soft noodles' }, R3: { yes: 'garlic', little: 'a little garlic', none: 'no garlic' }, R4: { strong: 'strong flavor', normal: 'normal flavor', light: 'light flavor' }, R6: { yes: 'extra noodles' },
  K1: { yes: 'bento, heated', no: 'bento, not heated' }, K2: { yes: 'bag', no: 'no bag' }, K3: { one: '1 pair of chopsticks', two: '2 pairs of chopsticks', none: 'no chopsticks' }, K5: { cash: 'cash', card: 'card', ic: 'transit card' }, K6: { yes: 'receipt', no: 'no receipt' },
  T2: { beer: 'draft beer', oolong: 'oolong tea', water: 'water' }, U1: { hot: 'hot udon', cold: 'cold udon' }, U2: { regular: 'regular', large: 'large' }, U3: { yes: 'shrimp tempura' },
  H2: { yakizakana: 'grilled fish set', karaage: 'fried chicken set', shogayaki: 'ginger pork set', higawari: 'daily special' }, H3: { large: 'large rice', normal: 'regular rice' }, H4: { yes: 'more miso soup' },
  F1: { in: 'eat in', takeaway: 'takeaway' }, F3: { one: '1 dango', two: '2 dango', three: '3 dango' }, F2: { matcha: 'matcha', hojicha: 'roasted green tea' },
  G1: { jacket: 'jacket' }, G2: { M: 'size M', L: 'size L' }, G5: { black: 'black' }, G6: { gift: 'gift wrapped' },
  S3: { oolong: 'oolong tea', cola: 'cola', hiyashiame: 'hiyashiame (sweet ginger drink)', water: 'water' }, S7: { yes: 'red ginger skewer' },
  J2: { hour: '1 hour', day: 'all day', watch: 'watching' }, J4: { hot: 'hot tea', cold: 'cold tea' },
  A2: { thousand: '¥1,000 in coins', five: '¥1,000 in coins, ¥4,000 back' }, A7r: { keyring: 'key ring', plush: 'stuffed toy', snack: 'sweets' }, A8r: { yes: 'bag', no: 'no bag' },
  YT2: { oolong: 'oolong tea', cola: 'cola', orange: 'orange juice', hottea: 'hot tea' }, YT3: { yakiramen: 'fried ramen', mentai: 'mentaiko omelette' }, YT4: { point: 'daikon and gyoza-maki', daikon: 'daikon and egg', suji: 'beef tendon and fried tofu' }, YT7: { yes: '2 yakitori' },
  HR2: { barikata: 'extra firm', kata: 'firm', futsu: 'regular', yawa: 'soft', harigane: 'wire-hard' }, HR5p: { kaedama: 'extra noodles' },
  MC1p: { ramen: 'ramen', firm: 'ramen, firm', meat: 'ramen with extra pork', negi: 'ramen, extra green onions' }, MC4p: { kaedama: 'extra noodles', kaedamaf: 'extra noodles, firm' },
  NRF1: { light: 'light flavor', normal: 'regular flavor', strong: 'strong flavor' }, NRF2: { light: 'light', normal: 'regular richness', rich: 'rich', extra: 'extra rich' }, NRF3: { none: 'no garlic', little: 'a little garlic', normal: 'garlic', extra: 'extra garlic' }, NRF4: { none: 'no green onions', normal: 'green onions', extra: 'extra green onions' }, NRF5: { barikata: 'extra firm', kata: 'firm', futsu: 'regular noodles', yawa: 'soft' }, NR3: { nogarlic: 'change: no garlic', kata: 'change: firm' },
  HD2: { rikishi: 'sumo wrestler', maiko: 'maiko', kuroda: 'Kuroda samurai', daruma: 'daruma' }, HD1p: { buy: 'maiko doll' }, HD9: { take: 'take home', post: 'send home', abroad: 'send overseas' },
  MN4: { oolong: 'oolong tea', ginger: 'ginger ale', orange: 'orange juice', hottea: 'hot tea' }, MN5: { shoyu: 'soy sauce', miso: 'miso', shio: 'salt' }, MN9: { champon: 'champon noodles', zosui: 'rice porridge' },
  C1: { counter: 'counter', table: 'table', window: 'window seat' }, C2: { coffee: 'coffee', tea: 'tea', juice: 'mixed juice' }, C3: { hot: 'hot', iced: 'iced' }, C4: { both: 'milk and sugar', milk: 'milk', sugar: 'sugar', none: 'no milk or sugar' }, C5m: { yes: 'morning set' }, C5t: { butter: 'butter', jam: 'jam' }, C6: { cheese: 'cheesecake', chocolate: 'chocolate cake' },
};
type R = () => number;
const pick = <T,>(xs: T[], r: R) => xs[Math.floor(r() * xs.length)];
const mix = <T,>(xs: T[], r: R) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** What a bento and a drink come to (each has recorded voices: tools/build_shop_audio.py). */
export const PRICES = ['486', '540', '648', '712', '756', '864', '918', '972', '1080', '1188', '1296', '1350'];
const YEN: Partial<Record<TalkId, string[]>> = { standing: ['700', '850', '980', '1100', '1250'], coffee: ['500', '600', '650', '750', '900'], yatai: ['1500', '1800', '2100', '2400'], market: ['650', '800', '850', '1000'], nightramen: ['950', '1050', '1200'], dolls: ['2500', '3000', '3500'], motsunabe: ['4200', '4800', '5400'] };

/** A visit to the counter. Every answer is a real one: the conversation follows whatever you say. Send back the `means` of
 *  the reply that was given. `order` fills up as you go. */
export interface Step { say: Said | null; replies: Reply[]; /** every reply that would fit, shown or not (for speaking) */ any: Reply[]; order?: (means: string) => string; /** a paper slip you fill in: one choice in each row; send back the choices joined with | */ form?: { title: Said; note: Said; rows: { label: Said; opts: Reply[] }[] } }
/** `n`: how many times you've ordered here before; `morning`: before eleven (the coffee house serves its morning set). */
export function* visit(id: TalkId, r: R = Math.random, bowl = 'miso', n = 0, morning = false): Generator<Step, void, string> {
  const line = (...ids: string[]): Said => LINES[pick(ids, r)];
  const ask = (q: string, say: Said | null, hide: string[] = []): Step => { const any = REPLIES[q].filter(o => !hide.includes(o.means)); return { say, any, replies: any.length > 4 ? mix(any, r).slice(0, 4) : any, order: m => WANT[q]?.[m] ?? '' }; };
  const tell = (say: Said): Step => ({ say, replies: [], any: [] });
  const yen = pick(YEN[id] ?? PRICES, r), put = (s: Said): Said => ({ ja: s.ja.replace('{円}', yen), en: s.en.replace('{円}', yen) });
  const sum = (s: Said, y: number | string): Said => ({ ja: s.ja.replace('{円}', String(y)), en: s.en.replace('{円}', String(y)) });
  // three ways to order two kinds of skewer, with different counts
  const skewers = (q: 'T4' | 'S4', say: Said): Step => {
    const it = mix(SKEWERS[q].items, r), cap = (s: string) => s.replace(/^./, c => c.toUpperCase());
    const pairs = [0, 1, 2].map(k => { const [a, b] = [it[k * 2 % it.length], it[(k * 2 + 1) % it.length]], [x, m] = mix(SKEWERS[q].counters, r); return { ja: `${a.ja}を${x.ja}と、${b.ja}を${m.ja}ください。`, en: cap(`${x.en} ${a.en} and ${m.en} ${b.en}, please.`), means: `${x.en} ${a.en}, ${m.en} ${b.en}` }; });
    return { say, replies: pairs, any: pairs, order: m => m };
  };
  if (id === 'ramen') {
    yield tell(line('R1a', 'R1b')); yield ask('R2', line('R2', 'R2b')); yield ask('R3', line('R3', 'R3b')); yield ask('R4', LINES.R4);
    yield ask('R5', LINES[`R5-${bowl}`]); if (bowl === 'tonkotsu') { if ((yield ask('R6', LINES.R6)) === 'yes') yield tell(LINES.X13); } yield ask('R7', null); yield tell(LINES.R7r);
  } else if (id === 'konbini') {
    yield ask('K1', line('K1', 'K1b')); yield ask('K2', line('K2', 'K2b')); yield ask('K3', line('K3', 'K3b')); if (r() < 0.6) yield ask('K4', LINES.K4);
    const pay = yield ask('K5', put(line('K5', 'K5b')));
    if (pay === 'cash') yield tell(put(LINES.X12c)); else yield ask('X12', LINES[pay === 'card' ? 'X12k' : 'X12i']);
    yield ask('K6', LINES.K6); yield tell(LINES.K7);
  } else if (id === 'kushi') {
    if ((yield ask('T1', LINES.T1)) === 'two') yield ask('X10', LINES.X10);
    yield ask('T2', LINES.T2); yield ask('T3', LINES.T3);
    yield skewers('T4', LINES.T4); yield ask('T5', LINES.T5); yield ask('T6', null); yield tell(LINES.T6r);
  } else if (id === 'udon') {
    const t = yield ask('U1', LINES.U1); yield ask('U2', line('U2', 'U2b')); yield ask('U3', LINES.U3); yield ask('U4', LINES.U4); yield ask('U5', LINES[t === 'cold' ? 'U5-cold' : 'U5']); yield ask('R7', null); yield tell(LINES.R7r);
  } else if (id === 'teishoku') {
    if ((yield ask('H2', LINES.H2)) === 'wait') { yield tell(LINES.X9); yield ask('H2', LINES.H2, ['wait']); }
    yield ask('H3', LINES.H3); yield ask('H4', LINES.H4); yield ask('R7', null); yield tell(LINES.K7);
  } else if (id === 'sweets') {
    const here = (yield ask('F1', LINES.F1)) === 'in'; yield ask('F3', LINES.F3);
    if (here) { yield ask('F2', LINES.F2); yield ask('F4', LINES.F4); } else yield tell(LINES.X11);
    yield tell(LINES.K7);
  } else if (id === 'standing') {                       // S
    if (n === 0) yield ask('S0', LINES.S0);
    const alone = (yield ask('S1', LINES[n ? 'S1b' : 'S1'])) === 'one' || (yield ask('S1x', LINES.S1x)) === 'alone';
    yield tell(LINES[alone ? 'S2' : 'S2m']);
    if ((yield ask('S3', line('S3', 'S3b'))) === 'hiyashiame') yield tell(LINES.S3h);
    yield skewers('S4', line('S4', 'S4b'));      // same pair-builder as T4, with REPLIES.S4
    yield ask('S5', line('S5', 'S5b'));
    const dip = n ? 'S6b' : 'S6'; if ((yield ask(dip, LINES[dip])) === 'more') yield tell(LINES.S6k);
    if ((yield ask('S7', line('S7', 'S7b'))) === 'yes') yield tell(LINES.S7y);
    yield ask('S8p', null);
    if ((yield ask('S8', put(line('S8', 'S8b')))) === 'card') yield ask('S8c', LINES.S8c);
    yield ask('S9p', null); yield tell(line('S9', 'S9b'));
  } else if (id === 'shogi') {                   // J
    if (n === 0) yield tell(LINES[(yield ask('J1', LINES.J1)) === 'first' ? 'J1y' : 'J1n']);
    const seat = yield ask('J2', LINES[n ? 'J2b' : 'J2']);
    if (seat === 'watch') yield tell(LINES.J2v);
    else yield tell(LINES[(yield ask('J3', LINES[seat === 'hour' ? 'J3h' : 'J3d'])) === 'big' ? 'J3k' : 'J3t']);
    const tea = yield ask('J4', line('J4', 'J4b')); yield tell(LINES[tea === 'hot' ? 'J4h' : tea === 'cold' ? 'J4c' : 'J4n']);
    if (seat !== 'watch') {
      const lv = yield ask('J5', LINES[n ? 'J5b' : 'J5']);
      if ((yield ask('J6', LINES[lv === 'beginner' ? 'J6a' : lv === 'some' ? 'J6b' : 'J6c'])) === 'wait') yield tell(LINES.J6w);
      else { yield tell(LINES.J6y); yield ask('J6p', null); yield tell(LINES[(yield ask('J7', LINES.J7)) === 'won' ? 'J7w' : 'J7r']); }
    }
    yield ask('J8p', null); yield tell(line('J8r', 'J8rb'));
  } else if (id === 'arcade') {                  // A
    if ((yield ask('A1', line('A1', 'A1b'), n ? [] : ['recommend'])) === 'recommend') { if ((yield ask('A5', LINES.A4e)) === 'two') yield tell(LINES.A5t); }
    else {
      yield tell(LINES[(yield ask('A2', line('A2', 'A2b'))) === 'five' ? 'A2f' : 'A2r']);
      let g = yield ask('A3', line('A3', 'A3b'));
      if (g !== 'easy' && (n === 0 || r() < 0.5)) { if ((yield ask('A4x', LINES.A4x)) === 'when') yield tell(LINES.A4w); g = yield ask('A3', LINES.A3, [g]); }
      if ((yield ask('A5', LINES[g === 'easy' ? 'A4e' : 'A5'])) === 'two') yield tell(LINES.A5t);
    }
    if ((yield ask('A6', null)) === 'trouble') { yield tell(LINES.A6s); yield ask('A6', null, ['trouble']); }
    yield tell(LINES.A6p); yield ask('A7', LINES.A7);
    if ((yield ask('A7r', LINES.A7r)) === 'save') yield tell(LINES.A8s); else yield ask('A8r', LINES.A8r);
    yield ask('A9p', null); yield tell(line('A9r', 'A9rb'));
  } else if (id === 'coffee') {                  // C
    yield tell(LINES[(yield ask('C1', line('C1', 'C1b'))) === 'window' ? 'C1w' : 'C1r']);
    let d = yield ask('C2', line('C2', 'C2b')); if (d === 'recommend') { yield tell(LINES.C2s); d = yield ask('C2', LINES.C2, ['recommend']); }
    if (d !== 'juice') { yield ask('C3', line('C3', 'C3b')); yield ask('C4', LINES.C4); }
    if (morning) { if ((yield ask('C5m', LINES.C5m)) === 'yes') yield ask('C5t', LINES.C5t); } else yield ask('C6', LINES.C6);
    yield tell(LINES.C6n); yield ask('C7', LINES.C7);
    if (n === 0) { const q = yield ask('C8p', null); yield tell(LINES[q === 'song' ? 'C8a' : q === 'sound' ? 'C8b' : 'C8c']); }
    else yield tell(LINES[(yield ask('C8q', LINES.C8q)) === 'down' ? 'C8d' : 'C8g']);
    yield ask('C9p', null); if ((yield ask('C9', put(LINES.C9))) === 'card') yield ask('C9c', LINES.C9c);
    yield tell(LINES.C9t); yield ask('C10p', null); yield tell(line('C10', 'C10b'));
  } else if (id === 'yatai') {                   // YT
    yield ask('YT1', LINES[n ? 'YT1b' : 'YT1']);
    yield tell(LINES[(yield ask('YT2', line('YT2', 'YT2b'))) === 'hottea' ? 'YT2h' : 'YT2r']);
    let f = yield ask('YT3', LINES[n ? 'YT3b' : 'YT3']); if (f === 'recommend') f = yield ask('YT3', LINES.YT3r, ['recommend']);
    if (f === 'oden' && (yield ask('YT4', LINES.YT4)) === 'point') yield tell(LINES.YT4k);
    if (n === 0) yield tell(LINES[(yield ask('YT5', LINES.YT5)).startsWith('abroad') ? 'YT5a' : 'YT5j']);
    else { yield ask('YT5b', LINES.YT5b); yield tell(LINES.YT5c); }
    yield ask('YT6', LINES[f === 'oden' ? 'YT6o' : f === 'yakiramen' ? 'YT6y' : 'YT6m']);
    if ((yield ask('YT7', line('YT7', 'YT7b'))) === 'yes') yield tell(LINES.YT7y);
    if (r() < 0.5) yield ask('YT8', LINES.YT8);
    yield ask('YT9p', null); if ((yield ask('YT9', put(line('YT9', 'YT9b')))) === 'card') yield ask('YT9c', LINES.YT9c);
    yield tell(LINES.YT9t); yield ask('YT10p', null); yield tell(line('YT10', 'YT10b'));
  } else if (id === 'hakata') {                  // HR
    yield tell(line('HR1', 'HR1b')); yield ask('HR2', line('HR2', 'HR2b')); yield tell(LINES.HR2r);
    if (n === 0) yield tell(LINES.HR4);
    yield ask('HR3', line('HR3', 'HR3b'));
    if ((yield ask('HR5p', null)) === 'kaedama') {
      yield ask('HR6', LINES.HR6); if ((yield ask('HR6m', LINES.HR6m)) === 'bill') yield tell(LINES.HR6b);
      yield tell(LINES.HR6r); yield tell(LINES[(yield ask('HR7', LINES.HR7)) === 'thin' ? 'HR7t' : 'HR7o']); yield ask('HR8p', null);
    }
    yield tell(line('HR9', 'HR9b'));
  } else if (id === 'market') {                  // MC
    const o = yield ask('MC1p', null); yield tell(LINES[{ ramen: 'MC1a', firm: 'MC1f', meat: 'MC1m', negi: 'MC1n' }[o]!]);
    if ((yield ask('MC2', LINES[n ? 'MC2b' : 'MC2'])) === 'water') yield tell(LINES.MC2w);
    yield ask('MC3', line('MC3', 'MC3b'));
    const k = yield ask('MC4p', null); if (k === 'kaedama') yield ask('MC4q', LINES.MC4q); if (k !== 'done') yield tell(LINES.MC4r);
    yield ask('MC5', line('MC5', 'MC5b')); yield tell(LINES.MC5r); yield ask('MC6p', null);
    const ate = (o === 'meat' ? 'meat' : 'ramen') + (k === 'done' ? '' : 'k'), not = ['ramen', 'ramenk', 'meat', 'meatk'].filter(x => x !== ate);      // only what you really ate
    if ((yield ask('MC6', LINES.MC6, not)) === 'again') yield ask('MC6', LINES.MC6x, [...not, 'again']);
    yield tell(LINES[(yield ask('MC7', sum(line('MC7', 'MC7b'), 650 + (o === 'meat' ? 200 : 0) + (k === 'done' ? 0 : 150)))) === 'big' ? 'MC7k' : 'MC7t']);
    yield ask('MC8p', null); yield tell(line('MC8', 'MC8b'));
  } else if (id === 'nightramen') {              // NR
    if ((yield ask('NR1', line('NR1', 'NR1b'))) === 'how') yield tell(LINES.NR1h);
    const slip = (yield { say: null, replies: [], any: [], form: { title: LINES.NRF, note: LINES.NRF0, rows: ['NRF1', 'NRF2', 'NRF3', 'NRF4', 'NRF5'].map(q => ({ label: LINES[q], opts: REPLIES[q] })) }, order: m => m.split('|').map((x, i) => WANT[`NRF${i + 1}`][x]).join(', ') }).split('|');
    yield ask('NR2p', null); yield tell(LINES.NR2);
    const row = (i: number) => REPLIES[`NRF${i + 1}`].find(o => o.means === slip[i])!;
    yield tell(['味', '脂', '蒜', '葱', '麺'].reduce((s, h, i) => ({ ja: s.ja.replace(`{${h}}`, row(i).ja), en: s.en.replace(`{${h}}`, row(i).en), parts: [...(s.parts ?? []), readBack(i, row(i).ja)] }), LINES.NR2t as Said));
    const c = yield ask('NR3', line('NR3', 'NR3b'), [...(slip[2] === 'none' ? ['nogarlic'] : []), ...(slip[4] === 'kata' ? ['kata'] : [])]);
    if (c !== 'yes') yield tell(LINES[c === 'kata' ? 'NR3k' : 'NR3g']);
    yield ask('NR4', line('NR4', 'NR4b')); yield tell(LINES[(yield ask('NR5', line('NR5', 'NR5b'))) === 'strong' ? 'NR5s' : 'NR5y']);
    yield ask('NR6p', null); if ((yield ask('NR6', put(LINES.NR6))) === 'card') { yield ask('NR6c', LINES.NR6c); yield tell(LINES.NR6t); } else yield tell(LINES.NR6m);
    yield ask('NR7p', null); yield tell(line('NR7', 'NR7b'));
  } else if (id === 'dolls') {                   // HD
    let w = yield ask('HD1', LINES[n ? 'HD1b' : 'HD1']); if (w === 'howlong') w = yield ask('HD1', LINES.HD1t, ['howlong']);
    const paint = w === 'paint';
    if (!paint) {
      yield tell(LINES.HD1l); yield tell(LINES.HD1m);
      if ((yield ask('HD1q', LINES.HD1q)) === 'none' || (yield ask('HD1p', LINES.HD1p)) === 'think') { yield tell(LINES.HD1z); return; }
    } else {
      if ((yield ask('HD2', LINES[n ? 'HD2b' : 'HD2'], ['daruma'])) === 'easy') yield ask('HD2', LINES.HD2e, ['easy']);
      yield ask('HD3', LINES.HD3); if ((yield ask('HD4', LINES.HD4)) === 'brush') yield tell(LINES.HD4b);
      yield ask('HD5', LINES.HD5); yield tell(LINES.HD5r);
      if ((yield ask('HD6', LINES.HD6)) === 'shake') yield tell(LINES.HD6s);
      yield ask('HD7', line('HD7', 'HD7b')); if ((yield ask('HD8', LINES.HD8)) === 'look') yield tell(LINES.HD8l);
    }
    const s = yield ask('HD9', LINES.HD9); yield tell(LINES[s === 'abroad' ? 'HD9a' : 'HD9w']); if (s !== 'take') yield tell(LINES.HD9s);
    if ((yield ask('HD10', paint ? put(LINES.HD10) : LINES.HD10b)) === 'card') yield ask('HD10c', LINES.HD10c); else yield tell(LINES.HD10t);
    yield ask('HD11p', null, paint ? [] : ['fun']); yield tell(line('HD11', 'HD11b'));
  } else if (id === 'motsunabe') {               // MN
    const booked = (yield ask('MN1', line('MN1', 'MN1b'))) === 'yes', party = yield ask('MN2', LINES[booked ? 'MN1y' : 'MN1n']);
    if ((yield ask('MN3', LINES.MN3)) === 'where') yield tell(LINES.MN3k);
    yield ask('MN4', LINES.MN4);
    if ((yield ask('MN5', line('MN5', 'MN5b'))) === 'recommend') yield ask('MN5', LINES.MN5r, ['recommend']);
    if (party === 'three') yield tell(LINES.MN6t);
    else if (party === 'two') yield tell(LINES.MN6d);
    else {
      let p = yield ask('MN6', LINES.MN6); if (p === 'alone') p = yield ask('MN6', LINES.MN6h, ['alone']);
      yield tell(LINES[p === 'half' ? 'MN6s' : 'MN6d']);
    }
    if ((yield ask('MN7', LINES.MN7)) === 'long') yield tell(LINES.MN7w);
    yield ask('MN8', line('MN8', 'MN8b'));
    const e = yield ask('MN9', line('MN9', 'MN9b')); yield tell(LINES[e === 'champon' ? 'MN9c' : e === 'zosui' ? 'MN9z' : 'MN9n']);
    yield ask('MN10p', null); if ((yield ask('MN10', put(LINES.MN10))) === 'card') yield ask('MN10c', LINES.MN10c); else yield tell(LINES.MN10t);
    yield ask('MN11p', null); yield tell(line('MN11', 'MN11b'));
  } else {
    if ((yield ask('G1', LINES.G1)) === 'looking') { yield tell(LINES.X1); return; }
    if ((yield ask('G2', LINES.G2)) === 'unsure') yield tell(LINES.X2);
    if ((yield ask('G5', LINES.G5)) === 'black') yield tell(LINES.X3);
    if ((yield ask('G3', LINES.G3)) === 'try') for (let n = 0; n < 3; n++) {
      const fit = yield ask('G4', LINES.G4, n === 2 ? ['big', 'small'] : []); if (fit === 'buy') break; yield tell(LINES[fit === 'big' ? 'X7' : 'X8']);
    } else if ((yield ask('X4', LINES.X4)) === 'leave') { yield tell(LINES.X6); return; }
    yield ask('G6', LINES.G6); yield tell(LINES.K7);
  }
}
/** The bowls a ticket machine sells that the kitchen then calls out. */
export const BOWLS = [{ id: 'shoyu', ja: '醤油{しょうゆ}ラーメン' }, { id: 'miso', ja: '味噌{みそ}ラーメン' }, { id: 'shio', ja: '塩{しお}ラーメン' }, { id: 'tonkotsu', ja: 'とんこつラーメン' }];

/** What a customer says when you tap them. */
const SMALLTALK: Record<string, string | string[]> = {
  salaryman: 'P1', cardigan: 'P2', builder: 'P3', student: 'P4', silver: 'P5', taxi: 'P6', trench: 'P7', grandpa: 'P8', musician: 'P9', driver: 'P10', reader: 'P11', nurse: 'P12',
  denim: 'Q1', glasses: 'Q2', grandma: 'Q3', courier: 'Q4', mother: 'Q5', workman: 'Q6', lilac: 'Q7', kimono: 'Q8', scarf: 'Q9', shirt: 'Q10', father: 'Q11', bomber: 'Q12',
  ...Object.fromEntries(Object.entries({ flatcap: 'SP1', painter: 'SP2', porter: 'SP3', master: 'JP1', schoolboy: 'JP2', dispatcher: 'JP3', bob: 'AP1', angler: 'AP2', hoodie: 'AP3', beret: 'CP1', novelist: 'CP2', bookworm: 'CP3', otsukare: 'YP1', ryoshi: 'YP2', mama: 'YP3', yamakasa: 'HP1', courier2: 'HP2', obaa: 'HP3', seri: 'MP1', crane: 'MP2', diva: 'NP1', critic: 'NP2', brazil: 'DP1', collector: 'DP2', sumo: 'LP1', trumpet: 'LP2', happy: 'LP3' }).map(([k, p]) => [k, ['a', 'b', 'c'].map(x => p + x)])),
};
SMALLTALK.master2 = ['HD1m', 'HD6s'];
/** Lines said by someone other than the person at the counter: the old doll master, while his apprentice serves you. */
export const saidBy = (s: Said): string | undefined => ['HD1m', 'HD6', 'HD6s', 'HD7'].some(k => LINES[k] === s) ? 'vv-benizakura' : undefined;
/** Everything a customer has to say, one line per tap. */
export const smallTalk = (who: string): Said[] => [SMALLTALK[who] ?? []].flat().map(id => LINES[id]);

/** What you hear as you walk in, and as you leave (3: after ordering, 2: without). Each shop talks like that kind of shop in that town. */
/** One item of the order slip, read back. */
export const readBack = (i: number, ja: string) => `${['味{あじ}', 'こってり度{ど}', 'にんにく', 'ねぎ', '麺{めん}'][i]}は${ja}${i === 4 ? '。' : '、'}`;
const DOOR: Record<TalkId, string> = { ramen: 'RE', konbini: 'KE', kushi: 'TE', udon: 'UE', teishoku: 'HE', sweets: 'FE', boutique: 'GE', standing: 'SE', shogi: 'JE', arcade: 'AE', coffee: 'CE', yatai: 'YTE', hakata: 'HRE', market: 'MCE', nightramen: 'NRE', dolls: 'HDE', motsunabe: 'MNE' };
export function doorLine(id: TalkId, n: number, r: R = Math.random): Said { return LINES[DOOR[id] + (n === 0 ? '1a' : id === 'coffee' ? (n > 3 ? '1b' : '1c') : pick(['1b', '1c'], r))]; }
export const partingLine = (id: TalkId, served: boolean): Said => LINES[DOOR[id] + (served ? '3' : '2')];

const KEY = 'yomichi.shopTalk';
const done = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } };
/** Finished visits. After the first, you hear the question before you can read it. */
export const visitsDone = (id: TalkId) => done()[id] ?? 0;
export function addVisit(id: TalkId) { const d = done(); d[id] = (d[id] ?? 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } }

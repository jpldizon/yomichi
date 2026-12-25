// What people say in shops: the real exchanges you have when you order, pay or try something on. The Japanese is in
// content/shopTalk.json (language review, 25 Dec 2026). The staff phrase their
// questions differently from visit to visit, and you answer however you like.
import DATA from '../content/shopTalk.json';

export interface Said { ja: string; en: string }
export interface Reply extends Said { means: string }
export type TalkId = 'ramen' | 'konbini' | 'kushi' | 'udon' | 'teishoku' | 'sweets' | 'boutique' | 'standing' | 'shogi' | 'arcade' | 'coffee';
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
  C1: { counter: 'counter', table: 'table', window: 'window seat' }, C2: { coffee: 'coffee', tea: 'tea', juice: 'mixed juice' }, C3: { hot: 'hot', iced: 'iced' }, C4: { both: 'milk and sugar', milk: 'milk', sugar: 'sugar', none: 'no milk or sugar' }, C5m: { yes: 'morning set' }, C5t: { butter: 'butter', jam: 'jam' }, C6: { cheese: 'cheesecake', chocolate: 'chocolate cake' },
};
type R = () => number;
const pick = <T,>(xs: T[], r: R) => xs[Math.floor(r() * xs.length)];
const mix = <T,>(xs: T[], r: R) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** What a bento and a drink come to (each has recorded voices: tools/build_shop_audio.py). */
export const PRICES = ['486', '540', '648', '712', '756', '864', '918', '972', '1080', '1188', '1296', '1350'];
const YEN: Partial<Record<TalkId, string[]>> = { standing: ['700', '850', '980', '1100', '1250'], coffee: ['500', '600', '650', '750', '900'] };

/** A visit to the counter. Every answer is a real one: the conversation follows whatever you say. Send back the `means` of
 *  the reply that was given. `order` fills up as you go. */
export interface Step { say: Said | null; replies: Reply[]; /** every reply that would fit, shown or not (for speaking) */ any: Reply[]; order?: (means: string) => string }
/** `n`: how many times you've ordered here before; `morning`: before eleven (the coffee house serves its morning set). */
export function* visit(id: TalkId, r: R = Math.random, bowl = 'miso', n = 0, morning = false): Generator<Step, void, string> {
  const line = (...ids: string[]): Said => LINES[pick(ids, r)];
  const ask = (q: string, say: Said | null, hide: string[] = []): Step => { const any = REPLIES[q].filter(o => !hide.includes(o.means)); return { say, any, replies: any.length > 4 ? mix(any, r).slice(0, 4) : any, order: m => WANT[q]?.[m] ?? '' }; };
  const tell = (say: Said): Step => ({ say, replies: [], any: [] });
  const yen = pick(YEN[id] ?? PRICES, r), put = (s: Said): Said => ({ ja: s.ja.replace('{円}', yen), en: s.en.replace('{円}', yen) });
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
  ...Object.fromEntries(Object.entries({ flatcap: 'SP1', painter: 'SP2', porter: 'SP3', master: 'JP1', schoolboy: 'JP2', dispatcher: 'JP3', bob: 'AP1', angler: 'AP2', hoodie: 'AP3', beret: 'CP1', novelist: 'CP2', bookworm: 'CP3' }).map(([k, p]) => [k, ['a', 'b', 'c'].map(x => p + x)])),
};
/** Everything a customer has to say, one line per tap. */
export const smallTalk = (who: string): Said[] => [SMALLTALK[who] ?? []].flat().map(id => LINES[id]);

/** What you hear as you walk in, and as you leave (3: after ordering, 2: without). Each shop talks like that kind of shop in that town. */
const DOOR: Record<TalkId, string> = { ramen: 'RE', konbini: 'KE', kushi: 'TE', udon: 'UE', teishoku: 'HE', sweets: 'FE', boutique: 'GE', standing: 'SE', shogi: 'JE', arcade: 'AE', coffee: 'CE' };
export function doorLine(id: TalkId, n: number, r: R = Math.random): Said { return LINES[DOOR[id] + (n === 0 ? '1a' : id === 'coffee' ? (n > 3 ? '1b' : '1c') : pick(['1b', '1c'], r))]; }
export const partingLine = (id: TalkId, served: boolean): Said => LINES[DOOR[id] + (served ? '3' : '2')];

const KEY = 'yomichi.shopTalk';
const done = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } };
/** Finished visits. After the first, you hear the question before you can read it. */
export const visitsDone = (id: TalkId) => done()[id] ?? 0;
export function addVisit(id: TalkId) { const d = done(); d[id] = (d[id] ?? 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } }

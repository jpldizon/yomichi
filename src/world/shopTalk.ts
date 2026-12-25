// What people say in shops: the real exchanges you have when you order, pay or try something on. The Japanese is in
// content/shopTalk.json (language review, 25 Dec 2026). The staff phrase their
// questions differently from visit to visit, and you answer however you like.
import DATA from '../content/shopTalk.json';

export interface Said { ja: string; en: string }
export interface Reply extends Said { means: string }
export type TalkId = 'ramen' | 'konbini' | 'kushi' | 'udon' | 'teishoku' | 'sweets' | 'boutique';
const LINES = DATA.lines as Record<string, Said>;
const REPLIES = DATA.replies as unknown as Record<string, Reply[]>;
const KUSHI = (DATA.replies as unknown as { T4: { items: Reply[]; counters: { n: number; ja: string; en: string }[] } }).T4;
export const lineOf = (id: string) => LINES[id];

/** What each answer adds to your order. */
const WANT: Record<string, Record<string, string>> = {
  R2: { firm: 'firm noodles', normal: 'normal noodles', soft: 'soft noodles' }, R3: { yes: 'garlic', little: 'a little garlic', none: 'no garlic' }, R4: { strong: 'strong flavor', normal: 'normal flavor', light: 'light flavor' }, R6: { yes: 'extra noodles' },
  K1: { yes: 'bento, heated', no: 'bento, not heated' }, K2: { yes: 'bag', no: 'no bag' }, K3: { one: '1 pair of chopsticks', two: '2 pairs of chopsticks', none: 'no chopsticks' }, K5: { cash: 'cash', card: 'card', ic: 'transit card' }, K6: { yes: 'receipt', no: 'no receipt' },
  T2: { beer: 'draft beer', oolong: 'oolong tea', water: 'water' }, U1: { hot: 'hot udon', cold: 'cold udon' }, U2: { regular: 'regular', large: 'large' }, U3: { yes: 'shrimp tempura' },
  H2: { yakizakana: 'grilled fish set', karaage: 'fried chicken set', shogayaki: 'ginger pork set', higawari: 'daily special' }, H3: { large: 'large rice', normal: 'regular rice' }, H4: { yes: 'more miso soup' },
  F1: { in: 'eat in', takeaway: 'takeaway' }, F3: { one: '1 dango', two: '2 dango', three: '3 dango' }, F2: { matcha: 'matcha', hojicha: 'roasted green tea' },
  G1: { jacket: 'jacket' }, G2: { M: 'size M', L: 'size L' }, G5: { black: 'black' }, G6: { gift: 'gift wrapped' },
};
type R = () => number;
const pick = <T,>(xs: T[], r: R) => xs[Math.floor(r() * xs.length)];
const mix = <T,>(xs: T[], r: R) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** What a bento and a drink come to (each has recorded voices: tools/build_shop_audio.py). */
export const PRICES = ['486', '540', '648', '712', '756', '864', '918', '972', '1080', '1188', '1296', '1350'];

/** A visit to the counter. Every answer is a real one: the conversation follows whatever you say. Send back the `means` of
 *  the reply that was given. `order` fills up as you go. */
export interface Step { say: Said | null; replies: Reply[]; /** every reply that would fit, shown or not (for speaking) */ any: Reply[]; order?: (means: string) => string }
export function* visit(id: TalkId, r: R = Math.random, bowl = 'miso'): Generator<Step, void, string> {
  const line = (...ids: string[]): Said => LINES[pick(ids, r)];
  const ask = (q: string, say: Said | null, hide: string[] = []): Step => { const any = REPLIES[q].filter(o => !hide.includes(o.means)); return { say, any, replies: any.length > 4 ? mix(any, r).slice(0, 4) : any, order: m => WANT[q]?.[m] ?? '' }; };
  const tell = (say: Said): Step => ({ say, replies: [], any: [] });
  if (id === 'ramen') {
    yield tell(line('R1a', 'R1b')); yield ask('R2', line('R2', 'R2b')); yield ask('R3', line('R3', 'R3b')); yield ask('R4', LINES.R4);
    yield ask('R5', LINES[`R5-${bowl}`]); if (bowl === 'tonkotsu') { if ((yield ask('R6', LINES.R6)) === 'yes') yield tell(LINES.X13); } yield ask('R7', null); yield tell(LINES.R7r);
  } else if (id === 'konbini') {
    yield ask('K1', line('K1', 'K1b')); yield ask('K2', line('K2', 'K2b')); yield ask('K3', line('K3', 'K3b')); if (r() < 0.6) yield ask('K4', LINES.K4);
    const yen = pick(PRICES, r), put = (s: Said) => ({ ja: s.ja.replace('{円}', yen), en: s.en.replace('{円}', yen) }), pay = yield ask('K5', put(line('K5', 'K5b')));
    if (pay === 'cash') yield tell(put(LINES.X12c)); else yield ask('X12', LINES[pay === 'card' ? 'X12k' : 'X12i']);
    yield ask('K6', LINES.K6); yield tell(LINES.K7);
  } else if (id === 'kushi') {
    if ((yield ask('T1', LINES.T1)) === 'two') yield ask('X10', LINES.X10);
    yield ask('T2', LINES.T2); yield ask('T3', LINES.T3);
    const it = mix(KUSHI.items, r), cap = (s: string) => s.replace(/^./, c => c.toUpperCase());
    const pairs = [0, 1, 2].map(k => { const [a, b] = [it[k * 2 % it.length], it[(k * 2 + 1) % it.length]], [n, m] = mix(KUSHI.counters, r); return { ja: `${a.ja}を${n.ja}と、${b.ja}を${m.ja}ください。`, en: cap(`${n.en} ${a.en} and ${m.en} ${b.en}, please.`), means: `${n.en} ${a.en}, ${m.en} ${b.en}` }; });
    yield { say: LINES.T4, replies: pairs, any: pairs, order: m => m }; yield ask('T5', LINES.T5); yield ask('T6', null); yield tell(LINES.T6r);
  } else if (id === 'udon') {
    const t = yield ask('U1', LINES.U1); yield ask('U2', line('U2', 'U2b')); yield ask('U3', LINES.U3); yield ask('U4', LINES.U4); yield ask('U5', LINES[t === 'cold' ? 'U5-cold' : 'U5']); yield ask('R7', null); yield tell(LINES.R7r);
  } else if (id === 'teishoku') {
    if ((yield ask('H2', LINES.H2)) === 'wait') { yield tell(LINES.X9); yield ask('H2', LINES.H2, ['wait']); }
    yield ask('H3', LINES.H3); yield ask('H4', LINES.H4); yield ask('R7', null); yield tell(LINES.K7);
  } else if (id === 'sweets') {
    const here = (yield ask('F1', LINES.F1)) === 'in'; yield ask('F3', LINES.F3);
    if (here) { yield ask('F2', LINES.F2); yield ask('F4', LINES.F4); } else yield tell(LINES.X11);
    yield tell(LINES.K7);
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
const SMALLTALK: Record<string, string> = {
  salaryman: 'P1', cardigan: 'P2', builder: 'P3', student: 'P4', silver: 'P5', taxi: 'P6', trench: 'P7', grandpa: 'P8', musician: 'P9', driver: 'P10', reader: 'P11', nurse: 'P12',
  denim: 'Q1', glasses: 'Q2', grandma: 'Q3', courier: 'Q4', mother: 'Q5', workman: 'Q6', lilac: 'Q7', kimono: 'Q8', scarf: 'Q9', shirt: 'Q10', father: 'Q11', bomber: 'Q12',
};
export const smallTalk = (who: string): Said | undefined => LINES[SMALLTALK[who]];

const KEY = 'yomichi.shopTalk';
const done = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } };
/** Finished visits. After the first, you hear the question before you can read it. */
export const visitsDone = (id: TalkId) => done()[id] ?? 0;
export function addVisit(id: TalkId) { const d = done(); d[id] = (d[id] ?? 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } }

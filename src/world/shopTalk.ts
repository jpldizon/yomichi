// What people say in shops: the real exchanges you have when you order, pay or try something on. The Japanese is in
// content/shopTalk.json (language review, 25 Dec 2026). Each time you go up to the counter you are after something
// different, the staff phrase their questions differently, and you answer the way a customer would.
import DATA from '../content/shopTalk.json';

export interface Said { ja: string; en: string }
export interface Reply extends Said { means: string }
export interface Turn { say: Said | null; replies: Reply[]; want: string; next?: string }
export type TalkId = 'ramen' | 'konbini' | 'kushi' | 'udon' | 'teishoku' | 'sweets' | 'boutique';
const LINES = DATA.lines as Record<string, Said>;
const REPLIES = DATA.replies as unknown as Record<string, Reply[]>;
const KUSHI = (DATA.replies as unknown as { T4: { items: Reply[]; counters: { n: number; ja: string; en: string }[] } }).T4;
export const lineOf = (id: string) => LINES[id];

/** What each answer means for your order card. */
const WANT: Record<string, Record<string, string>> = {
  R2: { firm: 'firm noodles', normal: 'normal noodles', soft: 'soft noodles' }, R3: { yes: 'garlic', little: 'a little garlic', none: 'no garlic' }, R4: { strong: 'strong flavor', normal: 'normal flavor', light: 'light flavor' }, R6: { yes: 'more noodles', no: 'no refill, you’re full' },
  K1: { yes: 'your bento heated', no: 'your bento as it is' }, K2: { yes: 'a bag', no: 'no bag' }, K3: { one: 'chopsticks for one', two: 'chopsticks for two', none: 'no chopsticks' }, K4: { yes: 'you have a point card', no: 'you have no point card' }, K5: { cash: 'to pay cash', card: 'to pay by card', ic: 'to pay with your transit card' }, K6: { yes: 'the receipt', no: 'no receipt' },
  T1: { one: 'you’re alone', two: 'there are two of you' }, T2: { beer: 'a draft beer', oolong: 'oolong tea', water: 'just water' },
  U1: { hot: 'hot udon', cold: 'cold udon' }, U2: { regular: 'a regular size', large: 'a large' }, U3: { yes: 'shrimp tempura', no: 'no tempura' },
  H2: { yakizakana: 'the grilled fish set', karaage: 'the fried chicken set', shogayaki: 'the ginger pork set', higawari: 'the daily special' }, H3: { large: 'a large rice', normal: 'a regular rice' }, H4: { yes: 'more miso soup', no: 'no more soup' },
  F1: { in: 'to eat in', takeaway: 'to take it away' }, F3: { one: 'one dango', two: 'two dango', three: 'three dango' }, F2: { matcha: 'matcha', hojicha: 'roasted green tea' },
  G1: { jacket: 'a jacket' }, G2: { M: 'size M', L: 'size L', unsure: 'you don’t know your size' }, G5: { black: 'it in black', this: 'the color you have' }, G3: { try: 'to try it on', no: 'not to try it on' }, G6: { gift: 'it’s a gift', self: 'it’s for you' },
};
type R = () => number;
const pick = <T,>(xs: T[], r: R) => xs[Math.floor(r() * xs.length)];
const mix = <T,>(xs: T[], r: R) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** What a bento and a drink come to (each has recorded voices: tools/build_shop_audio.py). */
export const PRICES = ['486', '540', '648', '712', '756', '864', '918', '972', '1080', '1188', '1296', '1350'];

/** One visit to the counter: the turns in order, and what you are after (shown on the order card). */
export function visit(id: TalkId, r: R = Math.random, bowl = 'miso'): { turns: Turn[]; order: string[] } {
  const turns: Turn[] = [], order: string[] = [];
  const say = (...ids: string[]): Said => LINES[pick(ids, r)];
  /** A question with a right answer for what you want today. Returns it. */
  const ask = (q: string, ids: string[], among = Object.keys(WANT[q])) => {
    const want = pick(among, r); order.push(WANT[q][want]);
    let opts = REPLIES[q].filter(o => o.means !== 'wait'); if (opts.length > 3) opts = [opts.find(o => o.means === want)!, ...mix(opts.filter(o => o.means !== want), r).slice(0, 2)];
    turns.push({ say: say(...ids), replies: mix(opts, r), want }); return want;
  };
  /** Something you simply say back. */
  const answer = (q: string, line: Said | null) => turns.push({ say: line, replies: [REPLIES[q][0]], want: REPLIES[q][0].means });
  const tell = (line: Said) => turns.push({ say: line, replies: [], want: '' });
  if (id === 'ramen') {
    tell(say('R1a', 'R1b')); ask('R2', ['R2', 'R2b']); ask('R3', ['R3', 'R3b']); ask('R4', ['R4']);
    answer('R5', LINES[`R5-${bowl}`]); if (bowl === 'tonkotsu') ask('R6', ['R6']); answer('R7', null); tell(LINES.R7r);
  } else if (id === 'konbini') {
    ask('K1', ['K1', 'K1b']); ask('K2', ['K2', 'K2b']); if (r() < 0.5) ask('K3', ['K3b']); else ask('K3', ['K3'], ['one', 'none']); if (r() < 0.6) ask('K4', ['K4']);
    const yen = pick(PRICES, r), pay = say('K5', 'K5b'); ask('K5', ['K5']); turns[turns.length - 1].say = { ja: pay.ja.replace('{円}', yen), en: pay.en.replace('{円}', yen) }; ask('K6', ['K6']); tell(LINES.K7);
  } else if (id === 'kushi') {
    ask('T1', ['T1'], ['one']); ask('T2', ['T2']); answer('T3', LINES.T3);
    const it = mix(KUSHI.items, r), n = mix(KUSHI.counters, r), line = (a: number, i: number, b: number, j: number): Reply => ({
      ja: `${it[a].ja}を${n[i].ja}と、${it[b].ja}を${n[j].ja}ください。`, en: `${n[i].en} ${it[a].en} and ${n[j].en} ${it[b].en}, please.`.replace(/^./, c => c.toUpperCase()), means: `${a}${i}${b}${j}` });
    order.push(`${n[0].en} ${it[0].en} and ${n[1].en} ${it[1].en}`); turns.push({ say: LINES.T4, replies: mix([line(0, 0, 1, 1), line(0, 1, 1, 0), line(0, 0, 2, 1)], r), want: '0011' });
    answer('T5', LINES.T5); answer('T6', null); tell(LINES.T6r);
  } else if (id === 'udon') {
    const t = ask('U1', ['U1']); ask('U2', ['U2', 'U2b']); ask('U3', ['U3']); answer('U4', LINES.U4); answer('U5', LINES[t === 'cold' ? 'U5-cold' : 'U5']); answer('R7', null); tell(LINES.R7r);
  } else if (id === 'teishoku') {
    ask('H2', ['H2']); ask('H3', ['H3']); ask('H4', ['H4']); answer('R7', null); tell(LINES.K7);
  } else if (id === 'sweets') {
    const here = ask('F1', ['F1']) === 'in'; ask('F3', ['F3']); if (here) { ask('F2', ['F2']); turns.push({ say: LINES.F4, replies: REPLIES.F4, want: '*' }); } tell(LINES.K7);
  } else {
    ask('G1', ['G1'], ['jacket']); ask('G2', ['G2']); ask('G5', ['G5']); ask('G3', ['G3'], ['try']); turns.push({ say: LINES.G4, replies: mix(REPLIES.G4, r), want: 'buy' }); order.push('it fits, and you’ll take it'); ask('G6', ['G6']); tell(LINES.K7);
  }
  return { turns, order };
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
/** Visits without a slip. After the first, you hear the question before you can read it. */
export const cleanVisits = (id: TalkId) => done()[id] ?? 0;
export function addClean(id: TalkId) { const d = done(); d[id] = (d[id] ?? 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } }

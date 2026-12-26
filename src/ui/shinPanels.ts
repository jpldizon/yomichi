// The Shinkansen's own paperwork: the reserved-seat machine, the ticket you carry, the ekiben stand and the short exchanges
// with other people on the train. The Japanese is in content/rail.json (language review, 26 Dec 2026).
import TALK from '../content/railReplies.json';
import { ja } from './ui';
import { say } from '../audio/voice';
import { NOZOMI_YEN, SANYO, station } from '../world/rail';
import { pay, purseNow, setPurse, type ShinTicket } from '../world/purse';
import { J, R, type RailKey } from './railPanels';

const yen = (n: number) => `${n.toLocaleString('en-US')}円`;
const name = (id: string) => ja(R(`READ_${id}` as RailKey).ja);
const speak = (k: RailKey, v: string) => say(R(k).ja, { speaker: v }).catch(() => undefined);
const VO = 'vv-metan';
type Reply = { ja: string; en: string; means: string };
const REPLIES = TALK as unknown as Record<string, Reply[]>;

function page(el: HTMLElement, html: string): Promise<string> { const box = el.querySelector('.rail-page')!; box.innerHTML = html; box.scrollTop = 0; return new Promise(r => box.querySelectorAll<HTMLElement>('[data-a]').forEach(b => b.addEventListener('click', () => r(b.dataset.a!), { once: true }))); }
const hm = (m: number) => `${Math.floor(m / 60) % 24}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
/** The next three Nozomi from here: one every twenty minutes or so, two hours and twenty-eight minutes to the other end. */
export function nextTrains(st: string, now = new Date()): { no: number; dep: string; arr: string }[] {
  const m = now.getHours() * 60 + now.getMinutes(), odd = st === 'xo'; return [0, 1, 2].map(i => { const k = Math.floor((m + 8) / 20) + 1 + i, d = k * 20 + (odd ? 5 : 11); return { no: ((k * 2 + (odd ? 1 : 0)) % 60) + (odd ? 1 : 2) + (((k * 2 + (odd ? 1 : 0)) % 60 + (odd ? 1 : 2)) % 2 === (odd ? 1 : 0) ? 0 : 1), dep: hm(d), arr: hm(d + 148) }; });
}
export const seatText = (t: ShinTicket) => R('SM_SEATNO').ja.replace('{号}', String(t.car)).replace('{番}', String(t.row)).replace('{席}', t.seat);
const card = (t: ShinTicket, cls = '') => `<div class="shin-ticket ${cls}"><small>${J('SM_TIX_EXP')}・${J('SM_TIX_FARE')}</small><p><b>${name(t.from)}</b><i>▶</i><b>${name(t.to)}</b></p><p class="t">のぞみ ${t.no}号　${t.dep}発　${t.arr}着</p><p class="s">${ja(seatText(t))}</p></div>`;

/** The green machine. True when you come away with tickets. */
export async function shinMachine(st: string): Promise<boolean> {
  const el = document.createElement('div'); el.className = 'rail-ov machine shin-m'; el.dataset.menu = '1'; el.innerHTML = `<div class="rail-m"><header>${J('SM_START')}</header><div class="rail-page"></div></div>`; document.body.appendChild(el);
  const back = `<button class="back" data-a="x">${J('SM_BACK')}</button>`, end = st === 'xo' ? 'xf' : 'xo', ask = (k: RailKey) => { void speak(k, VO); return `<p>${J(k)}</p>`; };
  try {
    for (;;) {
      if (await page(el, `<div class="rail-btns"><button data-a="go">${J('SM_START')}<small>${J('SM_RES')}</small></button>${back}</div>`) === 'x') return false;
      let note = ''; dest: for (;;) {
        const to = await page(el, `${ask('SM_DEST')}<div class="rail-btns">${SANYO.stops.filter(q => q.id !== st).map(q => `<button data-a="${q.id}">${name(q.id)}</button>`).join('')}${back}</div>${note}`); if (to === 'x') break;
        if (to !== end) { note = `<small class="note">${station(to).en} isn’t built yet</small>`; continue; }
        for (;;) {
          const T = nextTrains(st), pick = await page(el, `${ask('SM_TRAIN')}<p class="day">${J('SM_TODAY')}</p><div class="shin-list">${T.map((t, i) => `<button data-a="${i}"><b>${J('SM_NOZOMI')} ${t.no}号</b><span>${t.dep} → ${t.arr}</span></button>`).join('')}</div><div class="rail-btns">${back}</div>`); if (pick === 'x') continue dest;
          const type = await page(el, `${ask('SM_TYPE')}<div class="rail-btns"><button data-a="r">${J('SM_RES')}<small>${yen(NOZOMI_YEN)}</small></button><button class="off" disabled>${J('SM_NONRES')}<small>${J('SM_FULL')}</small></button>${back}</div>`); if (type === 'x') continue;
          const seat = await page(el, `${ask('SM_SEAT')}<div class="rail-btns"><button data-a="E">${J('SM_WINDOW')}<small>E</small></button><button data-a="D">${J('SM_AISLE')}<small>D</small></button>${back}</div>`); if (seat === 'x') continue;
          const t: ShinTicket = { from: st, to: end, ...T[+pick], car: Math.random() < 0.5 ? 15 : 16, row: 5 + Math.floor(Math.random() * 6), seat: seat as 'D' | 'E' };
          if (await page(el, `${ask('SM_CONFIRM')}${card(t, 'plain')}<p>${J('SM_TOTAL')}　<b class="big">${yen(NOZOMI_YEN)}</b></p><div class="rail-btns"><button data-a="ok">${J('SM_OK')}</button>${back}</div>`) === 'x') continue;
          if (await page(el, `${ask('SM_PAY')}<div class="rail-btns"><button data-a="pay">${yen(NOZOMI_YEN)}</button><button class="back" data-a="x">${J('SM_CANCEL')}</button></div>`) === 'x') return false;
          if (!pay(NOZOMI_YEN)) return false;
          const rc = await page(el, `${ask('SM_RECEIPT')}<div class="rail-btns"><button data-a="y">${J('SM_YES')}</button><button data-a="n">${J('SM_NO')}</button></div>`);
          void speak('SM_WAIT', VO); await Promise.race([page(el, `<p>${J('SM_WAIT')}</p><div class="shin-wait"><i></i></div>`), new Promise(r => setTimeout(r, 2600))]);
          setPurse({ shin: t }); void speak(rc === 'y' ? 'SM_TAKE' : 'SM_TAKETIX', VO); await page(el, `<button class="shin-out" data-a="ok">${card(t)}${rc === 'y' ? `<div class="shin-receipt">${yen(NOZOMI_YEN)}</div>` : ''}</button><p>${J(rc === 'y' ? 'SM_TAKE' : 'SM_TAKETIX')}</p>`); return true;
        }
      }
    }
  } finally { el.remove(); }
}
/** Your ticket, in the corner under the phone: look at it whenever you like. */
export function ticketButton(): HTMLButtonElement {
  document.querySelectorAll('.shin-btn').forEach(b => b.remove()); const b = document.createElement('button'); b.className = 'phone-btn shin-btn mg-panel'; b.setAttribute('aria-label', 'Your ticket'); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 7h18v3.2a1.9 1.9 0 0 0 0 3.6V17H3v-3.2a1.9 1.9 0 0 0 0-3.6z"/><path d="M15 7.5v9" stroke-dasharray="1.6 1.8"/></svg>';
  b.addEventListener('click', () => { const t = purseNow().shin; if (!t) return; const el = document.createElement('div'); el.className = 'rail-ov'; el.dataset.menu = '1'; el.innerHTML = card(t); el.addEventListener('click', () => el.remove()); document.body.appendChild(el); }); document.body.appendChild(b); return b;
}
/** Somebody says something, you answer. Returns what you meant. */
export function askPanel(who: string, voice: string, line: RailKey | null, replies: string | null, fill: Record<string, string> = {}, hide: string[] = []): Promise<string> {
  const el = document.createElement('div'); el.className = 'talk'; el.dataset.menu = '1'; const put = (s: string) => Object.entries(fill).reduce((a, [k, v]) => a.replace(`{${k}}`, v), s);
  const s = line ? { ja: put(R(line).ja), en: put(R(line).en) } : null, opts = replies ? REPLIES[replies].filter(o => !hide.includes(o.means)) : [];
  el.innerHTML = `<div class="talk-box mg-panel"><div class="talk-who">${who}</div><div class="talk-line">${s ? `<button class="talk-play" aria-label="Hear it again">▶</button><div><p lang="ja">${ja(s.ja)}</p><button class="talk-en">English</button></div>` : '<i>You speak first this time.</i>'}</div><div class="talk-replies">${opts.length ? opts.map((o, i) => `<button class="talk-r mg-panel" data-i="${i}" lang="ja">${ja(o.ja)}</button>`).join('') : '<button class="talk-r mg-panel" data-i="-1">Continue</button>'}</div></div>`;
  document.body.appendChild(el); if (s) void say(s.ja, { speaker: voice }).catch(() => undefined);
  el.querySelector('.talk-play')?.addEventListener('click', () => void say(s!.ja, { speaker: voice })); el.querySelector('.talk-en')?.addEventListener('click', e => { (e.currentTarget as HTMLElement).outerHTML = `<small>${s!.en}</small>`; });
  return new Promise(res => el.querySelectorAll<HTMLElement>('.talk-r').forEach(b => b.addEventListener('click', () => { const o = opts[+b.dataset.i!]; if (!o) { el.remove(); res(''); return; } el.querySelector('.talk-replies')!.innerHTML = `<button class="talk-you" lang="ja">${ja(o.ja)}<small>${o.en}</small></button>`; let over = false; const go = () => { if (!over) { over = true; el.remove(); res(o.means); } }; el.querySelector('.talk-you')!.addEventListener('click', go); setTimeout(go, 1300); })));
}
const BENTO: Record<string, [string, number]> = { makunouchi: ['makunouchi bento', 1300], sukiyaki: ['beef sukiyaki bento', 1480], sushi: ['pressed sushi', 1250] };
/** The ekiben stand on the platform. */
export async function kiosk(): Promise<string | null> {
  const who = 'Ekiben stand', v = 'vv-tsumugi'; let b = await askPanel(who, v, 'SH_1', 'SH_1'); if (b === 'recommend') b = await askPanel(who, v, 'SH_1r', 'SH_1', {}, ['recommend']);
  await askPanel(who, v, 'SH_2', 'SH_2'); const d = await askPanel(who, v, 'SH_3', 'SH_3'), n = BENTO[b][1] + (d === 'no' ? 0 : 180), P = purseNow();
  const how = await askPanel(who, v, 'SH_4', 'SH_4', { 円: String(n) }, (P.ic ?? 0) >= n ? [] : ['ic']); if (how === 'ic') setPurse({ ic: P.ic! - n }); else if (!pay(n)) return null;
  await askPanel(who, v, 'SH_5', null); const t = purseNow().shin; if (t) setPurse({ shin: { ...t, bento: BENTO[b][0] } }); return BENTO[b][0];
}

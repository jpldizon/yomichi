// Everything you read and press on the way to a train: the ticket machine, the yellow fare adjustment machine, the staff
// window, the gate's little screen, the line's stop bar, and えきみち, the route app on your phone.
import RAIL from '../content/rail.json';
import { ja } from './ui';
import { say } from '../audio/voice';
import { at, faresFrom, fare, leg, lineOf, LINES, routes, station, townAt, TOWN_STATION, TRANSFERS, type Line, type Route } from '../world/rail';
import { buyCard, buyTicket, cancelEntry, CARD_PRICE, charge, CHARGES, purseNow, settle, shortfall } from '../world/purse';

export type RailKey = keyof typeof RAIL;
export const R = (k: RailKey) => RAIL[k];
export const J = (k: RailKey) => ja(R(k).ja);
const VOICE = { machine: 'vv-metan', staff: 'vv-benizakura' };
export const speak = (k: RailKey, speaker: string) => say(R(k).ja, { speaker }).catch(() => undefined);
const yen = (n: number) => `${n.toLocaleString('en-US')}円`;
const name = (id: string) => ja(R(`READ_${id}` as RailKey).ja);

function overlay(cls: string, html: string) { const el = document.createElement('div'); el.className = `rail-ov ${cls}`; el.dataset.menu = '1'; el.innerHTML = html; document.body.appendChild(el); return el; }
/** Shows a page and waits for a button with data-a. */
function page(el: HTMLElement, html: string): Promise<string> {
  const box = el.querySelector('.rail-page')!; box.innerHTML = html; box.scrollTop = 0;
  return new Promise(r => box.querySelectorAll<HTMLElement>('[data-a]').forEach(b => b.addEventListener('click', () => r(b.dataset.a!), { once: true })));
}

/** The ticket machine. Prices are on the map above it; finding yours is up to you. */
export async function ticketMachine(st: string): Promise<void> {
  const el = overlay('machine', `<div class="rail-m"><header>${J('SIGN_TICKETS')}</header><div class="rail-page"></div></div>`), l = lineOf(st);
  try {
    for (;;) {
      const P = purseNow(), a = await page(el, `<div class="rail-fares">${l.stops.map(q => `<span class="${q.id === st ? 'me' : ''}"><b>${q.id === st ? '●' : fare(st, q.id)}</b><i>${q.ja}</i></span>`).join('')}</div>
        <div class="rail-btns"><button data-a="ticket">${J('M_TICKET')}</button>${P.ic === null ? `<button data-a="buy">${J('M_BUYIC')}<small>${yen(CARD_PRICE)}</small></button>` : `<button data-a="charge">${J('M_CHARGE')}</button><button data-a="bal">${J('M_BALANCE')}</button>`}<button class="back" data-a="x">${J('M_BACK')}</button></div>`);
      if (a === 'x') return;
      if (a === 'ticket' || a === 'charge') {
        const opts = a === 'ticket' ? faresFrom(st) : CHARGES;
        const n = await page(el, `<p>${J('M_AMOUNT')}</p><div class="rail-btns">${opts.map(v => `<button data-a="${v}">${yen(v)}</button>`).join('')}<button class="back" data-a="x">${J('M_BACK')}</button></div>`); if (n === 'x') continue;
        if (!(a === 'ticket' ? buyTicket(st, +n) : charge(+n))) continue;
        const k = a === 'ticket' ? 'M_TAKE' : 'M_DONE_CHARGE'; void speak(k, VOICE.machine);
        await page(el, a === 'ticket' ? `<button class="rail-ticket" data-a="ok"><small>${station(st).ja === 'なんば' ? '難波' : station(st).ja}から</small><b>${yen(+n)}区間</b></button><p>${J('M_TAKE')}</p>` : `<p class="big">${J('M_DONE_CHARGE')}</p><p class="big">${yen(purseNow().ic ?? 0)}</p><div class="rail-btns"><button data-a="ok">${J('M_TAKECARD')}</button></div>`); if (a === 'ticket') return;
      }
      if (a === 'buy' && buyCard()) { void speak('M_TAKECARD', VOICE.machine); await page(el, `<button class="rail-card" data-a="ok"><b>ICOCA</b><small>${yen(purseNow().ic ?? 0)}</small></button><p>${J('M_TAKECARD')}</p>`); }
      if (a === 'bal') await page(el, `<p>${J('M_BALANCE')}</p><p class="big">${yen(P.ic ?? 0)}</p><div class="rail-btns"><button class="back" data-a="x">${J('M_BACK')}</button></div>`);
    }
  } finally { el.remove(); }
}
/** The yellow machine inside the gates. */
export async function adjustMachine(st: string): Promise<void> {
  const el = overlay('machine adjust', `<div class="rail-m"><header>${J('A_TITLE')}</header><div class="rail-page"></div></div>`);
  try {
    void speak('A_INSERT', VOICE.machine);
    const P = purseNow(), by = P.inside?.by; if (await page(el, `<p>${J('A_INSERT')}</p><div class="rail-btns"><button data-a="in">${by === 'ic' ? 'ICOCA' : J('M_TICKET')}</button><button class="back" data-a="x">${J('M_BACK')}</button></div>`) === 'x') return;
    const n = shortfall(st);
    if (!n && by !== 'ic') { void speak('A_OK', VOICE.machine); await page(el, `<p>${J('A_OK')}</p><div class="rail-btns"><button data-a="x">${J('M_TAKE')}</button></div>`); return; }
    if (by === 'ic') {
      const a = await page(el, `<p>${ja('残額{ざんがく}')}　<b>${yen(P.ic ?? 0)}</b>${n ? `　${J('A_SHORT')}　<b class="red">${yen(n)}</b>` : ''}</p><p>${J('M_AMOUNT')}</p><div class="rail-btns">${CHARGES.map(v => `<button data-a="${v}">${yen(v)}</button>`).join('')}<button class="back" data-a="x">${J('M_BACK')}</button></div>`);
      if (a !== 'x' && charge(+a)) { void speak('M_DONE_CHARGE', VOICE.machine); await page(el, `<p class="big">${J('M_DONE_CHARGE')}</p><p class="big">${yen(purseNow().ic ?? 0)}</p><div class="rail-btns"><button data-a="x">${J('M_TAKECARD')}</button></div>`); }
      return;
    }
    if (await page(el, `<p>${J('A_SHORT')}　<b class="red">${yen(n)}</b></p><p>${J('A_PAY')}</p><div class="rail-btns"><button data-a="pay">${yen(n)}</button><button class="back" data-a="x">${J('M_BACK')}</button></div>`) === 'pay' && settle(st)) { void speak('A_TAKE', VOICE.machine); await page(el, `<p>${J('A_TAKE')}</p><div class="rail-btns"><button data-a="x">OK</button></div>`); }
  } finally { el.remove(); }
}
/** The staff window: pick what to say. Resolves true when he lets you back out. */
export async function staffWindow(st: string, dirToZoo: 0 | 1 | null): Promise<boolean> {
  const el = overlay('staff', '<div class="mg-panel rail-staff"><div class="rail-page"></div></div>'); let out = false;
  try {
    let line: RailKey = 'S_HI';
    for (;;) {
      void speak(line, VOICE.staff); const P = purseNow(), qs: [string, RailKey][] = [];
      if (dirToZoo !== null) qs.push(['zoo', 'S_Q1']); if (P.inside?.from === st) qs.push(['out', 'S_Q2']); qs.push(['short', 'S_Q3']);
      const a = await page(el, `<p class="says">${J(line)}</p><div class="asks">${out ? '' : qs.map(([id, k]) => `<button class="mg-panel" data-a="${id}">${J(k)}</button>`).join('')}<button class="mg-panel" data-a="x">ありがとうございます</button></div>`);
      if (a === 'x') { if (!out) void speak('S_BYE', VOICE.staff); return out; }
      if (a === 'zoo') line = st === 'nb' ? 'S_A1_nb' : dirToZoo ? 'S_A1_N' : 'S_A1_S';
      if (a === 'short') line = 'S_A3';
      if (a === 'out') { line = P.inside!.by === 'ic' ? 'S_A2' : 'S_A2t'; cancelEntry(st); out = true; }
    }
  } finally { el.remove(); }
}
/** What the gate shows when it opens or shuts. */
export function gateScreen(html: string, bad: boolean) { document.querySelector('.gate-screen')?.remove(); const el = document.createElement('div'); el.className = `gate-screen ${bad ? 'bad' : ''}`; el.innerHTML = html; document.body.appendChild(el); setTimeout(() => el.remove(), bad ? 5200 : 2200); }
export const gateOk = (paid?: number, left?: number) => gateScreen(`${paid ? `<b>${yen(paid)}</b>` : ''}${left === undefined ? '' : `<small>${ja('残額{ざんがく}')} ${yen(left)}</small>`}`, false);

/** The stop bar: every stop on the line, the ones behind you greyed, the next one lit. */
export function stopBar(l: Line, here: string, dir: 0 | 1, next: string | null): string {
  const order = dir ? [...l.stops].reverse() : l.stops, i = order.findIndex(q => q.id === here), n = next ? order.findIndex(q => q.id === next) : -1, from = Math.max(0, Math.min(i - 3, order.length - 11)), show = order.slice(from, from + 11);
  return `<div class="stopbar" style="--l:${l.color}"><header>${next ? `<span>次は</span><b>${name(next)}</b><small>${station(next).en}　${station(next).no}</small>` : `<b>${name(here)}</b><small>${station(here).en}　${station(here).no}</small>`}<em>${l.ja}　${l.dirs[dir].app}</em></header>
    <div class="sb-line">${show.map((q, k) => { const j = from + k; return `<div class="${j < i || (next && j === i) ? 'past' : ''} ${j === n ? 'next' : ''} ${!next && j === i ? 'here' : ''} ${townAt(q.id) ? 'town' : ''}"><i></i><span>${q.ja}</span></div>`; }).join('')}</div></div>`;
}

// ---------- えきみち ----------
const townName = (t: string) => TOWN_STATION[t].ja;
const head = (t: string, back = false) => `<header>${back ? '<button class="ek-back" data-a="back">‹</button>' : '<svg width="20" height="20"><circle cx="5" cy="15" r="3.5"/><circle cx="15" cy="5" r="3.5"/><path d="M7.5 12.5 12.5 7.5"/></svg>'}<b>${t}</b><button class="ek-x" data-a="x" aria-label="Close">×</button></header>`;
const history: [string, string][] = [];
/** The route app. `now`: where you are if you're on a train, so it can tell you when you're going the wrong way. */
export async function phoneApp(town: string | null, now?: { st: string; dir: 0 | 1; dest?: Route }): Promise<Route | undefined> {
  const el = overlay('phone', '<div class="ek"><div class="rail-page"></div></div>'), towns = Object.keys(TOWN_STATION);
  let from = town ?? towns[0], to = history[0]?.[0] === from ? history[0][1] : towns.find(t => t !== from)!, picked: Route | undefined = now?.dest, screen: 'find' | 'list' | 'route' | 'map' = picked ? 'route' : 'find', sort = 0;
  const tabs = (k: string) => `<nav><button data-a="find" class="${k === 'find' ? 'on' : ''}">経路検索</button><button data-a="map" class="${k === 'map' ? 'on' : ''}">路線図</button></nav>`;
  try {
    for (;;) {
      let a = '';
      if (screen === 'find') a = await page(el, `${head('えきみち')}<button class="ek-in" data-a="from"><small>出発</small>${townName(from)}</button><button class="ek-in" data-a="to"><small>到着</small>${townName(to)}</button><p class="ek-t">現在時刻　${new Date().getHours()}:${String(new Date().getMinutes()).padStart(2, '0')}</p><button class="ek-go" data-a="search">検索</button>${history.length ? `<h4>履歴</h4>${history.map(([p, q], i) => `<button class="ek-h" data-a="h${i}">${townName(p)} → ${townName(q)}</button>`).join('')}` : ''}${tabs('find')}`);
      if (screen === 'map') a = await page(el, `${head('路線図')}${LINES.map(l => `<h4 style="color:${l.color}">${l.ja}</h4><div class="ek-line" style="--l:${l.color}">${l.stops.map(q => { const t = townAt(q.id); return `<div class="${t ? 'town' : ''}"><i></i><b>${q.ja}</b><small>${t ? townName(t) : ''}　${q.no}</small></div>`; }).join('')}</div>`).join('')}${tabs('map')}`);
      if (screen === 'list') {
        const rs = routes(from, to).sort((p, q) => sort === 1 ? p.fare - q.fare : p.total - q.total);
        a = await page(el, `${head(`${townName(from)} → ${townName(to)}`, true)}<div class="ek-sort">${['早い順', '安い順', '乗換が少ない順'].map((t, i) => `<button data-a="s${i}" class="${i === sort ? 'on' : ''}">${t}</button>`).join('')}</div>${rs.map((r, i) => `<button class="ek-r" data-a="r${i}" style="--l:${r.line.color}"><span class="top">${i ? '' : '<em>早</em>'}<b>${r.total}分</b>${yen(r.fare)}<small>乗換${(r.legs?.length ?? 1) - 1}回</small></span>${(r.legs ?? [r]).map(g => `<span class="leg" style="--l:${g.line.color}"><b>${station(g.from).ja}</b><u>${g.line.ja}</u><small>${g.line.dirs[g.dir].app}</small><b>${station(g.to).ja}</b></span>`).join('')}</button>`).join('')}`);
      }
      if (screen === 'route' && picked) {
        const legs = picked.legs ?? [picked], here = now?.st ?? (town ? TOWN_STATION[town].st : ''), r = legs.find(g => at(g.line, here) >= 0) ?? legs[0], A = townAt(legs[0].from) ?? from, B = townAt(legs[legs.length - 1].to)!, wrong = now && at(r.line, now.st) >= 0 && now.st !== r.to && (at(r.line, r.to) > at(r.line, now.st) ? 0 : 1) !== now.dir;
        a = await page(el, `${head('経路', true)}${wrong ? '<div class="ek-warn">反対方向に進んでいます<button data-a="re">再検索</button></div>' : ''}<p class="ek-w">${townName(A)}　徒歩${TOWN_STATION[A].walk}分</p>${legs.map((g, n) => `${n ? `<p class="ek-w">乗換　徒歩${TRANSFERS.find(t => t.includes(g.from) && t.includes(legs[n - 1].to))?.[2] ?? 5}分</p>` : ''}<h4 style="color:${g.line.color}">${g.line.ja}　${g.line.dirs[g.dir].app}</h4><div class="ek-line" style="--l:${g.line.color}">${g.stops.map((q, i) => `<div class="${i === 0 || i === g.stops.length - 1 ? 'town' : ''}"><i></i><b>${q.ja}</b><small>${here === q.id ? '現在地' : ''}</small></div>`).join('')}</div>`).join('')}<p class="ek-w">${townName(B)}　徒歩${TOWN_STATION[B].walk}分</p><div class="ek-sum"><b>乗換${legs.length - 1}回</b><b>${picked.ride}分</b><b>${yen(picked.fare)}</b></div>`);
      }
      if (a === 'x') return picked;
      if (a === 'back') screen = screen === 'route' ? 'list' : 'find';
      if (a === 'find' || a === 'map') screen = a;
      if (a === 'from' || a === 'to') { const t = await page(el, `${head(a === 'from' ? '出発' : '到着', true)}${towns.map(q => `<button class="ek-h" data-a="${q}">${townName(q)}<small>${station(TOWN_STATION[q].st).ja}</small></button>`).join('')}`); if (t === 'x') return picked; if (t !== 'back') { if (a === 'from') { if (t === to) to = from; from = t; } else { if (t === from) from = to; to = t; } } }
      if (a === 'search') { screen = 'list'; history.splice(0, history.length, [from, to], ...history.filter(([p, q]) => p !== from || q !== to).slice(0, 3)); }
      if (/^h\d/.test(a)) { [from, to] = history[+a.slice(1)]; screen = 'list'; }
      if (/^s\d/.test(a)) sort = +a.slice(1);
      if (/^r\d/.test(a)) { picked = routes(from, to).sort((p, q) => sort === 1 ? p.fare - q.fare : p.total - q.total)[+a.slice(1)]; screen = 'route'; }
      if (a === 're' && now && picked) { const st = now.st, legs = (picked.legs ?? [picked]).map(g => at(g.line, st) >= 0 && st !== g.to ? leg(st, g.to) : g); picked = { ...picked, dir: legs[0].dir, legs, ride: legs.reduce((n, g) => n + g.ride, 0), fare: picked.fare }; now = { ...now, dir: legs.find(g => at(g.line, st) >= 0)?.dir ?? now.dir }; }
    }
  } finally { el.remove(); }
}
/** The phone in the corner of the screen. */
export function phoneButton(tap: () => void): HTMLButtonElement { const b = document.createElement('button'); b.className = 'phone-btn mg-panel'; b.setAttribute('aria-label', 'Phone'); b.innerHTML = '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.6"/><path d="M10 18.6h4"/><circle cx="9.7" cy="12.4" r="1.4"/><circle cx="14.3" cy="7.6" r="1.4"/><path d="M10.7 11.4l2.6-2.8"/></svg>'; b.addEventListener('click', tap); document.body.appendChild(b); return b; }

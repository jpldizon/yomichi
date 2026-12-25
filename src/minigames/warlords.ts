// Warlords (review game, prototype): the board, the questions and the turn flow. Rules live in warlordsSim.ts.
// You and three rivals take turns on a small iso board. Attacking, defending, claiming a town and keeping it all turn on
// remembering a word; three right in a row on one word (or as many steps as it has) promotes the piece that did it.
// The match is saved at every turn, so it can be left and picked up again. Painted miniatures and board: warlordsArt.ts.

import { ja } from '../ui/ui';
import { flickKeyboard } from '../ui/flickKeyboard';
import { say, warmReplay } from '../audio/voice';
import { CURRICULUM, type Vocab } from '../content/curriculum';
import { hasKanji } from '../language/kana';
import type { PartResult } from '../learning/outcome';
import { KINDS, LEVELS, N, ROUNDS, newTable, answersFor, reach, dropSpots, canAct, claimable, byId, pieceAt, townAt, landOf, guardOf, doMove, doTake, doClaim, doDrop, settle, endTurn, chooseAct, rivalOdds, claimOdds, type State, type Piece, type Kind, type Seat, type Level, type Town, type Spot } from './warlordsSim';
import { addWin, wins, type Challenger } from '../world/challengers';
import { UNOWNED, artHtml, artOf, clearWarCache, drawArt, loadWarArt, paintBoard, warArtReady, type ArtName } from './warlordsArt';
import { ladder, choices, typedOk, gloss, keyOf, sentence, TYPED, type Step } from './warlordsWords';

export interface WarEvidence { parts: PartResult[]; mode: 'choice' | 'typed'; ms: number }
/** The person you've come to play, and the two others at the table. */
export interface WarInput { host: Challenger; others: [Challenger, Challenger]; word: (not: Set<string>) => Vocab; recall: (key: string) => number | null; record: (e: WarEvidence) => void }
export type WarOutcome = 'win' | 'loss' | 'left';

const SAVE = 'yomichi.warlords';
const COL = ['#4b83ee', '#d9534a', '#a56be0', '#e0a03a'], DARK = ['#24457f', '#7a2a24', '#553377', '#7d5518'];
const VOC = new Map(CURRICULUM.vocab.map(v => [v.id, v]));
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
interface Saved { s: State }
const load = (id: string): Saved | null => { try { const d = JSON.parse(localStorage.getItem(`${SAVE}.${id}`) ?? 'null') as Saved | null; return d?.s?.v === 2 && !d.s.over ? d : null; } catch { return null; } };
const store = (id: string, d: Saved | null) => { try { if (d) localStorage.setItem(`${SAVE}.${id}`, JSON.stringify(d)); else localStorage.removeItem(`${SAVE}.${id}`); } catch { /* private mode */ } };

/** Meeting a challenger: who they are, how they play, and whether you want a match. */
function intro(root: HTMLElement, h: Challenger, saved: Saved | null): Promise<'new' | 'resume' | null> {
  const L = LEVELS[h.level], beaten = wins()[h.id] ?? 0, tough = L.tough.length === 6 ? 'All of their pieces take 2 right answers to capture.' : L.tough.length ? `Their ${L.tough.map(k => `<span lang="ja">${KINDS[k].ja}</span>`).join(' and ')} take 2 right answers to capture.`.replace(' and ', L.tough.length > 2 ? ', ' : ' and ') : '';
  const extra = [L.reserve.length ? `Starts with ${L.reserve.length} extra pieces.` : '', L.moves > 2 ? `Gets ${L.moves} moves a turn.` : '', tough].filter(Boolean).join(' ');
  return new Promise(res => {
    const el = document.createElement('div'); el.className = 'tb-pick';
    el.innerHTML = `<div class="wr-meet"><img src="art/npc/${h.art}-se-idle.webp" alt=""><div>
        <div class="wr-who"><b>${h.name}</b> <span lang="ja">${ja(h.ja)}</span> <em class="${h.level}">${h.tag}</em>${beaten ? `<i>Beaten ${beaten === 1 ? 'once' : `${beaten} times`}</i>` : ''}</div>
        <div class="wr-line mg-panel"><div><span lang="ja">${ja(h.greet.ja)}</span><small>${h.greet.en}</small></div></div>
        <p>${h.plays}${extra ? ` <span class="gold">${extra}</span>` : ''}</p>
        <div class="wr-btns">${saved ? `<button class="tb-ch mg-panel go" data-d="resume">Continue (round ${saved.s.round})</button><button class="tb-ch mg-panel" data-d="new">New match</button>` : '<button class="tb-ch mg-panel go" data-d="new">Play</button>'}<button class="tb-ch mg-panel" data-d="how">How to play</button><button class="tb-ch mg-panel" data-d="no">Not now</button></div></div></div>
      <div class="wr-how"><div class="tb-rules mg-panel">Hold the most land after ${ROUNDS} rounds, or capture every rival general. You get <b>2 moves a turn</b> (4 in the first round). Tap a piece to see where it can go. <b>Answer a word</b> to capture, to defend, and to claim towns. Captured pieces become yours: <b>drag one onto your land</b> to place it. That uses a move.</div>
      <div class="tb-guide mg-panel">${(Object.keys(KINDS) as Kind[]).filter(k => k !== 'taisho').map(k => `<div>${artHtml(k, 46)}<b lang="ja">${KINDS[k].ja}</b><span>${KINDS[k].en}</span></div>`).join('')}</div><button class="tb-ch mg-panel" data-d="how">Back</button></div>`;
    root.appendChild(el);
    el.addEventListener('click', e => { const d = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.d; if (!d) return; if (d === 'how') { el.classList.toggle('how'); return; } el.remove(); res(d === 'no' ? null : d as 'new' | 'resume'); });
  });
}

export async function warlords(c: WarInput): Promise<WarOutcome> {
  const root = document.createElement('div'); root.id = 'war'; document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const close = () => { root.classList.remove('open'); setTimeout(() => root.remove(), 200); };
  const saved = load(c.host.id); void loadWarArt(); const p0 = await intro(root, c.host, saved);
  if (!p0) { close(); return 'left'; }
  await loadWarArt();
  const lv: Level = c.host.level, id = c.host.id;
  const s: State = p0 === 'resume' ? saved!.s : newTable(lv, c.host.style, c.others[0].style, c.others[1].style);
  const NAME = ['You', c.others[0].name, c.host.name, c.others[1].name];
  store(id, { s });

  root.innerHTML = `
    <div class="wr-top"><span class="wr-round"></span><span class="wr-turn"></span><button class="tb-quit">Leave</button></div>
    <div class="wr-field"><canvas></canvas>
      <div class="wr-ranks mg-panel"></div><div class="wr-info mg-panel"></div>
      <div class="wr-hand"></div><button class="wr-end mg-panel">End turn</button><div class="wr-toast"></div></div>`;
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const field = $('.wr-field'), canvas = $<HTMLCanvasElement>('canvas'), g = canvas.getContext('2d')!;
  const ranks = $('.wr-ranks'), info = $('.wr-info'), handEl = $('.wr-hand'), endBtn = $<HTMLButtonElement>('.wr-end'), toastEl = $('.wr-toast');
  let sel: Piece | null = null, dropK: Kind | null = null, spots: Spot[] = [], guarded: Piece[] = [], busy = false, left = false, focus: { x: number; y: number }[] = [];
  const toast = (h: string) => { toastEl.innerHTML = h; toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show'); };

  // ---------- questions ----------
  const usedNow = () => new Set(s.asked.slice(-8));
  /** A missed word comes back after three others; otherwise the review picks. */
  const nextWord = (): Vocab => {
    const back = s.missed.find(id => !s.asked.slice(-3).includes(id));
    const v = back && Math.random() < 0.6 ? VOC.get(back)! : c.word(usedNow());
    s.asked = [...s.asked, v.id].slice(-40); return v;
  };
  const modal = document.createElement('div'); modal.className = 'wr-modal'; field.appendChild(modal);
  const openModal = (html: string) => { modal.innerHTML = `<div class="wr-box mg-panel">${html}</div>`; modal.classList.add('open'); return modal.querySelector<HTMLElement>('.wr-box')!; };
  const closeModal = () => { modal.classList.remove('open'); modal.innerHTML = ''; };
  const tap = (box: HTMLElement, q: string) => new Promise<HTMLElement>(r => { const f = (e: Event) => { const b = (e.target as HTMLElement).closest<HTMLElement>(q); if (b) { box.removeEventListener('click', f); r(b); } }; box.addEventListener('click', f); });
  const ASK: Record<Step, string> = { hear: 'Listen. What does it mean?', write: 'Which one did you hear?', mean: 'What does this mean?', read: 'Type how it’s read.', recall: 'Which word is this?', use: 'Type it the way it fits here.' };

  /** One question. A right answer says nothing more if another step on the same word follows. */
  const ask = async (v: Vocab, st: Step, head: string, step: number, of: number, quiet: boolean): Promise<boolean> => {
    const typed = TYPED.includes(st), dots = of > 1 ? `<span class="wr-dots">${Array.from({ length: of }, (_, i) => `<i class="${i < step ? 'on' : i === step ? 'now' : ''}"></i>`).join('')}</span>` : '';
    const audio = st === 'hear' || st === 'write';
    const show = audio ? '<button class="wr-play" aria-label="Play again">♪ Play again</button>'
      : st === 'recall' ? `<div class="wr-en">${esc(gloss(v))}</div>`
      : st === 'use' ? `<div class="wr-sent" lang="ja">${ja(v.bl!.pre)}<span class="gap">＿＿</span>${ja(v.bl!.post)}</div><div class="wr-tr">${esc(v.bl!.en)}</div><div class="wr-tr">Word: <span lang="ja">${esc(v.w)}</span></div>`
      : `<div class="wr-word" lang="ja">${esc(v.w)}</div>`;
    const opts = typed ? [] : choices(v, st), jaOpts = st === 'write' || st === 'recall';
    const box = openModal(`<div class="wr-head"><span>${head}</span>${dots}</div><div class="wr-q"><div class="wr-ask">${ASK[st]}</div>${show}</div>
      <div class="wr-a">${typed ? '<div class="wr-type empty" lang="ja">type in kana</div><button class="wr-skip">I don’t know</button>' : `<div class="wr-opts">${opts.map((o, i) => `<button class="wr-opt${jaOpts ? ' ja' : ''}" data-i="${i}" ${jaOpts ? 'lang="ja"' : ''}>${esc(jaOpts ? o.w : gloss(o))}</button>`).join('')}</div>`}</div>`);
    box.classList.toggle('typed', typed);
    if (audio) {
      let voice: string | undefined; const play = () => void say(v.w, { avoid: voice }).then(x => { voice = x; void warmReplay(v.w, x); }).catch(() => undefined);
      play(); box.querySelector('.wr-play')!.addEventListener('click', play);
    }
    if (location.search.includes('test')) (window as unknown as { __warQ: unknown }).__warQ = { st, i: opts.indexOf(v), w: v.w };
    const t0 = performance.now(); let ok: boolean, theirs = '';
    if (typed) {
      const fieldEl = box.querySelector<HTMLElement>('.wr-type')!;
      const a = await new Promise<string>(r => {
        const k = flickKeyboard({ onChange: x => { fieldEl.textContent = x || 'type in kana'; fieldEl.classList.toggle('empty', !x); }, onSubmit: x => { if (x.trim()) { k.destroy(); r(x.trim()); } }, maxLength: 14 });
        box.querySelector('.wr-a')!.insertBefore(k.el, box.querySelector('.wr-skip'));
        box.querySelector('.wr-skip')!.addEventListener('click', () => { k.destroy(); r(''); });
      });
      theirs = a; ok = !!a && typedOk(v, st, a); if (!a) fieldEl.style.display = 'none'; fieldEl.classList.add(ok ? 'right' : 'wrong');
      box.querySelector('.wr-skip')?.remove();
    } else {
      const b = await tap(box, '.wr-opt'), i = Number(b.dataset.i), r = opts.indexOf(v); ok = i === r;
      box.querySelectorAll<HTMLButtonElement>('.wr-opt').forEach((o, k) => { o.disabled = true; o.classList.add(k === r ? 'right' : k === i ? 'wrong' : 'dim'); });
      if (!ok) theirs = jaOpts ? `${opts[i].w} is read ${opts[i].r}: ${gloss(opts[i])}` : `${gloss(opts[i])} is ${opts[i].w} (${opts[i].r})`;
    }
    const ms = performance.now() - t0;
    c.record({ parts: [{ key: keyOf(v, st), ok, sig: `warlords-${st}` }], mode: typed ? 'typed' : 'choice', ms });
    s.tries++; if (ok) { s.hits++; s.missed = s.missed.filter(x => x !== v.id); } else if (!s.missed.includes(v.id)) s.missed.push(v.id);
    if (ok && quiet) { await wait(550); return true; }
    const correct = st === 'read' ? v.r : st === 'use' ? v.bl!.ans : '';
    box.querySelector('.wr-a')!.insertAdjacentHTML('beforeend', `<div class="wr-card"><b class="${ok ? 'good' : 'bad'}">${ok ? 'Right' : correct ? `It’s <span lang="ja">${esc(correct)}</span>` : 'Not quite'}</b>
      <div><span class="w" lang="ja">${ja(v.fur)}</span> ${esc(gloss(v))}</div>
      ${!ok && theirs && !typed ? `<small>${esc(theirs)}</small>` : ''}${!ok && v.bl ? `<small><span lang="ja">${esc(sentence(v))}</span><br>${esc(v.bl.en)}</small>` : ''}
      ${ok ? '' : '<button class="wr-go mg-panel">Continue</button>'}</div>`);
    box.classList.remove('typed'); if (!ok) box.classList.add('review');
    if (ok) await wait(900); else { if (!audio) void say(v.w).catch(() => undefined); await tap(box, '.wr-go'); }
    return ok;
  };
  /** The player's attack or claim: one right answer wins it; going on risks it for a promotion. A general needs the lot. */
  const challenge = async (v: Vocab, head: string, p: Piece, need: number): Promise<{ ok: boolean; promote: boolean }> => {
    const L0 = ladder(v, c.recall), L = L0.length < need ? ladder(v, c.recall, Math.random, 'ear') : L0, n = Math.min(need, L.length); let ok = true;
    for (let i = 0; i < n && ok; i++) ok = await ask(v, L[i], head, i, n, need < 3 || i < n - 1);
    if (!ok) { closeModal(); return { ok: false, promote: false }; }
    const canGo = L.length > n && !p.pro && p.k !== 'taisho';
    if (need < 3) {
      if (!canGo) { closeModal(); return { ok: true, promote: false }; }
      const more = L.length - n;
      const box = openModal(`<div class="wr-head"><span>${head}</span></div><div class="wr-q"><b class="good">Right!</b><div class="wr-ask">Stop here, or keep going with the same word?</div></div>
        <div class="wr-a wr-two"><button class="wr-opt" data-c="stop"><b>Take it</b><small>It’s yours now</small></button><button class="wr-opt go" data-c="go"><b>Go on</b><small>${more} more right promotes your <span lang="ja">${KINDS[p.k].ja}</span>. Miss and you lose this one too.</small></button></div>`);
      if ((await tap(box, '.wr-opt')).dataset.c === 'stop') { closeModal(); return { ok: true, promote: false }; }
    }
    for (let i = n; i < L.length && ok; i++) ok = await ask(v, L[i], head, i, L.length, i < L.length - 1);
    closeModal(); return { ok, promote: ok && canGo };
  };
  const longWord = () => { let v = nextWord(); for (let i = 0; i < 6 && !(v.bl && hasKanji(v.w)); i++) v = nextWord(); return v; };

  // ---------- drawing ----------
  let W = 0, H = 0, dpr = 1, A = 30, CX = 0, CY = 0, raf = 0, boardKey = ''; const board = document.createElement('canvas');
  const pos = new Map<number, { x: number; y: number }>(), bursts: { x: number; y: number; t: number; c: string }[] = [], trails: { a: { x: number; y: number }; b: { x: number; y: number }; t: number }[] = [];
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = root.clientWidth; H = root.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    A = Math.min(W / (N * 2 + 2), H / (N + 2.15)); CX = W / 2; CY = (W > H ? A * 1.1 + (H - A * (N + 2.15)) / 2 : H * 0.42 - (N * A) / 2); clearWarCache(); boardKey = '';
  };
  resize(); window.addEventListener('resize', resize);
  const P = (x: number, y: number) => ({ x: CX + (x - y) * A, y: CY + (x + y) * A * 0.5 });          // a tile's top corner
  const mid = (x: number, y: number) => ({ x: CX + (x - y) * A, y: CY + (x + y + 1) * A * 0.5 });
  const quad = (x: number, y: number, inset = 0) => { const a = P(x, y), i = inset * A; g.beginPath(); g.moveTo(a.x, a.y + i * 0.5); g.lineTo(a.x + A - i, a.y + A * 0.5); g.lineTo(a.x, a.y + A - i * 0.5); g.lineTo(a.x - A + i, a.y + A * 0.5); g.closePath(); };
  const block = (x: number, y: number, h: number, w: number, top: string, l: string, r: string) => {
    const m = mid(x, y), hw = A * w, hh = hw * 0.5; const f = (pts: number[][], c0: string) => { g.fillStyle = c0; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fill(); };
    f([[m.x - hw, m.y], [m.x, m.y + hh], [m.x, m.y + hh - h], [m.x - hw, m.y - h]], l); f([[m.x + hw, m.y], [m.x, m.y + hh], [m.x, m.y + hh - h], [m.x + hw, m.y - h]], r);
    f([[m.x, m.y - hh - h], [m.x + hw, m.y - h], [m.x, m.y + hh - h], [m.x - hw, m.y - h]], top);
  };
  const JF = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
  const koma = (cx: number, cy: number, w: number, k: Kind, side: Seat, pro: boolean, faded: boolean) => {      // a standing shogi piece
    const h = w * 1.22, b = cy, path = (dx: number, dy: number) => { g.beginPath(); g.moveTo(cx + dx, b - h + dy); g.lineTo(cx + w * 0.38 + dx, b - h * 0.8 + dy); g.lineTo(cx + w * 0.5 + dx, b + dy); g.lineTo(cx - w * 0.5 + dx, b + dy); g.lineTo(cx - w * 0.38 + dx, b - h * 0.8 + dy); g.closePath(); };
    g.globalAlpha = faded ? 0.62 : 1;
    path(w * 0.09, -w * 0.05); g.fillStyle = DARK[side]; g.fill();
    path(0, 0); g.fillStyle = pro ? '#fbe6b4' : '#e9c893'; g.fill(); g.strokeStyle = COL[side]; g.lineWidth = Math.max(2, w * 0.09); g.stroke();
    g.fillStyle = pro ? '#c02a1e' : '#22160c'; g.font = `bold ${Math.round(w * 0.62)}px ${JF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(KINDS[k].mark, cx, b - h * 0.4); g.textBaseline = 'alphabetic';
    g.globalAlpha = 1;
  };
  const draw = (now: number) => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const bk = s.land.join();
    if (bk !== boardKey) { boardKey = bk; board.width = canvas.width; board.height = canvas.height; const q = board.getContext('2d')!; q.setTransform(dpr, 0, 0, dpr, 0, 0); paintBoard(q, N, A, P, s.land); }
    g.drawImage(board, 0, 0, W, H);
    for (const f of focus) { quad(f.x, f.y, 0.08); g.strokeStyle = '#fff3c8'; g.lineWidth = 2.5; g.stroke(); }
    const pulse = 0.55 + 0.25 * Math.sin(now / 220);
    for (const q of spots) {
      quad(q.x, q.y, 0.12); const t = townAt(s, q.x, q.y), gold = !q.take && t && t.owner !== 0 && !dropK;
      const hc = q.take ? '#ff5a45' : gold ? '#ffd040' : '#f4fff0'; g.globalAlpha = pulse; g.fillStyle = hc; g.fill(); g.globalAlpha = 1; g.strokeStyle = hc; g.lineWidth = 2.5; g.stroke();
    }
    if (sel) { quad(sel.x, sel.y, 0.05); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
    // everything standing on the board, back to front
    const items: { d: number; f: () => void }[] = [];
    const art = warArtReady(), over: (() => void)[] = [];
    s.rock.forEach((r, i) => { if (!r) return; const x = i % N, y = Math.floor(i / N), m = mid(x, y); items.push({ d: x + y, f: () => art ? drawArt(g, (x * 3 + y) & 1 ? 'rock1' : 'rock2', UNOWNED, m.x, m.y + A * 0.44, A * 1.72, dpr) : block(x, y, A * 0.5, 0.7, '#8b8f99', '#5b5e66', '#70747d') }); });
    for (const t of s.towns) items.push({ d: t.x + t.y - 0.1, f: () => {
      const m = mid(t.x, t.y), on = pieceAt(s, t.x, t.y), seat = t.owner ?? UNOWNED, name: ArtName = t.castle ? 'castle' : (t.x * 3 + t.y) & 1 ? 'town1' : 'town2';
      if (!art) block(t.x, t.y, A * 0.14, 0.8, t.owner === null ? '#b8ab94' : COL[t.owner], '#7d7261', '#948874');
      else drawArt(g, name, seat, m.x, m.y + (on ? A * 0.16 : A * 0.46), A * (on ? 1.5 : t.castle ? 1.7 : 1.8), dpr);          // the town stands back when someone is in it
      over.push(() => {
        const tag = (txt: string, bg: string, fg: string) => { g.font = `bold ${Math.round(Math.max(11, A * 0.38))}px ${JF}`; g.textAlign = 'center'; const w = g.measureText(txt).width + 9, hh = Math.max(14, A * 0.5), y = m.y + A * 0.3; g.fillStyle = bg; g.beginPath(); g.roundRect(m.x - w / 2, y, w, hh, 4); g.fill(); g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(txt, m.x, y + hh / 2 + 0.5); g.textBaseline = 'alphabetic'; };
        if (t.owner === 0 && t.word) { if (!t.restless) tag(VOC.get(t.word)?.w ?? '', 'rgba(16,12,20,.86)', '#f2e9d6'); }
        else if (t.gift && !t.given.includes(0)) tag('+' + KINDS[t.gift].mark, '#f0c860', '#1a1208');
        if (t.restless) { const r = A * 0.36, x = m.x + (on ? A * 0.62 : 0), y = m.y - A * 1.25 - Math.abs(Math.sin(now / 200)) * 4; g.fillStyle = '#ff5a45'; g.strokeStyle = '#3a0d08'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = `bold ${Math.round(r * 1.5)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', x, y + 1); g.textBaseline = 'alphabetic'; }
      });
    } });
    for (const p of s.pieces) {
      const v = pos.get(p.id) ?? { x: p.x, y: p.y }; v.x += (p.x - v.x) * 0.22; v.y += (p.y - v.y) * 0.22; if (Math.abs(p.x - v.x) + Math.abs(p.y - v.y) < 0.01) { v.x = p.x; v.y = p.y; } pos.set(p.id, v);
      items.push({ d: v.x + v.y, f: () => {
        const m = mid(v.x, v.y), hop = Math.hypot(p.x - v.x, p.y - v.y) > 0.02 ? A * 0.25 : 0, tired = p.side === 0 && s.cur === 0 && !busy && !canAct(s, p), w = A * (p.k === 'taisho' ? 1.16 : 1.04);
        const ring = (c: string, k: number) => { g.strokeStyle = c; g.lineWidth = 3.5; g.beginPath(); g.ellipse(m.x, m.y + A * 0.06, A * 0.84 * k, A * 0.44 * k, 0, 0, Math.PI * 2); g.stroke(); };
        g.fillStyle = 'rgba(0,0,0,.32)'; g.beginPath(); g.ellipse(m.x + A * 0.12, m.y + A * 0.14, A * 0.68, A * 0.32, 0, 0, Math.PI * 2); g.fill();
        if (spots.some(q => q.take === p)) ring('#ff5a45', 1 + 0.07 * Math.sin(now / 180));
        if (guarded.includes(p)) ring('#9fd0ff', 1);
        if (!art) { koma(m.x, m.y + A * 0.2 - hop, A * (p.k === 'taisho' ? 1.02 : 0.9), p.k, p.side, p.pro, tired); return; }
        drawArt(g, artOf(p.k, p.pro), p.side, m.x, m.y + A * 0.37 - hop, w, dpr, tired);
        over.push(() => {                               // its kanji, on the corner of the base, never hidden by whoever stands in front
          const r = Math.max(6.5, A * 0.225), bx = m.x - A * 0.36, by = m.y + A * 0.2 - hop;
          g.fillStyle = tired ? '#3a3440' : p.pro ? '#f3cf72' : DARK[p.side]; g.strokeStyle = tired ? '#7d7686' : p.pro ? '#6b1d14' : '#f4e7cc'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(bx - r, by - r, r * 2, r * 2, 3); g.fill(); g.stroke();
          g.fillStyle = tired ? '#a59db0' : p.pro ? '#8f1d12' : '#fff6e2'; g.font = `bold ${Math.round(r * 1.55)}px ${JF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(KINDS[p.k].mark, bx, by + 0.5); g.textBaseline = 'alphabetic';
        });
      } });
    }
    items.sort((a, b) => a.d - b.d).forEach(i => i.f()); over.forEach(f => f());
    for (const q of spots) { quad(q.x, q.y, 0.12); g.globalAlpha = 0.7; g.strokeStyle = q.take ? '#ff5a45' : '#f4fff0'; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1; }
    for (const tr of [...trails]) { const k = (now - tr.t) / 450; if (k > 1) { trails.splice(trails.indexOf(tr), 1); continue; } const a = mid(tr.a.x, tr.a.y), b = mid(tr.b.x, tr.b.y), x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k - A * 0.5 - Math.sin(k * Math.PI) * A; g.fillStyle = '#fff1c0'; g.beginPath(); g.arc(x, y, A * 0.14, 0, Math.PI * 2); g.fill(); }
    for (const b of [...bursts]) { const k = (now - b.t) / 500; if (k > 1) { bursts.splice(bursts.indexOf(b), 1); continue; } if (k < 0) continue; const m = mid(b.x, b.y); g.globalAlpha = 1 - k; g.strokeStyle = b.c; g.lineWidth = 4; g.beginPath(); g.ellipse(m.x, m.y - A * 0.3, A * (0.4 + k * 1.1), A * (0.3 + k * 0.8), 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);

  // ---------- panels ----------
  let handHtml = ''; const hint = document.createElement('div'); hint.className = 'wr-hint'; field.appendChild(hint);
  /** Why a captured piece can't be placed right now, or null if it can. */
  const dropBlock = (): string | null => s.cur !== 0 || busy ? 'Wait for your turn' : s.left <= 0 ? 'No moves left. End your turn, then place it next turn.' : !dropSpots(s, 0).length ? 'No empty tiles on your land. Take more land first.' : null;
  const hud = () => {
    $('.wr-round').textContent = `Round ${s.round} of ${ROUNDS}`;
    $('.wr-turn').innerHTML = s.cur === 0 ? (s.bonus !== null ? '<b>Strike again for free</b>' : `<b>Your turn</b> · ${s.left} move${s.left === 1 ? '' : 's'} left`) : `<span style="color:${COL[s.cur]}">${NAME[s.cur]}’s turn</span>`;
    ranks.innerHTML = ([0, 1, 2, 3] as Seat[]).map(q => ({ q, n: landOf(s, q) })).sort((a, b) => Number(s.out[a.q]) - Number(s.out[b.q]) || b.n - a.n).map(r => `<div class="${s.out[r.q] ? 'out' : ''}"><i style="background:${COL[r.q]}"></i><span>${NAME[r.q]}</span><b>${s.out[r.q] ? 'out' : r.n}</b></div>`).join('');
    const count = new Map<Kind, number>(); s.hands[0].forEach(k => count.set(k, (count.get(k) ?? 0) + 1));
    const can = dropBlock() === null;
    const html = count.size ? `<small></small><div>${[...count].map(([k, n]) => `<button class="wr-chip" data-k="${k}" lang="ja">${artHtml(k, 50)}<b>${KINDS[k].mark}</b>${n > 1 ? `<em>${n}</em>` : ''}</button>`).join('')}</div>` : '';
    if (html !== handHtml) { handEl.innerHTML = handHtml = html; }        // left alone when unchanged, so a finger already on a piece isn't interrupted
    const note = handEl.querySelector('small'); if (note) note.innerHTML = dropK ? 'Now tap a glowing tile' : can ? 'Captured pieces: tap one, or drag it onto your land' : s.cur !== 0 || busy ? 'Captured pieces' : 'Captured pieces: you can place these <b>next turn</b>';
    handEl.classList.toggle('off', !can); handEl.querySelectorAll<HTMLElement>('.wr-chip').forEach(b => b.classList.toggle('on', b.dataset.k === dropK));
    hint.innerHTML = dropK ? `Tap a glowing tile to place your ${nm(dropK)}` : ''; hint.classList.toggle('show', !!dropK); if (dropK) toastEl.classList.remove('show');
    endBtn.disabled = busy || s.cur !== 0; endBtn.classList.toggle('ready', !busy && s.cur === 0 && s.left === 0 && s.bonus === null && !s.towns.some(t => t.restless));
    const t = sel && townAt(s, sel.x, sel.y);
    const tough = sel && sel.side === 2 && s.tough.includes(sel.k);
    info.innerHTML = sel ? `${tough ? `<span class="red">${NAME[2]}’s ${KINDS[sel.k].ja} takes 2 right answers to capture.</span><br>` : ''}<b><span lang="ja">${KINDS[sel.k].ja}</span>${sel.pro ? ' (promoted)' : ''}</b> ${KINDS[sel.k].en}${sel.pro ? ` ${KINDS[sel.k].pro}` : ''}${guarded.length ? ' <span class="blue">Circled pieces are guarded: take the <span lang="ja">鎧武者</span> first.</span>' : ''}${sel.side === 0 && canAct(s, sel) && t && t.owner !== 0 ? ' <span class="gold">Tap the town again to claim it.</span>' : ''}`
      : dropK ? `<b lang="ja">${KINDS[dropK].ja}</b> ${KINDS[dropK].en} Placing it uses one move.`
      : s.cur === 0 && s.towns.some(x => x.restless) ? '<span class="red">A town is restless.</span> Tap it and answer its word before you end your turn, or you’ll lose it.'
      : '';
    info.style.display = info.innerHTML ? '' : 'none';
  };
  const clear = () => { sel = null; dropK = null; spots = []; guarded = []; };
  const select = (p: Piece) => { clear(); sel = p; if (p.side !== 0 || canAct(s, p)) { const r = reach(s, p); spots = r.spots; guarded = p.side === 0 ? r.guarded : []; } hud(); };
  const boom = (x: number, y: number, col = '#fff', delay = 0) => bursts.push({ x, y, t: performance.now() + delay, c: col });
  const nm = (k: Kind) => `<span lang="ja">${KINDS[k].ja}</span>`;

  // ---------- the player's actions ----------
  const act = async (f: () => Promise<void>) => { if (busy) return; busy = true; clear(); hud(); await f(); busy = false; if (left) return; store(id, { s }); if (s.over) { finish(); return; } const b = s.bonus !== null ? byId(s, s.bonus) : null; if (b) { select(b); if (!spots.some(q => q.take)) { s.bonus = null; clear(); } } hud(); };
  const claim = async (p: Piece, free: boolean) => {
    const t = claimable(s, p)!, v = nextWord(), r = await challenge(v, t.castle ? 'Claim the castle' : 'Claim the town', p, 1), gift = r.ok && t.gift && !t.given.includes(0) ? t.gift : null;
    doClaim(s, p.id, r.ok, free, v.id); if (r.promote) p.pro = true;
    if (r.ok) { boom(p.x, p.y, COL[0]); toast(`<b class="good">The town is yours</b>${gift ? ` · ${nm(gift)} joins you` : ''}${r.promote ? ` · ${nm(p.k)} promoted!` : ''}`); }
    else toast('<b class="bad">Not yet</b> · tap the town again next turn to retry');
  };
  const goTo = (p: Piece, q: Spot) => act(async () => {
    if (q.take) {
      const e = q.take, gen = e.k === 'taisho', need = answersFor(s, e), r = await challenge(need > 1 ? longWord() : nextWord(), gen ? `Take ${NAME[e.side]}’s general: ${need} right in a row` : `Capture the ${nm(e.k)}${need > 1 ? `: ${need} right in a row` : ''}`, p, need);
      if (r.ok) { if (p.k === 'yumi' || p.k === 'zutsu') trails.push({ a: { x: p.x, y: p.y }, b: { x: e.x, y: e.y }, t: performance.now() }); boom(e.x, e.y, '#ffd76a'); }
      doTake(s, p.id, e.id, r.ok); if (r.promote) { p.pro = true; boom(p.x, p.y, '#ff8a70', 250); }
      toast(r.ok ? (gen ? `<b class="good">${NAME[e.side]} is out!</b>` : `<b class="good">Captured</b> · ${nm(e.k)} is yours${s.left > 0 ? ': drag it onto your land' : ' to place next turn'}${r.promote ? ` · ${nm(p.k)} promoted!` : ''}`) : '<b class="bad">The attack failed</b>');
      await wait(350);
    } else { doMove(s, p.id, q.x, q.y); await wait(320); }
    if (!s.over && byId(s, p.id) && claimable(s, p)) await claim(p, true);
  });
  const calm = (t: Town) => act(async () => {
    const v = VOC.get(t.word!) ?? nextWord(), L = ladder(v, c.recall), st = L[Math.floor(Math.random() * L.length)], ok = await ask(v, st === 'write' ? 'hear' : st, 'Calm the restless town', 0, 1, false); closeModal();
    s.asked = [...s.asked, v.id].slice(-40); settle(s, t, ok); toast(ok ? '<b class="good">The town settles</b> · it’ll stay calm for longer now' : '<b class="bad">The town breaks away</b>');
  });
  canvas.addEventListener('pointerdown', ev => {
    if (busy || s.cur !== 0 || s.over) return;
    const r = canvas.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    const u = (mx - CX) / A, w = (my - CY) / (A * 0.5), tx = Math.floor((u + w) / 2), ty = Math.floor((w - u) / 2);
    // pieces stand taller than their tile: a tap on one counts as its tile, unless the tile under the finger is a choice
    const body = [...s.pieces].sort((a, b) => b.x + b.y - a.x - a.y).find(p => { const m = mid(p.x, p.y); return Math.abs(mx - m.x) < A * 0.5 && my < m.y + A * 0.3 && my > m.y - A * 1.35; });
    const hitSpot = (x: number, y: number) => spots.find(q => q.x === x && q.y === y);
    const under = hitSpot(tx, ty), high = !!body && my < mid(body.x, body.y).y - A * 0.55;       // on a tall piece's head, a glowing tile behind it wins
    const spot = (high && under) || (body && hitSpot(body.x, body.y)) || under;
    if (dropK) { const q = spot ?? spotNear(mx, my); if (q) { place(q); return; } if (!body) { toast('Pick one of the glowing tiles'); return; } }
    if (sel && sel.side === 0 && spot && canAct(s, sel)) { void goTo(sel, spot); return; }
    const p = body ?? pieceAt(s, tx, ty), t = townAt(s, p?.x ?? tx, p?.y ?? ty);
    if (t?.restless) { void calm(t); return; }
    if (p && sel === p && p.side === 0 && canAct(s, p) && claimable(s, p)) { void act(() => claim(p, false)); return; }
    if (p && sel !== p) select(p); else { clear(); hud(); }
  });
  /** The glowing tile under (or right beside) a point, so a slightly missed tap still counts. */
  const spotNear = (mx: number, my: number): Spot | undefined => {
    let best: Spot | undefined, bd = A * 0.95;
    for (const q of spots) { const m = mid(q.x, q.y), d = Math.hypot(mx - m.x, (my - m.y) * 2); if (d < bd) { bd = d; best = q; } } return best;
  };
  const place = (q: Spot) => { const k = dropK!; void act(async () => { doDrop(s, k, q.x, q.y); boom(q.x, q.y, COL[0]); toast(`${nm(k)} joins your army`); await wait(200); }); };
  // a captured piece: tap it and then a tile, or drag it straight onto the board
  let held: { k: Kind; x: number; y: number; was: boolean; ghost: HTMLElement | null } | null = null;
  handEl.addEventListener('pointerdown', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.wr-chip'); if (!b || s.over) return;
    const why = dropBlock(); if (why) { toast(why); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); return; }
    const k = b.dataset.k as Kind, was = dropK === k; clear(); dropK = k; spots = dropSpots(s, 0); held = { k, x: e.clientX, y: e.clientY, was, ghost: null }; hud();
  });
  const dragMove = (e: PointerEvent) => {
    if (!held) return;
    if (!held.ghost && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 12) { const h = held.ghost = document.createElement('div'); h.className = 'wr-chip wr-ghost'; h.innerHTML = `${artHtml(held.k, 50)}<b>${KINDS[held.k].mark}</b>`; root.appendChild(h); }
    if (held.ghost) { held.ghost.style.left = `${e.clientX}px`; held.ghost.style.top = `${e.clientY}px`; const r = canvas.getBoundingClientRect(), q = spotNear(e.clientX - r.left, e.clientY - r.top); focus = q ? [q] : []; }
  };
  const dragEnd = (e: PointerEvent) => {
    if (!held) return; const h = held; held = null; focus = [];
    if (h.ghost) { h.ghost.remove(); const r = canvas.getBoundingClientRect(), q = e.type === 'pointerup' ? spotNear(e.clientX - r.left, e.clientY - r.top) : undefined; if (q) place(q); }
    else if (h.was) { clear(); hud(); }                                    // tapping the chosen piece again puts it back
  };
  window.addEventListener('pointermove', dragMove); window.addEventListener('pointerup', dragEnd); window.addEventListener('pointercancel', dragEnd);
  endBtn.addEventListener('click', () => { if (!busy && s.cur === 0) void act(async () => { const lost = endTurn(s); if (lost.length) { toast('<b class="bad">A restless town broke away</b>'); await wait(900); } await rivals(); }); });

  // ---------- rivals ----------
  const defend = async (p: Piece, e: Piece): Promise<boolean> => {       // the player answers: true = the piece holds
    const hard = s.skills[p.side], gen = e.k === 'taisho', head = `${NAME[p.side]}’s ${nm(p.k)} attacks your ${nm(e.k)}!`;
    const once = async (h: string) => { const v = nextWord(), L = ladder(v, c.recall); const st = hard > 0.7 && L[1] === 'read' ? 'read' : L[0]; const ok = await ask(v, st, h, 0, 1, false); closeModal(); return ok; };
    return await once(head) || (gen && await once('Your general is cornered. Last chance!'));
  };
  const rivals = async () => {
    while (s.cur !== 0 && !s.over && !left) {
      hud(); let hits = 0; const max = s.cur === 2 ? LEVELS[lv].hits : 1;
      for (let i = 0; i < 8 && !s.over && !left; i++) {
        const me = s.cur, a = chooseAct(s, Math.random, { hitPlayer: hits < max }); if (!a) break;
        if (a.t === 'drop') { doDrop(s, a.k, a.x, a.y); focus = [{ x: a.x, y: a.y }]; boom(a.x, a.y, COL[me]); }
        else {
          const p = byId(s, a.id)!, from = { x: p.x, y: p.y };
          if (a.t === 'take') {
            const e = byId(s, a.target)!, to = { x: e.x, y: e.y }; focus = [from, to]; await wait(420); let ok: boolean;
            if (e.side === 0) { hits++; ok = !(await defend(p, e)); if (left) return; toast(ok ? `<b class="bad">${NAME[me]} took your ${nm(e.k)}</b>` : `<b class="good">Your ${nm(e.k)} holds!</b>`); } else ok = Math.random() < rivalOdds(s, me, e.side);
            if (ok || p.k === 'yumi' || p.k === 'zutsu') if (p.k === 'yumi' || p.k === 'zutsu') trails.push({ a: from, b: to, t: performance.now() });
            boom(to.x, to.y, ok ? '#ff5a45' : '#9fd0ff', p.k === 'yumi' || p.k === 'zutsu' ? 400 : 0);
            const wasGen = e.k === 'taisho'; doTake(s, p.id, e.id, ok); if (ok && wasGen && e.side !== 0) toast(`<b>${NAME[me]} knocked out ${NAME[e.side]}!</b>`);
          } else {
            if (a.t === 'move') { doMove(s, a.id, a.x, a.y); focus = [from, { x: a.x, y: a.y }]; }
            if (claimable(s, p)) { const ok = Math.random() < claimOdds(s, me); await wait(260); const mine = townAt(s, p.x, p.y)!.owner === 0; doClaim(s, p.id, ok, a.t === 'move'); if (ok) { boom(p.x, p.y, COL[me]); if (mine) toast(`<b class="bad">${NAME[me]} took one of your towns</b>`); } }
          }
        }
        hud(); await wait(620);
      }
      focus = []; if (!s.over) endTurn(s);
    }
    if (!s.over && s.towns.some(t => t.restless)) toast('<b class="bad">A town is restless</b> · tap it to answer');
  };

  let done!: (o: WarOutcome) => void; const result = new Promise<WarOutcome>(r => { done = r; });
  const bye = (o: WarOutcome) => { left = true; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('pointermove', dragMove); window.removeEventListener('pointerup', dragEnd); window.removeEventListener('pointercancel', dragEnd); close(); done(o); };
  $('.tb-quit').addEventListener('click', () => { if (!s.over) bye('left'); });       // saved at the last completed action
  const finish = () => {
    store(id, null); hud(); const won = s.winner === 0, end = document.createElement('div'); end.className = 'tb-end'; if (won) addWin(id); const say_ = won ? c.host.loses : c.host.wins;
    const why = s.out[0] ? 'Your general was captured.' : won && s.out.slice(1).every(Boolean) ? 'Every rival general has fallen.' : won ? `You hold the most land: ${landOf(s, 0)} tiles.` : landOf(s, s.winner!) === landOf(s, 0) ? `${NAME[s.winner!]} tied you at ${landOf(s, 0)} tiles, and a tie goes to the rival. So close!` : `${NAME[s.winner!]} holds the most land: ${landOf(s, s.winner!)} tiles to your ${landOf(s, 0)}.`;
    const list = s.missed.map(id => VOC.get(id)!).filter(Boolean).slice(0, 12);
    end.innerHTML = `<div class="tb-etitle ${won ? 'win' : 'loss'}">${won ? 'Victory' : 'Defeat'}</div><div class="wr-line"><img src="art/npc/${c.host.art}-se-idle.webp" alt=""><div><span lang="ja">${ja(say_.ja)}</span><small>${say_.en}</small></div></div><div class="tb-estats mg-panel">${why} Answered ${s.hits} of ${s.tries} right.</div>
      ${list.length ? `<div class="tb-emiss mg-panel"><b>Words to look at again</b>${list.map(v => `<div><span lang="ja">${esc(v.w)}</span> ${esc(v.r)} · ${esc(gloss(v))}</div>`).join('')}</div>` : ''}<button class="tb-done mg-panel">Continue</button>`;
    root.appendChild(end); end.querySelector('.tb-done')!.addEventListener('click', () => bye(won ? 'win' : 'loss'));
  };
  if (location.search.includes('test')) (window as unknown as { __war: unknown }).__war = { s, tile: (x: number, y: number) => { const m = mid(x, y), r = canvas.getBoundingClientRect(); return { x: r.left + m.x, y: r.top + m.y }; }, busy: () => busy, hud, end: () => { endTurn(s); finish(); }, spots: () => spots, guard: (p: Piece) => guardOf(s, p) };
  hud(); if (s.cur !== 0) void act(rivals);
  return result;
}

// Tower battle (review game, prototype): a one-lane samurai battle against a town challenger, fuelled by word rounds.
// Design (JP + ChatGPT, "Yomu game design feedback (8)/(9)"; lane and anti-snowball rules agreed 24 Dec):
//  • You spend currency to send units; they always set out from your castle and walk the lane.
//  • Every 16 s both sides get +1. A word round runs every 16 s: one prompt, your six word tiles, 8 seconds to pick
//    every tile that fits. Right picks minus wrong picks is your score; the higher score wins +3 (+1 per tower you
//    have lost), a tie gives +1 each. The challenger answers the same round with a skill set by its difficulty.
//  • After each round the tiles show what fitted and why, so the review still happens at a fast pace.
//  • 3 minutes, then 1 minute of overtime with double passive income; then most towers taken, then most damage.
// Words come from the review generator (your learned words, weakest first). Placeholder art throughout.

import { ja } from '../ui/ui';
import type { GaeshiRow, GaeshiSpirit } from '../learning/generator';
import type { PartResult } from '../learning/outcome';
import { clap } from '../audio/voice';
import { TowerSim, AB, UNITS, UNIT, AI, aiDecide, aiRoundScore, roundReward, LANE, CAP, START, PASSIVE_EVERY, MATCH, OVERTIME, ROUND, ROUND_GAP, type Difficulty, type Side, type UnitId } from './towerSim';

export interface Challenger { name: string; title: string; diff: Difficulty }
export const CHALLENGERS: Challenger[] = [
  { name: 'Student', title: 'Easy', diff: 'easy' },
  { name: 'Office worker', title: 'Medium', diff: 'medium' },
  { name: 'Regular', title: 'Medium-hard', diff: 'medhard' },
  { name: 'Ramen master', title: 'Hard', diff: 'hard' },
];
export interface TowerInput { row: () => GaeshiRow; challenger?: Difficulty }
export interface TowerEvidence { parts: PartResult[]; mode: 'choice'; ms: number }
export interface TowerResult { outcome: 'win' | 'loss' | 'draw' | 'quit'; diff: Difficulty; roundsWon: number; rounds: number; evidence: TowerEvidence[] }

const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
const roundPrompt = (row: GaeshiRow) => {
  const body = row.prompt.replace(/^Banish the words written with\s*/, '').replace(/^Banish:\s*/, '');
  return row.kind === 'kanji' ? `Pick every word written with ${body}` : row.kind === 'reading' ? `Pick the words read: ${body}` : `Pick the words meaning: ${body}`;
};

/** Ask which challenger to face (prototype: all four at the shrine). */
function pickChallenger(root: HTMLElement): Promise<Difficulty | null> {
  return new Promise(res => {
    const el = document.createElement('div'); el.className = 'tb-pick';
    el.innerHTML = `<div class="tb-ptitle">Tower battle <small>prototype</small></div>
      <div class="tb-plist">${CHALLENGERS.map(c => `<button class="tb-ch mg-panel" data-d="${c.diff}"><b>${c.name}</b><span>${c.title}</span></button>`).join('')}</div>
      <div class="tb-rules mg-panel">Win word rounds to earn currency (<b>+3</b>, more if you've lost towers; <b>+1</b> every 16 s anyway). Spend it to send troops from your castle. Take the enemy 天守 to win.</div>
      <div class="tb-guide mg-panel">${UNITS.map(u => `<div><b lang="ja">${u.ja}</b><em>${u.cost}</em><span>${u.en}</span></div>`).join('')}</div>
      <button class="tb-back mg-panel">← Back</button>`;
    root.appendChild(el);
    el.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
      el.remove(); res(b.classList.contains('tb-back') ? null : b.dataset.d as Difficulty);
    });
  });
}

export async function towerBattle(c: TowerInput): Promise<TowerResult> {
  const root = document.createElement('div');
  root.id = 'tower';
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const close = () => { root.classList.remove('open'); setTimeout(() => root.remove(), 200); };
  const diff = c.challenger ?? await pickChallenger(root);
  if (!diff) { close(); return { outcome: 'quit', diff: 'easy', roundsWon: 0, rounds: 0, evidence: [] }; }
  const ch = CHALLENGERS.find(x => x.diff === diff)!, prof = AI[diff];

  root.innerHTML = `
    <div class="tb-top"><span class="tb-vs">You <i>vs</i> ${esc(ch.name)} · ${ch.title}</span><span class="tb-clock">3:00</span><button class="tb-quit">Leave</button></div>
    <div class="tb-round mg-panel"><div class="tb-rhead"><span class="tb-rq"></span><span class="tb-rscore"></span></div><div class="tb-tiles"></div><div class="tb-rbar"><i></i></div></div>
    <div class="tb-field"><canvas></canvas></div>
    <div class="tb-foot"><div class="tb-gold"><div class="tb-pips"></div><span class="tb-gnum"></span></div><div class="tb-cards">${UNITS.map(u =>
      `<button class="tb-card" data-u="${u.id}"><b lang="ja">${u.mark}</b><span lang="ja">${u.ja}</span><em>${u.cost}</em></button>`).join('')}</div></div>
    <div class="tb-count"><b></b><span></span></div><div class="tb-toast"></div>`;
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const canvas = $<HTMLCanvasElement>('canvas'), field = $('.tb-field'), g = canvas.getContext('2d')!;
  const tilesEl = $('.tb-tiles'), rq = $('.tb-rq'), rscore = $('.tb-rscore'), rbar = $<HTMLElement>('.tb-rbar i'), clock = $('.tb-clock');
  const pips = $('.tb-pips'), gnum = $('.tb-gnum'), toastEl = $('.tb-toast');
  pips.innerHTML = Array.from({ length: CAP }, () => '<i></i>').join('');

  const rand = Math.random, sim = new TowerSim(rand);
  const gold: [number, number] = [START, START];
  const plan = { holdUntil: 3 } as { next?: UnitId; holdUntil: number };
  let nextPassive = PASSIVE_EVERY, think = 1, cam = 30, roundsWon = 0, rounds = 0, quit = false;
  const evidence: TowerEvidence[] = [];
  if (location.search.includes('test')) (window as unknown as { __tower: unknown }).__tower = { sim, gold, speed: 1 };   // test harness
  const missed = new Map<string, GaeshiSpirit>();
  const toast = (h: string) => { toastEl.innerHTML = h; toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show'); };

  // ---------- word rounds ----------
  type RoundState = { row: GaeshiRow; picked: Set<number>; start: number; phase: 'live' | 'recap'; ai: number };
  let round: RoundState | null = null, nextRound = 5;
  const newRow = (): GaeshiRow => {
    let r = c.row();
    for (let i = 0; i < 4 && (r.spirits.filter(s => s.match).length < 2 || r.spirits.length < 5); i++) r = c.row();
    return r;
  };
  const showIdle = () => {
    rq.innerHTML = `<span class="dim">Next word round in <b class="tb-next">${Math.max(0, Math.ceil(nextRound - sim.t))}</b>s</span>`;
    rscore.textContent = ''; rbar.style.width = '0%'; root.classList.remove('live');
  };
  const startRound = () => {
    const row = newRow();
    round = { row, picked: new Set(), start: sim.t, phase: 'live', ai: aiRoundScore(prof, row.spirits.filter(s => s.match).length, rand) };
    rq.innerHTML = roundPrompt(row);
    rscore.textContent = '';
    tilesEl.innerHTML = row.spirits.map((s, i) => `<button class="tb-tile" data-i="${i}" lang="ja"><span>${row.show === 'fur' ? ja(s.fur) : esc(s.w)}</span></button>`).join('');
    root.classList.add('live');
  };
  tilesEl.addEventListener('pointerdown', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.tb-tile'); if (!b || !round || round.phase !== 'live') return;
    const i = Number(b.dataset.i);
    if (round.picked.has(i)) round.picked.delete(i); else round.picked.add(i);
    b.classList.toggle('on', round.picked.has(i));
  });
  const endRound = () => {
    if (!round) return;
    const r = round, row = r.row, ms = (sim.t - r.start) * 1000;
    let right = 0, wrong = 0;
    row.spirits.forEach((s, i) => {
      const on = r.picked.has(i), el = tilesEl.children[i] as HTMLElement;
      if (s.match && on) { right++; el.classList.add('right'); evidence.push({ parts: [{ key: s.key, ok: true, sig: `tower-${row.kind}` }], mode: 'choice', ms }); }
      else if (s.match) { el.classList.add('missed'); missed.set(s.key, s); evidence.push({ parts: [{ key: s.key, ok: false, sig: `tower-${row.kind}` }], mode: 'choice', ms }); }
      else if (on) { wrong++; el.classList.add('wrong'); missed.set(s.key, s); evidence.push({ parts: [{ key: s.key, ok: false, sig: `tower-${row.kind}` }], mode: 'choice', ms }); }
      else el.classList.add('fine');
      el.insertAdjacentHTML('beforeend', `<small>${esc(s.r)} · ${esc(s.m)}</small>`);
    });
    const me = Math.max(0, right - wrong), them = r.ai;
    rounds++;
    let msg: string;
    if (me > them) { const g0 = roundReward(sim.towersLost(0)); gold[0] = Math.min(CAP, gold[0] + g0); roundsWon++; msg = `<b class="good">You win the round · +${g0}</b>`; }
    else if (them > me) { gold[1] = Math.min(CAP, gold[1] + roundReward(sim.towersLost(1))); msg = `<b class="bad">${esc(ch.name)} wins the round</b>`; }
    else { gold[0] = Math.min(CAP, gold[0] + 1); gold[1] = Math.min(CAP, gold[1] + 1); msg = '<b>Tie · +1 each</b>'; }
    rscore.innerHTML = `You ${me} · ${esc(ch.name)} ${them}`;
    toast(msg + (wrong ? ` <span class="dim">(${wrong} wrong pick${wrong > 1 ? 's' : ''} cancelled ${wrong > 1 ? 'right ones' : 'a right one'})</span>` : ''));
    r.phase = 'recap'; root.classList.remove('live');
    nextRound = sim.t + ROUND_GAP;
  };

  // ---------- deploying ----------
  $('.tb-cards').addEventListener('pointerdown', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.tb-card'); if (!b) return;
    const u = UNIT[b.dataset.u as UnitId];
    if (gold[0] < u.cost || sim.winner !== null) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); return; }
    gold[0] -= u.cost; sim.spawn(0, u.id);
  });
  $('.tb-quit').addEventListener('click', () => { quit = true; });

  // ---------- drawing: an isometric board, your base bottom-left, theirs top-right (placeholder art) ----------
  let W = 0, H = 0, dpr = 1;
  const resize = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = field.clientWidth; H = field.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; };
  resize(); window.addEventListener('resize', resize);
  const SIDE_COL = ['#3d6fd8', '#d0473c'], SIDE_DARK = ['#1d3570', '#6e1d18'];
  const IC = 0.894, IS = 0.447;                                       // 2:1 isometric: the lane runs up and to the right
  const scale = () => Math.max(10, Math.min(W / (IC * 50), H / (IS * 40)));
  const viewW = () => { const a = scale(); return Math.max(16, Math.min(W / (IC * a), H / (IS * a)) * 0.9); };   // lane metres in view
  let A = 1, CX = 0, CY = 0;
  /** World → screen. x along the lane (0 = your castle), y across it (+ toward the bottom-right), z up. */
  const P = (x: number, y: number, z = 0) => ({ x: CX + ((x - cam) * IC + y * IC) * A, y: CY + (-(x - cam) * IS + y * IS) * A - z * A });
  const poly = (pts: { x: number; y: number }[], fill: string) => { g.fillStyle = fill; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.fill(); };
  /** An isometric box: footprint w (along) × d (across), height h, top at z0 + h. */
  const box = (x: number, y: number, w: number, d: number, z0: number, h: number, top: string, left: string, right: string) => {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2, z1 = z0 + h;
    poly([P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1)], left);       // face toward the bottom-left
    poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], right);      // face toward the bottom-right
    poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], top);
  };
  const roof = (x: number, y: number, w: number, d: number, z: number, h: number, col: string, dark: string) => {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2, ap = P(x, y, z + h);
    poly([P(x0, y0, z), P(x0, y1, z), ap], dark); poly([P(x0, y1, z), P(x1, y1, z), ap], col);
  };
  const hash = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
  const TREES = Array.from({ length: 110 }, (_, i) => ({ x: hash(i) * (LANE + 20) - 10, y: (hash(i + 99) < 0.5 ? -1 : 1) * (6 + hash(i + 7) * 20), s: 0.8 + hash(i + 3) * 0.7 }));

  // drag the board to look along the lane; the camera returns to the fighting a few seconds after you let go
  let manualCam = 0, manualUntil = 0, drag: { x: number; y: number } | null = null;
  field.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; manualCam = cam; });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    manualCam -= ((e.clientX - drag.x) * IC - (e.clientY - drag.y) * IS) / A; drag = { x: e.clientX, y: e.clientY };
    manualCam = Math.max(0, Math.min(LANE, manualCam)); manualUntil = performance.now() + 2500;
  });
  window.addEventListener('pointerup', () => { drag = null; });

  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    A = scale(); CX = W * 0.5; CY = H * 0.55;
    g.fillStyle = '#141018'; g.fillRect(0, 0, W, H);
    // the board: grass tiles, a dirt lane down the diagonal
    const T = 3, span = 52;
    for (let gx = Math.floor((cam - span) / T) * T; gx < cam + span; gx += T) for (let gy = -27; gy < 27; gy += T) {
      if (gx < -8 || gx > LANE + 8) continue;
      const onLane = Math.abs(gy + T / 2) < 3.1, k = ((gx / T) + (gy / T)) & 1;
      poly([P(gx, gy), P(gx + T, gy), P(gx + T, gy + T), P(gx, gy + T)], onLane ? (k ? '#7a6548' : '#735f43') : (k ? '#2f4a2c' : '#2b4429'));
    }
    // things on the board, drawn back to front
    type D = { d: number; f: () => void };
    const items: D[] = [];
    for (const t of TREES) {
      if (Math.abs(t.x - cam) > span) continue;
      items.push({ d: P(t.x, t.y).y, f: () => {
        const b = P(t.x, t.y), r = 0.9 * t.s * A;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#3a2a1a'; g.fillRect(b.x - 2, b.y - r * 1.2, 4, r * 1.2);
        g.fillStyle = '#1f3a22'; g.beginPath(); g.moveTo(b.x - r, b.y - r); g.lineTo(b.x + r, b.y - r); g.lineTo(b.x, b.y - r * 3.2); g.fill();
        g.fillStyle = '#28492b'; g.beginPath(); g.moveTo(b.x - r * 0.8, b.y - r * 1.8); g.lineTo(b.x + r * 0.8, b.y - r * 1.8); g.lineTo(b.x, b.y - r * 3.8); g.fill();
      } });
    }
    for (const b of sim.blds) {
      if (Math.abs(b.x - cam) > span + 6) continue;
      const big = b.kind === 'castle', w = big ? 5 : 3, h = big ? 4.2 : 3.2, hit = sim.t - b.hitAt < 0.12;
      items.push({ d: P(b.x, w / 2).y, f: () => {
        if (!b.alive) { box(b.x, 0, w, w, 0, 0.5, '#3a332c', '#2a241e', '#312a23'); return; }
        box(b.x, 0, w + 1, w + 1, 0, 1, '#8a8278', '#5e574f', '#726a61');                       // stone base
        box(b.x, 0, w, w, 1, h * 0.55, hit ? '#fff' : '#efe7d8', hit ? '#fff' : '#cfc6b6', hit ? '#fff' : '#e0d8c8');   // plaster
        roof(b.x, 0, w + 1.2, w + 1.2, 1 + h * 0.55, h * 0.45, SIDE_COL[b.side], SIDE_DARK[b.side]);
        if (big) { box(b.x, 0, w * 0.55, w * 0.55, 1 + h * 0.75, h * 0.35, '#efe7d8', '#cfc6b6', '#e0d8c8'); roof(b.x, 0, w * 0.8, w * 0.8, 1 + h * 1.1, h * 0.35, SIDE_COL[b.side], SIDE_DARK[b.side]); }
        const top = P(b.x, 0, (big ? 1 + h * 1.45 : 1 + h) + 1.2), bw = (big ? 4 : 3) * A * 0.8;
        g.fillStyle = '#000a'; g.fillRect(top.x - bw / 2, top.y, bw, 5); g.fillStyle = SIDE_COL[b.side]; g.fillRect(top.x - bw / 2, top.y, bw * (b.hp / b.max), 5);
        const lab = P(b.x - w / 2, w * 0.1, 1 + h * 0.28);
        g.fillStyle = '#2a2026'; g.font = `bold ${Math.round(Math.max(11, A * 0.75))}px "Hiragino Mincho ProN", serif`; g.textAlign = 'center'; g.fillText(big ? '天守' : '櫓', lab.x, lab.y);
      } });
    }
    for (const u of sim.units) {
      if (u.stealth && u.side === 1) continue;                       // you can't see their ninja coming either
      const ly = u.lane * 4, b0 = P(u.x, ly);
      if (b0.x < -60 || b0.x > W + 60 || b0.y < -80 || b0.y > H + 80) continue;
      items.push({ d: b0.y, f: () => {
        const big = u.def.id === 'yoroi' || u.def.id === 'ozutsu', r = (big ? 1.25 : 0.95) * A, b = P(u.x, ly), gy = b.y;
        const atk = sim.t - u.atkAt < 0.15, hit = sim.t - u.hitAt < 0.1, fx = sim.dir(u.side), lean = atk ? fx * r * 0.3 : 0;
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();
        if (u.slowUntil > sim.t) { g.strokeStyle = 'rgba(150,215,255,.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(b.x, gy, r * 0.9, r * 0.45, 0, 0, Math.PI * 2); g.stroke(); }
        if (u.airUntil > sim.t) b.y -= Math.sin(Math.PI * (1 - (u.airUntil - sim.t) / AB.airborne)) * r * 2.4;   // tossed by a whirlwind
        if (u.stealth) g.globalAlpha = 0.35;
        if (u.charging) for (let k = 1; k <= 3; k++) { const q = P(u.x - fx * k * 0.9, ly); g.fillStyle = `rgba(230,215,190,${0.4 - k * 0.1})`; g.beginPath(); g.arc(q.x, q.y - r * 0.2, r * (0.3 + k * 0.1), 0, Math.PI * 2); g.fill(); }
        if (u.def.id === 'ozutsu') {
          box(u.x, ly, 1.6, 1.2, 0, 0.6, hit ? '#fff' : '#6a5a48', '#4a3e32', '#5a4c3e');
          const m0 = P(u.x, ly, 1.0), m1 = P(u.x + fx * 1.6, ly, 1.3); g.strokeStyle = '#1e1a18'; g.lineWidth = r * 0.55; g.lineCap = 'round'; g.beginPath(); g.moveTo(m0.x, m0.y); g.lineTo(m1.x, m1.y); g.stroke(); g.lineCap = 'butt';
        } else {
          const by = b.y - r * 0.2;
          g.fillStyle = hit ? '#fff' : SIDE_COL[u.side]; g.beginPath(); g.roundRect(b.x - r * 0.55 + lean, by - r * 1.6, r * 1.1, r * 1.5, r * 0.3); g.fill();
          g.fillStyle = '#e9c9a6'; g.beginPath(); g.arc(b.x + lean, by - r * 1.95, r * 0.42, 0, Math.PI * 2); g.fill();
          if (u.def.id === 'yoroi') { g.fillStyle = '#222'; g.fillRect(b.x - r * 0.32 + lean, by - r * 2.05, r * 0.64, r * 0.3); }      // menpō
          if (u.def.id === 'ninja') { g.fillStyle = '#1a1a22'; g.beginPath(); g.arc(b.x + lean, by - r * 2.0, r * 0.44, Math.PI, 0); g.fill(); }
          g.strokeStyle = '#ddd'; g.lineWidth = 2; g.beginPath();
          const wx = b.x + lean + fx * r * 0.55, wy = by - r * 1.0;
          if (u.def.id === 'yumihei') g.arc(wx, wy, r * 0.75, -1.3, 1.3, fx < 0); else { g.moveTo(wx, wy + r * 0.3); g.lineTo(wx + fx * r * (u.def.id === 'ashigaru' ? 1.5 : 0.9), wy - r * (u.def.id === 'ashigaru' ? 1.4 : 0.8)); }
          g.stroke();
          g.fillStyle = '#f2efe6'; g.font = `bold ${Math.round(r * 0.75)}px "Hiragino Mincho ProN", serif`; g.textAlign = 'center'; g.fillText(u.def.mark, b.x + lean, by - r * 0.6);
        }
        if (u.shieldUntil > sim.t) {                                   // the raised shield, a wall across the lane
          const sx = u.x + fx * 1.1, a0 = P(sx, ly - 2, 0), a1 = P(sx, ly + 2, 0), h = 3 * A, left = u.shieldUntil - sim.t;
          g.globalAlpha = left < 1 ? 0.35 + 0.4 * Math.abs(Math.sin(left * 12)) : 0.75;
          poly([a0, a1, { x: a1.x, y: a1.y - h }, { x: a0.x, y: a0.y - h }], '#9fd0ff'); g.strokeStyle = '#eaf6ff'; g.lineWidth = 2; g.stroke();
        }
        g.globalAlpha = 1;
        const f = u.hp / u.def.hp; if (f < 1) { const hy = b.y - r * 3.0; g.fillStyle = '#000a'; g.fillRect(b.x - r, hy, r * 2, 3); g.fillStyle = SIDE_COL[u.side]; g.fillRect(b.x - r, hy, r * 2 * f, 3); }
      } });
    }
    items.sort((p, q) => p.d - q.d).forEach(it => it.f());
    for (const sh of sim.shots) {
      const p = sh.t / sh.dur, ly = sh.lane * 4, z0 = sh.kind === 'tower' ? 5 : 1.3, x = sh.from + (sh.to - sh.from) * p;
      const q = P(x, ly, z0 + (1 - z0) * p + Math.sin(p * Math.PI) * (sh.kind === 'ball' ? 3 : 1));
      g.fillStyle = sh.kind === 'ball' ? '#111' : sh.kind === 'tower' ? '#ffd27a' : '#f4ecd0'; g.beginPath(); g.arc(q.x, q.y, sh.kind === 'ball' ? A * 0.28 : 2.2, 0, Math.PI * 2); g.fill();
    }
    for (const w of sim.winds) {                                       // the rōnin's whirlwind
      const b = P(w.x, w.lane * 4), spin = sim.t * 14; g.lineWidth = Math.max(2, A * 0.16);
      for (let k = 0; k < 6; k++) { const rr = A * (0.35 + k * 0.2); g.strokeStyle = `rgba(225,240,245,${0.9 - k * 0.09})`; g.beginPath(); g.ellipse(b.x + Math.sin(spin + k) * A * 0.15, b.y - k * A * 0.6, rr, rr * 0.45, 0, spin + k, spin + k + 4.6); g.stroke(); }
    }
    for (const f of sim.fx) {
      const p = (sim.t - f.t) / 0.6; if (p < 0 || p > 1) continue;
      const q = P(f.x, f.lane * 4, f.kind === 'ambush' ? 1.2 : 0.4); g.globalAlpha = 1 - p;
      if (f.kind === 'ambush') { g.strokeStyle = '#fff'; g.lineWidth = 4 * (1 - p) + 1; const l = A * (1.6 + p * 1.6); g.beginPath(); g.moveTo(q.x - l, q.y + l * 0.6); g.lineTo(q.x + l, q.y - l * 0.6); g.moveTo(q.x - l, q.y - l * 0.6); g.lineTo(q.x + l, q.y + l * 0.6); g.stroke(); }
      else if (f.kind === 'blast') { g.fillStyle = '#ffb14a'; g.beginPath(); g.ellipse(q.x, q.y, A * (0.8 + p * 2.4), A * (0.4 + p * 1.2), 0, 0, Math.PI * 2); g.fill(); }
      else { g.strokeStyle = '#eaf6ff'; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y - A, A * (0.4 + p * 0.8), 0, Math.PI * 2); g.stroke(); }
      g.globalAlpha = 1;
    }
    // minimap (bottom-right corner): the whole lane, both armies, and what you're looking at
    const mw = Math.min(130, W * 0.2), mh = mw * 0.5, mx = W - mw - 10, my = H - mh - 10, M = (x: number) => ({ x: mx + (x / LANE) * mw, y: my + mh - (x / LANE) * mh });
    g.fillStyle = 'rgba(10,8,12,.6)'; g.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
    g.strokeStyle = '#7a6548'; g.lineWidth = 4; g.beginPath(); g.moveTo(M(0).x, M(0).y); g.lineTo(M(LANE).x, M(LANE).y); g.stroke();
    const vw = viewW(), v0 = M(Math.max(0, cam - vw / 2)), v1 = M(Math.min(LANE, cam + vw / 2));
    g.strokeStyle = 'rgba(242,239,230,.8)'; g.lineWidth = 9; g.globalAlpha = 0.35; g.beginPath(); g.moveTo(v0.x, v0.y); g.lineTo(v1.x, v1.y); g.stroke(); g.globalAlpha = 1;
    for (const b of sim.blds) { const m = M(b.x); g.fillStyle = b.alive ? SIDE_COL[b.side] : '#444'; g.fillRect(m.x - 3, m.y - 3, 6, 6); }
    for (const u of sim.units) { if (u.stealth && u.side === 1) continue; const m = M(u.x); g.fillStyle = SIDE_COL[u.side]; g.beginPath(); g.arc(m.x, m.y, 2, 0, Math.PI * 2); g.fill(); }
  };

  // ---------- loop ----------
  let last = performance.now(), acc = 0, overtimeShown = false, raf = 0, lastCount = 0;
  const countEl = $('.tb-count');
  const result = await new Promise<TowerResult>(resolve => {
    const finish = (outcome: TowerResult['outcome']) => {
      cancelAnimationFrame(raf); window.removeEventListener('resize', resize);
      const end = document.createElement('div'); end.className = 'tb-end';
      const list = [...missed.values()].slice(0, 12);
      end.innerHTML = `<div class="tb-etitle ${outcome}">${outcome === 'win' ? 'Victory' : outcome === 'loss' ? 'Defeat' : outcome === 'draw' ? 'Draw' : 'Left the battle'}</div>
        <div class="tb-estats mg-panel">Word rounds won ${roundsWon}/${rounds} · Towers taken ${sim.towersLost(1)} · Towers lost ${sim.towersLost(0)}</div>
        ${list.length ? `<div class="tb-emiss mg-panel"><b>Words to look at again</b>${list.map(s => `<div><span lang="ja">${esc(s.w)}</span> ${esc(s.r)} · ${esc(s.m)}</div>`).join('')}</div>` : ''}
        <button class="tb-done mg-panel">Continue</button>`;
      root.appendChild(end);
      end.querySelector('.tb-done')!.addEventListener('click', () => { close(); resolve({ outcome, diff, roundsWon, rounds, evidence }); });
    };
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt * ((window as unknown as { __tower?: { speed: number } }).__tower?.speed ?? 1);
      if (quit) { finish('quit'); return; }
      while (acc >= 1 / 30) {
        acc -= 1 / 30;
        sim.step(1 / 30);
        const ot = sim.t > MATCH;
        if (ot && !overtimeShown) { overtimeShown = true; toast('<b>Overtime</b> · passive income doubled'); }
        if (sim.t >= nextPassive) { gold[0] = Math.min(CAP, gold[0] + 1); gold[1] = Math.min(CAP, gold[1] + 1); nextPassive += ot ? PASSIVE_EVERY / 2 : PASSIVE_EVERY; }
        if (!round && sim.t >= nextRound) startRound();
        else if (round?.phase === 'live' && sim.t >= round.start + ROUND) endRound();
        else if (round?.phase === 'recap' && sim.t >= nextRound - ROUND_GAP + 3.5) { round = null; tilesEl.innerHTML = ''; }
        if (sim.t >= think) { think = sim.t + 0.5; const u = aiDecide(sim, prof, gold[1], rand, plan); if (u && UNIT[u].cost <= gold[1]) { gold[1] -= UNIT[u].cost; sim.spawn(1, u); } }
        for (const ev of sim.events.splice(0)) if (ev.kind === 'fall' && ev.bkind !== 'castle') toast(ev.side === 1 ? '<b class="good">Enemy 櫓 destroyed!</b>' : '<b class="bad">Your 櫓 fell</b> · shockwave! Their troops are pushed back');
        if (sim.winner !== null || sim.t >= MATCH + OVERTIME) break;
      }
      // the camera follows the fighting, Nidhogg-style
      const has0 = sim.units.some(u => u.side === 0 && !u.stealth), has1 = sim.units.some(u => u.side === 1 && !u.stealth), f0 = sim.front(0), f1 = LANE - sim.front(1);
      const vw = viewW();
      // the fighting if the armies have met; otherwise your leading troop; otherwise the enemy's leader near your side
      let mid = has0 && has1 && f1 - f0 < vw * 0.75 ? (f0 + f1) / 2 : has0 ? f0 + vw * 0.2 : has1 && f1 < LANE / 2 + 10 ? f1 - vw * 0.2 : 26;
      if (performance.now() < manualUntil) mid = manualCam;
      cam += (Math.max(vw / 2, Math.min(LANE - vw / 2, mid)) - cam) * Math.min(1, dt * (performance.now() < manualUntil ? 12 : 2.5));
      draw();
      // HUD
      const left = Math.max(0, (sim.t > MATCH ? MATCH + OVERTIME : MATCH) - sim.t);
      clock.textContent = `${sim.t > MATCH ? 'OT ' : ''}${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}`;
      // the last ten seconds, before overtime and again before the end
      const n = Math.ceil(left);
      if (left > 0 && n <= 10) {
        if (n !== lastCount) {
          lastCount = n; countEl.classList.add('show'); clock.classList.add('hurry');
          countEl.innerHTML = `<b>${n}</b><span>${sim.t > MATCH ? 'seconds left' : 'until overtime'}</span>`;
          clap(n === 1);
        }
      } else if (lastCount) { lastCount = 0; countEl.classList.remove('show'); clock.classList.remove('hurry'); }
      const per = sim.t > MATCH ? PASSIVE_EVERY / 2 : PASSIVE_EVERY, fill = 1 - (nextPassive - sim.t) / per;
      [...pips.children].forEach((p, i) => { (p as HTMLElement).className = i < gold[0] ? 'on' : i === gold[0] ? 'fill' : ''; if (i === gold[0]) (p as HTMLElement).style.setProperty('--f', String(Math.max(0, Math.min(1, fill)))); });
      gnum.textContent = String(gold[0]);
      root.querySelectorAll<HTMLElement>('.tb-card').forEach(b => b.classList.toggle('poor', UNIT[b.dataset.u as UnitId].cost > gold[0]));
      if (round?.phase === 'live') rbar.style.width = `${Math.max(0, 100 - ((sim.t - round.start) / ROUND) * 100)}%`;
      else if (!round) showIdle();
      if (sim.winner !== null) { finish(sim.winner === 0 ? 'win' : 'loss'); return; }
      if (sim.t >= MATCH + OVERTIME) {
        const a = sim.towersLost(1), b = sim.towersLost(0);
        const hp = (s: Side) => sim.blds.filter(x => x.side === s).reduce((t, x) => t + x.hp / x.max, 0);
        finish(a > b ? 'win' : b > a ? 'loss' : hp(1) < hp(0) - 0.01 ? 'win' : hp(0) < hp(1) - 0.01 ? 'loss' : 'draw'); return;
      }
      raf = requestAnimationFrame(frame);
    };
    showIdle();
    raf = requestAnimationFrame(frame);
  });
  return result;
}

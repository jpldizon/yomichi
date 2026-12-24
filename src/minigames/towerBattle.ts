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
import { TowerSim, UNITS, UNIT, AI, aiDecide, aiRoundScore, roundReward, LANE, CAP, START, PASSIVE_EVERY, MATCH, OVERTIME, ROUND, ROUND_GAP, type Difficulty, type Side, type UnitId } from './towerSim';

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
    <div class="tb-field"><canvas></canvas><div class="tb-mini"><i class="view"></i></div></div>
    <div class="tb-foot"><div class="tb-gold"><div class="tb-pips"></div><span class="tb-gnum"></span></div><div class="tb-cards">${UNITS.map(u =>
      `<button class="tb-card" data-u="${u.id}"><b lang="ja">${u.mark}</b><span lang="ja">${u.ja}</span><em>${u.cost}</em></button>`).join('')}</div></div>
    <div class="tb-toast"></div>`;
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const canvas = $<HTMLCanvasElement>('canvas'), field = $('.tb-field'), g = canvas.getContext('2d')!;
  const tilesEl = $('.tb-tiles'), rq = $('.tb-rq'), rscore = $('.tb-rscore'), rbar = $<HTMLElement>('.tb-rbar i'), clock = $('.tb-clock');
  const pips = $('.tb-pips'), gnum = $('.tb-gnum'), toastEl = $('.tb-toast'), mini = $<HTMLElement>('.tb-mini .view');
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

  // drag the field to look along the lane; the camera goes back to the fighting a few seconds after you let go
  let manualCam = 0, manualUntil = 0, dragX: number | null = null;
  field.addEventListener('pointerdown', e => { dragX = e.clientX; manualCam = cam; });
  window.addEventListener('pointermove', e => { if (dragX === null) return; manualCam -= (e.clientX - dragX) / (W / viewW()); dragX = e.clientX; manualUntil = performance.now() + 2500; });
  window.addEventListener('pointerup', () => { dragX = null; });
  // ---------- drawing (placeholder art) ----------
  let W = 0, H = 0, dpr = 1;
  const resize = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = field.clientWidth; H = field.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; };
  resize(); window.addEventListener('resize', resize);
  const SIDE_COL = ['#3d6fd8', '#d0473c'], SIDE_DARK = ['#1d3570', '#6e1d18'];
  const viewW = () => Math.max(22, Math.min(LANE, W / 28));           // metres visible
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vw = viewW(), s = W / vw, x0 = cam - vw / 2, ground = H * 0.78;
    const X = (x: number) => (x - x0) * s;
    const sky = g.createLinearGradient(0, 0, 0, ground); sky.addColorStop(0, '#1a1622'); sky.addColorStop(1, '#4a3540');
    g.fillStyle = sky; g.fillRect(0, 0, W, ground);
    g.fillStyle = 'rgba(255,220,180,.06)';                       // far hills, parallax
    for (let k = -2; k < 12; k++) { const hx = ((k * 23 - x0 * 0.4) * s) % (W + 400); g.beginPath(); g.ellipse(hx, ground, 160, 70, 0, Math.PI, 0); g.fill(); }
    g.fillStyle = '#3a3128'; g.fillRect(0, ground, W, H - ground);
    g.fillStyle = '#5a4c3c'; g.fillRect(0, ground - 3, W, 8);
    for (let m = Math.floor(x0 / 5) * 5; m < x0 + vw + 5; m += 5) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(X(m), ground + 10, 2, H - ground - 10); }
    // buildings
    for (const b of sim.blds) {
      const bx = X(b.x), big = b.kind === 'castle', bw = (big ? 4.2 : 2.6) * s, bh = (big ? 7 : 5) * s;
      if (bx < -bw || bx > W + bw) continue;
      const hit = sim.t - b.hitAt < 0.12;
      if (!b.alive) { g.fillStyle = '#2a241e'; g.fillRect(bx - bw / 2, ground - bh * 0.18, bw, bh * 0.18); continue; }
      g.fillStyle = '#6b6258'; g.fillRect(bx - bw * 0.6, ground - bh * 0.28, bw * 1.2, bh * 0.28);       // stone base
      g.fillStyle = hit ? '#fff' : '#e8e0d0'; g.fillRect(bx - bw / 2, ground - bh * 0.78, bw, bh * 0.5);  // plaster
      const tiers = big ? 3 : 2;
      for (let t = 0; t < tiers; t++) {                                                                  // roofs
        const y = ground - bh * (0.78 + t * 0.12), w = bw * (1.35 - t * 0.25);
        g.fillStyle = SIDE_DARK[b.side]; g.beginPath(); g.moveTo(bx - w / 2, y); g.lineTo(bx + w / 2, y); g.lineTo(bx + w * 0.3, y - bh * 0.1); g.lineTo(bx - w * 0.3, y - bh * 0.1); g.fill();
      }
      g.fillStyle = SIDE_COL[b.side]; g.fillRect(bx - 2, ground - bh * 1.18, 4, bh * 0.16);              // banner pole
      g.fillRect(bx, ground - bh * 1.18, bw * 0.3, bh * 0.08);
      const f = b.hp / b.max; g.fillStyle = '#000a'; g.fillRect(bx - bw / 2, ground - bh * 1.28, bw, 6); g.fillStyle = SIDE_COL[b.side]; g.fillRect(bx - bw / 2, ground - bh * 1.28, bw * f, 6);
      g.fillStyle = '#2a2026'; g.font = `bold ${Math.round(Math.max(12, s * (big ? 0.9 : 0.8)))}px "Hiragino Mincho ProN", serif`; g.textAlign = 'center';
      g.fillText(big ? '天守' : '櫓', bx, ground - bh * 0.46);
    }
    // units
    for (const u of [...sim.units].sort((a, b) => a.lane - b.lane)) {
      const ux = X(u.x); if (ux < -40 || ux > W + 40) continue;
      const big = u.def.id === 'yoroi' || u.def.id === 'ozutsu', r = (big ? 1.0 : 0.75) * s, uy = ground - r * 1.6 + u.lane * s * 0.6;
      const atk = sim.t - u.atkAt < 0.15, hit = sim.t - u.hitAt < 0.1, lean = atk ? sim.dir(u.side) * r * 0.3 : 0;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(ux, ground + u.lane * s * 0.6 + 2, r, r * 0.3, 0, 0, Math.PI * 2); g.fill();
      if (u.def.id === 'ozutsu') { g.fillStyle = hit ? '#fff' : '#4a4038'; g.fillRect(ux - r * 1.2, uy, r * 2.4, r * 0.9); g.fillStyle = '#2a2420'; g.fillRect(ux - (u.side ? r * 1.6 : -r * 0.2), uy - r * 0.2, r * 1.4, r * 0.55); }
      else {
        g.fillStyle = hit ? '#fff' : SIDE_COL[u.side]; g.beginPath(); g.roundRect(ux - r * 0.6 + lean, uy - r * 0.3, r * 1.2, r * 1.5, r * 0.3); g.fill();
        g.fillStyle = '#e9c9a6'; g.beginPath(); g.arc(ux + lean, uy - r * 0.6, r * 0.42, 0, Math.PI * 2); g.fill();
        if (u.def.id === 'yoroi') { g.fillStyle = '#222'; g.fillRect(ux - r * 0.35 + lean, uy - r * 0.7, r * 0.7, r * 0.3); }   // menpō
        g.strokeStyle = '#ddd'; g.lineWidth = 2; g.beginPath();                                                                   // weapon
        const wx = ux + lean + sim.dir(u.side) * r * 0.5;
        if (u.def.id === 'yumihei') { g.arc(wx, uy, r * 0.7, -1.2, 1.2); } else { g.moveTo(wx, uy + r * 0.4); g.lineTo(wx + sim.dir(u.side) * r * (u.def.id === 'ashigaru' ? 1.6 : 0.9), uy - r * 0.8); }
        g.stroke();
      }
      g.fillStyle = '#f2efe6'; g.font = `bold ${Math.round(r * 0.8)}px "Hiragino Mincho ProN", serif`; g.textAlign = 'center'; g.fillText(u.def.mark, ux, uy + r * 0.7);
      const f = u.hp / u.def.hp; if (f < 1) { g.fillStyle = '#000a'; g.fillRect(ux - r, uy - r * 1.3, r * 2, 3); g.fillStyle = SIDE_COL[u.side]; g.fillRect(ux - r, uy - r * 1.3, r * 2 * f, 3); }
    }
    for (const sh of sim.shots) {
      const p = sh.t / sh.dur, x = X(sh.from + (sh.to - sh.from) * p), y = ground - s * (sh.kind === 'tower' ? 3.5 : 1.2) * (1 - p) - s * 0.9 - Math.sin(p * Math.PI) * s * (sh.kind === 'ball' ? 2.5 : 0.8) + sh.lane * s * 0.6;
      g.fillStyle = sh.kind === 'ball' ? '#111' : '#ffe9a8'; g.beginPath(); g.arc(x, y, sh.kind === 'ball' ? s * 0.25 : 2, 0, Math.PI * 2); g.fill();
    }
    mini.style.left = `${(x0 / LANE) * 100}%`; mini.style.width = `${(vw / LANE) * 100}%`;
  };

  // ---------- loop ----------
  let last = performance.now(), acc = 0, overtimeShown = false, raf = 0;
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
      const has0 = sim.units.some(u => u.side === 0), has1 = sim.units.some(u => u.side === 1), f0 = sim.front(0), f1 = LANE - sim.front(1);
      const vw = viewW();
      // the fighting if the armies have met; otherwise your leading troop; otherwise the enemy's leader near your side
      let mid = has0 && has1 && f1 - f0 < vw * 0.75 ? (f0 + f1) / 2 : has0 ? f0 + vw * 0.2 : has1 && f1 < LANE / 2 + 10 ? f1 - vw * 0.2 : 26;
      if (performance.now() < manualUntil) mid = manualCam;
      cam += (Math.max(vw / 2, Math.min(LANE - vw / 2, mid)) - cam) * Math.min(1, dt * (performance.now() < manualUntil ? 12 : 2.5));
      draw();
      // HUD
      const left = Math.max(0, (sim.t > MATCH ? MATCH + OVERTIME : MATCH) - sim.t);
      clock.textContent = `${sim.t > MATCH ? 'OT ' : ''}${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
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

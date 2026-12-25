// Echo Ricochet (聴解): the Listening branch's minigame.
// Hear the Japanese, read the A/B/C answers, then shoot an energy orb from the launch zone. It must bounce
// off the walls the required number of times to charge; uncharged it passes through answer seals, charged
// it locks the seal it hits. All four walls are closed (JP, 22 Dec: an open side made blocked layouts
// unfair); an orb that never locks a seal is a physical miss (shoot again), never a Japanese mistake. Every layout is test-shot by a solver first, so every answer is reachable.
// Placeholder visuals drawn on a canvas; replaceable art noted at the bottom.

import { ja, jaOptions } from '../ui/ui';
import { say, stopVoice, unlockAudio, warmReplay } from '../audio/voice';

export interface RicochetChallenge { question: string; audio: string; options: string[]; answer: number; level: string; color: string }
export interface RicochetResult {
  answered: boolean; correct: boolean; choice: number; ms: number;
  replays: number; shots: number; bounces: number; need: number;
  damageScale: number; execution: number;
}

import { simulate, makeLayout, nextNeed, DT, type Sim } from './ricochetPhysics';
const MAX_SHOTS = 3;
const LETTERS = ['A', 'B', 'C'];
const SKILL_KEY = 'yomichi.ricochetSkill';
let skill = (() => { try { return Number(localStorage.getItem(SKILL_KEY) ?? 0.2); } catch { return 0.2; } })();
const saveSkill = (d: number) => { skill = Math.max(0, Math.min(1, skill + d)); try { localStorage.setItem(SKILL_KEY, String(skill)); } catch { /* */ } };
const needs: number[] = [];                        // skill used to set this, which left good players stuck on 3 forever
const needFor = () => { const n = nextNeed(needs); needs.push(n); return n; };
const bumpersFor = () => (skill < 0.5 ? 0 : skill < 0.8 ? 1 : 2);

// the same smoky seal ring as the kana targets, tinted for the canvas
const ringImg = new Image(); ringImg.src = 'art/ui/seal-ring.webp';
const tinted = new Map<string, HTMLCanvasElement>();
function ring(color: string): HTMLCanvasElement | null {
  if (!ringImg.complete || !ringImg.naturalWidth) return null;
  let t = tinted.get(color);
  if (!t) {
    t = document.createElement('canvas'); t.width = ringImg.naturalWidth; t.height = ringImg.naturalHeight;
    // multiply keeps the dark smoke dark and colours only the light ring (like the combat seals' tint)
    const g = t.getContext('2d')!; g.drawImage(ringImg, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, t.width, t.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(ringImg, 0, 0);
    tinted.set(color, t);
  }
  return t;
}

export function echoRicochet(c: RicochetChallenge): Promise<RicochetResult> {
  const root = document.createElement('div');
  root.id = 'echo';
  root.style.setProperty('--c', c.color);
  root.innerHTML = `
    <div class="er-head"><div class="mg-banner"><span class="er-tag">聴解 Echo Ricochet <span class="lvl">${c.level}</span></span>
      <div class="er-q" lang="ja">${ja(c.question)}</div></div>
      <div class="er-opts">${jaOptions(c.options).map((o, i) => `<div class="er-opt mg-panel" data-i="${i}"><b class="mg-seal">${LETTERS[i]}</b><span lang="ja">${o}</span></div>`).join('')}</div>
      <div class="er-bar"><button class="er-replay">▶ Replay</button><span class="er-msg"></span></div></div>
    <canvas class="er-field"></canvas>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const canvas = root.querySelector('canvas')!, msg = root.querySelector<HTMLElement>('.er-msg')!;
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
  const L = makeLayout(rect.width, rect.height, needFor(), bumpersFor());
  const shown = performance.now();
  let replays = 0, lastVoice: string | undefined, nextVoice: string | undefined;
  // the replay voice is chosen and loaded while the first one plays, so a replay never waits on the network
  const play = () => {
    void say(c.audio, { speaker: nextVoice, avoid: lastVoice }).then(v => { lastVoice = v; void warmReplay(c.audio, v).then(n => { nextVoice = n; }); });
  };
  window.setTimeout(play, 250);
  // pointerup rather than click: iOS can swallow the synthesized click inside this touch-action:none overlay
  const rep = root.querySelector<HTMLElement>('.er-replay')!;
  let lastRep = 0;
  rep.addEventListener('pointerdown', e => { e.stopPropagation(); unlockAudio(); });
  rep.addEventListener('pointerup', e => {
    e.stopPropagation();
    const now = performance.now(); if (now - lastRep < 400) return; lastRep = now;
    unlockAudio(); stopVoice(); replays++; play();
    rep.classList.add('pulse'); setTimeout(() => rep.classList.remove('pulse'), 300);
  });
  msg.textContent = `Bounce ${L.need}× to charge, then hit an answer`;

  return new Promise(resolve => {
    let orb = { x: (L.zone.x0 + L.zone.x1) / 2, y: (L.zone.y0 + L.zone.y1) / 2 };
    let aiming = false, aim: { x: number; y: number } | null = null, flying: Sim | null = null, flyT = 0, shots = 0, done = false;
    let ripples: { x: number; y: number; t: number }[] = [];
    // the hit seal bursts (JP, 22 Dec) instead of the orb sticking to it
    let burst: { x: number; y: number; r: number; i: number; t: number; col: string; sparks: { a: number; v: number; s: number }[] } | null = null;
    const BURST_MS = 650;
    const pt = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const inZone = (p: { x: number; y: number }) => p.x >= L.zone.x0 && p.x <= L.zone.x1 && p.y >= L.zone.y0 && p.y <= L.zone.y1;
    const angleOf = () => aim ? Math.atan2(orb.y - aim.y, orb.x - aim.x) : 0;   // pull back to aim (slingshot)
    const pull = () => aim ? Math.hypot(orb.x - aim.x, orb.y - aim.y) : 0;

    canvas.addEventListener('pointerdown', e => {
      if (flying || done) return;
      const p = pt(e);
      canvas.setPointerCapture(e.pointerId);
      if (Math.hypot(p.x - orb.x, p.y - orb.y) < L.orbR * 4) { aiming = true; aim = p; }
      else if (inZone(p)) orb = p;                      // tap inside the launch zone to move the orb
    });
    canvas.addEventListener('pointermove', e => { if (aiming) aim = pt(e); });
    const release = () => {
      if (!aiming) return;
      aiming = false;
      if (pull() < 18) { aim = null; return; }        // too small a pull: not a shot
      shots++;
      flying = simulate(L, orb.x, orb.y, angleOf());
      flyT = performance.now(); aim = null; msg.textContent = '';
    };
    canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);

    const finish = (r: Omit<RicochetResult, 'replays' | 'shots' | 'need' | 'ms'>) => {
      done = true; stopVoice();
      window.setTimeout(() => { root.classList.remove('open'); window.setTimeout(() => root.remove(), 200);
        resolve({ ...r, replays, shots, need: L.need, ms: performance.now() - shown }); }, r.answered ? (r.correct ? 900 : 1700) : 900);
    };
    const landed = (sim: Sim) => {
      if (sim.hit < 0) {                                // a physical miss: never a Japanese mistake
        saveSkill(-0.05);
        if (shots >= MAX_SHOTS) { msg.textContent = 'The echo faded'; finish({ answered: false, correct: false, choice: -1, bounces: sim.bounces, damageScale: 0, execution: 0 }); }
        else { msg.textContent = `No hit · ${MAX_SHOTS - shots} left`; }
        return;
      }
      const correct = sim.hit === c.answer;
      const hs = L.seals[sim.hit];
      burst = { x: hs.x, y: hs.y, r: hs.r, i: sim.hit, t: performance.now(), col: correct ? '#ffe08a' : '#ff7a5c',
        sparks: Array.from({ length: 22 }, () => ({ a: Math.random() * Math.PI * 2, v: 0.6 + Math.random() * 1.1, s: 1.5 + Math.random() * 2.5 })) };
      root.querySelectorAll('.er-opt')[sim.hit].classList.add(correct ? 'er-right' : 'er-wrong');
      if (!correct) root.querySelectorAll('.er-opt')[c.answer].classList.add('er-right');
      saveSkill(shots === 1 ? 0.08 : shots === 2 ? 0.02 : -0.02);
      const extra = Math.min(2, sim.bounces - L.need);
      const damageScale = correct ? (1 + 0.1 * extra) * [1, 0.85, 0.7][shots - 1] * Math.max(0.6, 1 - 0.1 * Math.max(0, replays - 1)) : 0;
      finish({ answered: true, correct, choice: sim.hit, bounces: sim.bounces, damageScale, execution: [1, 0.7, 0.45][shots - 1] });
    };

    // ---------- drawing ----------
    const draw = (now: number) => {
      ctx.clearRect(0, 0, L.W, L.H);
      ctx.fillStyle = 'rgba(10,8,16,.72)'; ctx.fillRect(0, 0, L.W, L.H);
      // launch zone
      ctx.fillStyle = 'rgba(120,200,255,.08)'; ctx.fillRect(L.zone.x0, L.zone.y0, L.zone.x1 - L.zone.x0, L.zone.y1 - L.zone.y0);
      // walls: three glowing, the open side dashed and dim
      const wall = (x0: number, y0: number, x1: number, y1: number, open: boolean) => {
        ctx.save(); ctx.lineWidth = open ? 2 : 3; ctx.strokeStyle = open ? 'rgba(220,90,80,.45)' : 'rgba(232,196,128,.85)';
        ctx.shadowColor = open ? 'transparent' : 'rgba(255,190,110,.9)'; ctx.shadowBlur = open ? 0 : 12; if (open) ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
      };
      wall(1, 1, L.W - 1, 1, L.open === 'top'); wall(1, 1, 1, L.H - 1, L.open === 'left');
      wall(1, L.H - 1, L.W - 1, L.H - 1, L.open === 'bottom'); wall(L.W - 1, 1, L.W - 1, L.H - 1, false);
      for (const m of L.bumpers) { ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 7); ctx.fillStyle = 'rgba(180,160,255,.25)'; ctx.fill(); ctx.strokeStyle = 'rgba(200,180,255,.8)'; ctx.lineWidth = 2; ctx.stroke(); }
      // flight state
      let cur: { x: number; y: number; b: number } = { ...orb, b: 0 }, bounces = 0;
      if (flying) {
        const steps = Math.floor((now - flyT) / 1000 / DT / 6) + 1;        // path stores ~every 6 sim steps
        const idx = Math.min(flying.path.length - 1, steps);
        cur = flying.path[idx]; bounces = cur.b;
        ctx.save(); ctx.strokeStyle = bounces >= L.need ? 'rgba(255,214,120,.5)' : 'rgba(140,220,255,.45)'; ctx.lineWidth = 3; ctx.beginPath();
        flying.path.slice(Math.max(0, idx - 40), idx + 1).forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.restore();
        const prev = flying.path[Math.max(0, idx - 1)];
        if (cur.b > prev.b) ripples.push({ x: cur.x, y: cur.y, t: now });
        if (idx >= flying.path.length - 1) { const s = flying; flying = null; landed(s); }
      }
      const charged = bounces >= L.need;
      // seals
      L.seals.forEach((s, i) => {
        const col = charged ? '#ffe08a' : c.color;
        ctx.save();
        if (burst && burst.i === i) {                     // the struck seal swells and vanishes
          const k = Math.min(1, (now - burst.t) / BURST_MS);
          ctx.globalAlpha = Math.max(0, 1 - k * 1.8); ctx.translate(s.x, s.y); ctx.scale(1 + k * 0.6, 1 + k * 0.6); ctx.translate(-s.x, -s.y);
        }
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r); g.addColorStop(0, 'rgba(8,6,12,.95)'); g.addColorStop(0.75, 'rgba(8,6,12,.85)'); g.addColorStop(1, 'rgba(8,6,12,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
        const art = ring(col);
        ctx.shadowColor = col; ctx.shadowBlur = charged ? 22 : 10;
        if (art) { const d = s.r * 2.75; ctx.drawImage(art, s.x - d / 2, s.y - d / 2, d, d); }
        else { ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.stroke(); }
        ctx.shadowColor = col; ctx.shadowBlur = 10;
        ctx.fillStyle = '#f6efe2'; ctx.font = `700 ${s.r * 0.95}px "Cormorant Garamond", Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(LETTERS[i], s.x, s.y + 2);
        ctx.restore();
      });
      // aim preview: the path up to its first bounce, plus a short stub (reading the rest is the skill)
      if (aiming && aim && pull() >= 18) {
        const p = simulate(L, orb.x, orb.y, angleOf(), 1).path;
        ctx.save(); ctx.setLineDash([4, 7]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath();
        let len = 0, firstBounceAt = -1;
        for (let i = 0; i < p.length; i++) { if (i) len += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); if (p[i].b >= 1 && firstBounceAt < 0) firstBounceAt = len; if (firstBounceAt >= 0 && len - firstBounceAt > Math.min(L.W, L.H) * 0.18) break; i ? ctx.lineTo(p[i].x, p[i].y) : ctx.moveTo(p[i].x, p[i].y); }
        ctx.stroke(); ctx.restore();
      }
      // ripples and the orb
      ripples = ripples.filter(r => now - r.t < 400);
      for (const r of ripples) { const k = (now - r.t) / 400; ctx.beginPath(); ctx.arc(r.x, r.y, L.orbR * (1 + k * 4), 0, 7); ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 2; ctx.stroke(); }
      if (burst) {
        const k = Math.min(1, (now - burst.t) / BURST_MS), e = 1 - Math.pow(1 - k, 3);
        ctx.save(); ctx.shadowColor = burst.col; ctx.shadowBlur = 24;
        // flash, shockwave ring and sparks
        if (k < 0.25) { ctx.globalAlpha = 1 - k / 0.25; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(burst.x, burst.y, burst.r * (0.8 + k * 2), 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = burst.col; ctx.lineWidth = 4 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(burst.x, burst.y, burst.r * (1 + e * 2.6), 0, 7); ctx.stroke();
        ctx.fillStyle = burst.col;
        for (const p of burst.sparks) { const d = burst.r * (0.6 + e * 3.2 * p.v); ctx.beginPath(); ctx.arc(burst.x + Math.cos(p.a) * d, burst.y + Math.sin(p.a) * d, p.s * (1 - k * 0.7), 0, 7); ctx.fill(); }
        ctx.restore();
        if (k >= 1) burst = null;
      } else if (!done) {
        ctx.save(); ctx.beginPath(); ctx.arc(cur.x, cur.y, L.orbR, 0, 7);
        ctx.fillStyle = charged ? '#ffd54a' : '#8fdcff'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 20; ctx.fill(); ctx.restore();
      }
      if (!done || flying || burst) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
}

/*
 * Asset notes (for when the look is decided with JP): energy orb (normal and charged states), the three
 * reflective wall styles plus an "open side" style, bumpers, A/B/C answer seals (idle/charged/hit), the
 * launch-zone marking, the aim guide, bounce ripples and the charged impact.
 */

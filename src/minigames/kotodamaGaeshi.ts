// Kotodama Gaeshi (言霊返し): the Vocabulary branch's minigame (enemy Binding).
// Rows of six spirits march toward a spirit gate. The prompt says which to banish; 2–4 match, the rest are
// innocent and should be let through. Tap a matching spirit, then trace its reading on the kana ring (the march
// pauses while you trace). Three rows, then Seal (bind now) or こいこい (one harder row for a stronger bind;
// failing it loses only the bonus). A short recap closes the round.
// Placeholder visuals (art note at the bottom). First version: meaning, reading and shared-kanji rows.

import { jaOptions } from '../ui/ui';
import type { GaeshiRow, GaeshiSpirit } from '../learning/generator';
import type { PartResult } from '../learning/outcome';

export interface GaeshiInput { rows: () => GaeshiRow; hardRow: () => GaeshiRow; color: string }
export interface GaeshiEvidence { parts: PartResult[]; mode: 'choice' | 'typed' | 'tiles'; ms: number }
export interface GaeshiResult { binding: number; koikoi: 'none' | 'won' | 'lost'; banished: number; targets: number; mistakes: number; evidence: GaeshiEvidence[] }

const SKILL_KEY = 'yomichi.gaeshiSkill';
const loadSkill = () => { try { return Number(localStorage.getItem(SKILL_KEY) ?? 0.25); } catch { return 0.25; } };
const saveSkill = (v: number) => { try { localStorage.setItem(SKILL_KEY, String(Math.max(0, Math.min(1, v)))); } catch { /* private mode */ } };
const ROWS = 3;
const KANA_DECOYS = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわん';
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

export function kotodamaGaeshi(c: GaeshiInput): Promise<GaeshiResult> {
  let skill = loadSkill();
  const root = document.createElement('div');
  root.id = 'gaeshi';
  root.style.setProperty('--c', c.color);
  root.innerHTML = `
    <div class="kg-banner mg-banner"><span class="kg-tag">語彙 Kotodama Gaeshi <span class="kg-row"></span> <span class="lvl"></span></span><div class="kg-q"></div></div>
    <div class="kg-field"><div class="kg-gate"><span>門</span></div><div class="kg-march"></div></div>
    <div class="kg-foot"><div class="kg-msg"></div><div class="kg-energy"><i></i></div></div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const field = $('.kg-field'), march = $('.kg-march'), q = $('.kg-q'), msg = $('.kg-msg'), energyBar = $<HTMLElement>('.kg-energy i');
  const portrait = () => field.clientHeight > field.clientWidth * 1.05;

  const evidence: GaeshiEvidence[] = [];
  const missed = new Map<string, GaeshiSpirit>();
  let energy = 0, maxEnergy = 0, mistakes = 0, banishedTotal = 0, targetsTotal = 0;
  const setEnergy = () => { energyBar.style.width = `${maxEnergy ? Math.min(100, (energy / maxEnergy) * 100) : 0}%`; };

  /** One row; resolves with whether every matching spirit was banished. */
  const playRow = (row: GaeshiRow, n: string, hard: boolean): Promise<boolean> => new Promise(done => {
    $('.kg-row').textContent = n; $('.lvl').textContent = row.level;
    q.innerHTML = row.prompt;
    const rowMs = (hard ? 0.8 : 1) * (15000 - 5500 * skill);     // march time to the gate; adapts to play only
    const targets = row.spirits.filter(s => s.match).length;
    targetsTotal += targets; maxEnergy += targets + 1;
    march.innerHTML = ((furs: string[]) => row.spirits.map((s, i) => `<button class="kg-spirit" data-i="${i}" lang="ja"><span>${row.show === 'fur' ? furs[i] : esc(s.w)}</span></button>`).join(''))(jaOptions(row.spirits.map(s => s.fur)));
    const els = [...march.querySelectorAll<HTMLElement>('.kg-spirit')];
    const state = row.spirits.map(() => ({ gone: false }));
    let prog = 0, last = performance.now(), paused = false, ended = false, banished = 0, raf = 0;

    const place = () => {
      const P = portrait(), W = field.clientWidth, H = field.clientHeight;
      field.classList.toggle('vert', P);              // the gate sits at the bottom in portrait, on the left in landscape
      // formation: 2 ranks of 3 files, marching right→left (landscape) or top→bottom (portrait) to the gate
      const span = P ? H : W, gate = span * 0.13, start = span + 10;
      const lead = start - (start - gate) * prog;
      els.forEach((el, i) => {
        const rank = i < 3 ? 0 : 1, file = i % 3;
        const along = lead + rank * (P ? 64 : 120), across = (file + 0.5) / 3;
        if (P) el.style.transform = `translate(${across * W - el.offsetWidth / 2}px, ${H - along - el.offsetHeight / 2}px)`;
        else el.style.transform = `translate(${along - el.offsetWidth / 2}px, ${across * H - el.offsetHeight / 2}px)`;
      });
    };
    const endRow = () => {
      if (ended) return; ended = true; cancelAnimationFrame(raf);
      const cleared = banished === targets;
      row.spirits.forEach((s, i) => {
        if (s.match && !state[i].gone) { els[i].classList.add('escaped'); missed.set(s.key, s); }   // reached the gate: not graded
        else if (!s.match) els[i].classList.add('passed');
      });
      if (cleared) { energy += 1; setEnergy(); }
      msg.innerHTML = cleared ? '<b class="good">Row cleared</b>' : `<b class="bad">${targets - banished} slipped through</b>`;
      setTimeout(() => done(cleared), 900);
    };
    const tick = (now: number) => {
      const dt = now - last; last = now;
      if (!paused) {
        // once every match is gone the innocents hurry through
        prog += dt / (banished === targets ? rowMs / 4 : rowMs);
        if (prog >= 1) { prog = 1; place(); endRow(); return; }
      }
      place();
      raf = requestAnimationFrame(tick);
    };

    march.onclick = async e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.kg-spirit');
      if (!b || ended || paused) return;
      const i = Number(b.dataset.i), s = row.spirits[i];
      if (state[i].gone) return;
      if (!s.match) {                                       // an innocent spirit: a language mistake, briefly explained
        mistakes++; energy = Math.max(0, energy - 0.5); setEnergy();
        b.classList.add('innocent'); setTimeout(() => b.classList.remove('innocent'), 600);
        msg.innerHTML = `<b class="bad">Innocent</b> · <span lang="ja">${esc(s.why)}</span>`;
        evidence.push({ parts: [{ key: s.key, ok: false, sig: `gaeshi-${row.kind}` }], mode: 'choice', ms: 0 });
        return;
      }
      paused = true; b.classList.add('chosen');
      const t0 = performance.now();
      const ok = await kanaRing(root, s);
      const ms = performance.now() - t0;
      // choosing the spirit is recognition; tracing its reading is cued recall of the reading
      evidence.push({ parts: [{ key: s.key, ok: true, sig: `gaeshi-${row.kind}` }], mode: 'choice', ms: 0 });
      // spirits never show furigana (JP, 23 Dec: it gave the spelling away); a word written only in kana
      // (テスト) is copied, not recalled, so its tracing counts as assisted
      const visible = row.show === 'fur' || !/[\u3400-\u9fff]/.test(s.w);
      evidence.push({ parts: [{ key: `${s.key}|kana`, ok, sig: 'gaeshi-kana' }], mode: visible ? 'tiles' : 'typed', ms });
      b.classList.remove('chosen');
      if (ok) {
        state[i].gone = true; banished++; banishedTotal++; energy += 1; setEnergy();
        b.classList.add('banished');
        msg.innerHTML = `<b class="good">Banished</b> · <span lang="ja">${esc(s.w)}</span> ${esc(s.r)} · ${esc(s.m)}`;
      } else {
        missed.set(s.key, s);
        msg.innerHTML = `<b class="bad">Wrong reading</b> · <span lang="ja">${esc(s.w)}</span> is ${esc(s.r)}. Try it again`;   // the spirit stays: it returns within the round
      }
      last = performance.now(); paused = false;
      if (banished === targets) msg.innerHTML += ' · <b class="good">all found</b>';
    };
    place();
    raf = requestAnimationFrame(tick);
  });

  return new Promise(resolve => {
    void (async () => {
      let cleared = 0;
      for (let r = 0; r < ROWS; r++) if (await playRow(c.rows(), `${r + 1}/${ROWS}`, false)) cleared++;
      // Seal or こいこい
      const choice = await chooseSeal(root, energy / Math.max(1, maxEnergy));
      let koikoi: GaeshiResult['koikoi'] = 'none';
      if (choice === 'koikoi') {
        const before = energy, beforeMax = maxEnergy;
        const won = await playRow(c.hardRow(), 'こいこい', true);
        koikoi = won ? 'won' : 'lost';
        if (!won) { energy = before; maxEnergy = beforeMax; }   // a failed bonus row loses only its own reward
        else energy += 1.5;
      }
      skill = Math.max(0, Math.min(1, skill + (cleared / ROWS - 0.6) * 0.2)); saveSkill(skill);
      const binding = Math.max(0, Math.min(1.3, energy / Math.max(1, koikoi === 'won' ? maxEnergy - 1.5 : maxEnergy)));
      // ~2 s recap of what to look at again
      const list = [...missed.values()].slice(0, 4);
      msg.innerHTML = list.length ? `Review: ${list.map(s => `<span lang="ja">${esc(s.w)}</span> ${esc(s.r)} (${esc(s.m)})`).join(' · ')}` : '<b class="good">Clean round</b>';
      march.innerHTML = '';
      q.innerHTML = `Binding ${Math.round(binding * 100)}%${koikoi === 'won' ? ' · こいこい!' : koikoi === 'lost' ? ' · the bonus row slipped away' : ''}`;
      await new Promise(r => setTimeout(r, list.length ? 2600 : 1400));
      root.classList.remove('open'); setTimeout(() => root.remove(), 200);
      resolve({ binding, koikoi, banished: banishedTotal, targets: targetsTotal, mistakes, evidence: evidence.filter(e => e.parts.length) });
    })();
  });
}

/** The kana ring: the reading's kana (and two decoys) around a circle; tap or drag through them in order. */
export function kanaRing(root: HTMLElement, s: Pick<GaeshiSpirit, "w" | "r">): Promise<boolean> {
  const kana = [...s.r];
  const decoys: string[] = [];
  while (decoys.length < 2) { const d = KANA_DECOYS[Math.floor(Math.random() * KANA_DECOYS.length)]; if (!kana.includes(d) && !decoys.includes(d)) decoys.push(d); }
  const nodes = [...kana.map((k, i) => ({ k, i })), ...decoys.map(k => ({ k, i: -1 }))].sort(() => Math.random() - 0.5);
  const box = document.createElement('div');
  box.className = 'kg-ring';
  const n = nodes.length;
  box.innerHTML = `<div class="kg-ring-word" lang="ja">${esc(s.w)}</div><div class="kg-ring-typed" lang="ja"></div>
    <div class="kg-ring-c">${nodes.map((x, j) => `<button class="kg-k mg-seal" data-j="${j}" style="--a:${(j / n) * 360 - 90}deg" lang="ja">${x.k}</button>`).join('')}</div>`;
  root.appendChild(box);
  const typed = box.querySelector<HTMLElement>('.kg-ring-typed')!;
  return new Promise(resolve => {
    let step = 0, over = false;
    const used = new Set<number>();
    const finish = (ok: boolean) => {
      if (over) return; over = true;
      box.classList.add(ok ? 'ok' : 'bad');
      if (!ok) typed.innerHTML = `<s>${esc(typed.textContent ?? '')}</s> → ${esc(s.r)}`;
      window.removeEventListener('pointerup', up);
      setTimeout(() => { box.remove(); resolve(ok); }, ok ? 350 : 1300);
    };
    const hit = (j: number) => {
      if (over || used.has(j)) return;
      const x = nodes[j];
      // a repeated kana (ここ) may be taken from either of its nodes
      if (x.k !== kana[step]) { finish(false); return; }
      used.add(j); step++;
      box.querySelector(`[data-j="${j}"]`)!.classList.add('on');
      typed.textContent = kana.slice(0, step).join('');
      if (step === kana.length) finish(true);
    };
    let down = false;
    const up = () => { down = false; };
    const at = (e: PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.kg-k'); return el ? Number(el.dataset.j) : -1; };
    box.addEventListener('pointerdown', e => { down = true; const j = at(e); if (j >= 0) hit(j); });
    box.addEventListener('pointermove', e => { if (!down) return; const j = at(e); if (j >= 0) hit(j); });
    window.addEventListener('pointerup', up);
  });
}

function chooseSeal(root: HTMLElement, frac: number): Promise<'seal' | 'koikoi'> {
  const box = document.createElement('div');
  box.className = 'kg-choice';
  box.innerHTML = `<div class="kg-choice-t">Binding ${Math.round(frac * 100)}%</div>
    <button class="kg-seal mg-panel" data-c="seal">封 Seal<small>bind the enemy now</small></button>
    <button class="kg-koi mg-panel" data-c="koikoi">こいこい<small>one harder row: stronger bind, or lose only the bonus</small></button>`;
  root.appendChild(box);
  return new Promise(resolve => box.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
    box.remove(); resolve(b.dataset.c as 'seal' | 'koikoi');
  }));
}

/* Art (placeholder now; one consolidated request later): standard / guide / fading / sound / lantern / boss
   spirit frames (blank, text drawn by the game), spectral gate, kana ring seal nodes, banishment effect (ink,
   paper fragments, gold), innocent pass-through, talisman energy bar, Seal and こいこい buttons, binding rings
   and ofuda around the enemy. */

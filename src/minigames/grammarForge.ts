// Grammar Forge (文法): the Grammar branch's minigame. Three stages on one sentence:
//   1 Build   — choose the sentence's pieces (dictionary forms) from the tray, in order; decoys are mixed in.
//   2 Temper  — conjugate the predicate into the asked form, typed on the flick keyboard.
//   3 Bind    — set each piece's particle from the particle tray.
// Each stage is graded on its own and reported to the learner model separately. A wrong stage shows the
// right answer and the forge continues with it, so a single slip never blocks the later stages.
// Combat turns the result into a temporary enhancement. Placeholder visuals (see the art note at the bottom).

import { ja, jaOptions } from '../ui/ui';
import { toWritten } from '../language/furigana';
import { toHira } from '../language/kana';
import { flickKeyboard, type Flick } from '../ui/flickKeyboard';
import { checkBuild, checkConj, gradeParticle, type ParticleGrade } from './forgeCheck';
import type { ForgeSentence } from '../content/curriculum';

export interface ForgeInput { s: ForgeSentence; decoys: string[]; particles: string[]; level: string; color: string }
export interface ForgeResult {
  build: { ok: boolean; natural: boolean; ms: number };
  conj: { ok: boolean; skipped: boolean; typed: string; ms: number };
  prt: { grades: ParticleGrade[]; ok: boolean; exact: boolean; ms: number };
  stagesRight: number;   // 0..3 (a skipped conjugation counts as right)
  excellent: boolean;    // every stage right first time, natural order, exact particles
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function grammarForge(c: ForgeInput): Promise<ForgeResult> {
  const { s } = c;
  const root = document.createElement('div');
  root.id = 'forge';
  root.style.setProperty('--c', c.color);
  root.innerHTML = `
    <div class="gf-banner mg-banner"><span class="gf-tag">文法 Grammar Forge <span class="lvl">${c.level}</span></span>
      <div class="gf-stage"></div><div class="gf-en">${esc(s.en)}</div></div>
    <div class="gf-body">
      <div class="gf-work">
        <div class="gf-anvil mg-paper" lang="ja"></div>
        <div class="gf-tray"></div>
        <div class="gf-act"><div class="gf-msg"></div><button class="gf-strike mg-panel">Strike ⚒</button></div>
      </div>
      <div class="gf-keys"></div>
    </div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const $ = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const anvil = $('.gf-anvil'), tray = $('.gf-tray'), msg = $('.gf-msg'), strike = $<HTMLButtonElement>('.gf-strike');
  const stageEl = $('.gf-stage'), keys = $('.gf-keys');
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
  const pred = s.pred;
  const dictPlain = toWritten(pred.dict);
  const skipConj = pred.conj === dictPlain;   // plain present: nothing to conjugate

  // all tiles: real pieces 0..n-1, then decoys
  const tiles = [...s.pieces.map(p => p.w), ...c.decoys];
  const order = shuffleIdx(tiles.length);
  let chosen: number[] = [];
  let finalOrder = s.pieces.map((_, i) => i);
  let conjShown = pred.dict;                 // what the predicate slot shows
  let typed = '';
  let kb: Flick | null = null;
  const slots: string[] = s.pieces.map(() => '');
  let sel = 0;

  const setStage = (n: number, name: string, hint: string) => {
    stageEl.innerHTML = `<b>${n}</b> ${name} <span>${hint}</span>`;
    root.dataset.stage = String(n);
  };
  const predHtml = (extra = '') => `<span class="gf-pred${extra}">${ja(conjShown)}</span>`;

  // ---------- stage 1: build ----------
  const drawBuild = () => {
    anvil.innerHTML = `${chosen.map(i => `<button class="gf-piece mg-panel" data-i="${i}">${ja(tiles[i])}</button>`).join('') || '<span class="gf-empty">tap the pieces in order</span>'}${predHtml(' dict')}`;
    tray.innerHTML = order.filter(i => !chosen.includes(i)).map(i => `<button class="gf-tile mg-panel" data-i="${i}" lang="ja">${ja(tiles[i])}</button>`).join('');
    strike.disabled = !chosen.length;
  };
  // ---------- stage 2: temper ----------
  const drawConj = () => {
    anvil.innerHTML = `${finalOrder.map(i => `<span class="gf-piece set">${ja(s.pieces[i].w)}${s.pieces[i].p ? '<i class="gf-gap">◯</i>' : ''}</span>`).join('')}
      <span class="gf-pred typing"><small>${ja(pred.dict)} →</small><b class="${typed ? '' : 'ph'}">${typed ? esc(typed) : '…'}</b></span>`;
    strike.disabled = !typed;
  };
  // ---------- stage 3: bind ----------
  const drawPrt = (grades?: ParticleGrade[]) => {
    anvil.innerHTML = `${finalOrder.map((i, k) => {
      const p = s.pieces[i];
      const g = grades?.[i];
      const slot = p.p ? `<button class="gf-slot${sel === i && !grades ? ' sel' : ''}${g ? ' g-' + g : ''}" data-i="${i}">${slots[i] || '　'}${g && g !== 'exact' ? `<sup>${p.p}</sup>` : ''}</button>` : '';
      return `<span class="gf-piece set" data-k="${k}">${ja(p.w)}${slot}</span>`;
    }).join('')}${predHtml()}`;
    tray.innerHTML = c.particles.map(x => `<button class="gf-tile prt mg-panel" data-p="${x}" lang="ja">${x}</button>`).join('');
    strike.disabled = slots.some((v, i) => s.pieces[i].p && !v);
  };

  return new Promise(resolve => {
    let stage = 1, t0 = performance.now();
    const res: ForgeResult = {
      build: { ok: false, natural: false, ms: 0 }, conj: { ok: skipConj, skipped: skipConj, typed: '', ms: 0 },
      prt: { grades: [], ok: false, exact: false, ms: 0 }, stagesRight: 0, excellent: false,
    };

    anvil.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b || strike.dataset.busy) return;
      if (stage === 1 && b.classList.contains('gf-piece')) { chosen = chosen.filter(i => i !== Number(b.dataset.i)); drawBuild(); }
      if (stage === 3 && b.classList.contains('gf-slot')) { sel = Number(b.dataset.i); drawPrt(); }
    });
    tray.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b || strike.dataset.busy) return;
      if (stage === 1) { chosen.push(Number(b.dataset.i)); drawBuild(); }
      if (stage === 3) {
        slots[sel] = b.dataset.p!;
        const next = finalOrder.find(i => s.pieces[i].p && !slots[i]);
        if (next !== undefined) sel = next;
        drawPrt();
      }
    });

    const startConj = () => {
      stage = 2; t0 = performance.now();
      setStage(2, 'Temper', `make the <b>${pred.label}</b> form`);
      root.classList.add('typing');
      tray.innerHTML = '';
      kb = flickKeyboard({ onChange: v => { typed = v; drawConj(); }, onSubmit: () => void submit(), maxLength: 14, submitLabel: '確定' });
      keys.appendChild(kb.el);
      drawConj();
    };
    const startPrt = () => {
      stage = 3; t0 = performance.now();
      kb?.destroy(); kb = null; root.classList.remove('typing');
      setStage(3, 'Bind', 'set each particle');
      sel = finalOrder.find(i => s.pieces[i].p) ?? 0;
      drawPrt();
    };

    const submit = async () => {
      if (strike.disabled || strike.dataset.busy) return;
      strike.dataset.busy = '1';
      const ms = performance.now() - t0;
      if (stage === 1) {
        const realChosen = chosen.filter(i => i < s.pieces.length);
        const b = checkBuild(chosen, s.pieces.length);
        res.build = { ...b, ms };
        if (b.ok) finalOrder = realChosen;
        anvil.querySelectorAll<HTMLElement>('.gf-piece').forEach(el => el.classList.add(Number(el.dataset.i) < s.pieces.length ? 'g-exact' : 'g-wrong'));
        msg.innerHTML = b.ok ? (b.natural ? '<b class="good">Forged</b>' : `<b class="good">Forged</b> · usual order: <span lang="ja">${s.pieces.map(p => ja(p.w)).join(' ')}</span>`)
          : `<b class="bad">Cracked</b> · <span lang="ja">${s.pieces.map(p => ja(p.w)).join(' ')}</span>`;
        await wait(b.ok ? (b.natural ? 600 : 1500) : 1800);
        msg.innerHTML = '';
        if (skipConj) { conjShown = pred.conj; startPrt(); } else startConj();
      } else if (stage === 2) {
        const r = checkConj(typed, pred.conjR, pred.conj);
        res.conj = { ok: r.ok, skipped: false, typed, ms };
        conjShown = pred.conj;
        anvil.querySelector('.gf-pred')?.classList.add(r.ok ? 'g-exact' : 'g-wrong');
        msg.innerHTML = r.ok ? `<b class="good">Tempered</b> · <span lang="ja">${ja(markConj(pred))}</span>`
          : `<b class="bad">${r.stemOk ? 'Right verb, wrong form' : 'Cracked'}</b> · <span lang="ja">${ja(markConj(pred))}</span> (${toHira(pred.conjR)})`;
        await wait(r.ok ? 800 : 2000);
        msg.innerHTML = '';
        startPrt();
      } else {
        const grades = s.pieces.map((p, i) => p.p ? gradeParticle(p.p, slots[i], pred.motion) : 'exact' as ParticleGrade);
        const real = grades.filter((_, i) => s.pieces[i].p);
        res.prt = { grades: real, ok: real.every(g => g !== 'wrong'), exact: real.every(g => g === 'exact'), ms };
        drawPrt(grades);
        const okAlt = real.some(g => g === 'ok');
        msg.innerHTML = res.prt.ok ? `<b class="good">Bound</b>${okAlt ? ' · also fine; the original particle is shown' : ''}` : '<b class="bad">Cracked</b> · the right particles are shown';
        await wait(res.prt.ok && !okAlt ? 900 : 2200);
        res.stagesRight = [res.build.ok, res.conj.ok, res.prt.ok].filter(Boolean).length;
        res.excellent = res.build.natural && res.conj.ok && res.prt.exact;
        root.classList.remove('open');
        setTimeout(() => root.remove(), 200);
        resolve(res);
        return;
      }
      delete strike.dataset.busy;
    };
    strike.addEventListener('click', () => void submit());

    setStage(1, 'Build', 'choose the pieces in order');
    drawBuild();
  });
}

/** The conjugated predicate with furigana carried over from the dictionary form's stem. */
function markConj(p: ForgeSentence['pred']): string {
  const m = p.dict.match(/^(.*\})/);   // everything up to the last reading group
  if (!m) return p.conj;
  const stemPlain = toWritten(m[1]);
  return p.conj.startsWith(stemPlain) ? m[1] + p.conj.slice(stemPlain.length) : p.conj;
}

function shuffleIdx(n: number): number[] {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  // never show the pieces already in order
  if (a.every((v, i) => v === i) && n > 1) [a[0], a[1]] = [a[1], a[0]];
  return a;
}

/* Art (placeholder now; one consolidated request later): anvil surface, piece tiles (idle / placed /
   correct / cracked), particle tokens, strike hammer button, stage marks, forge sparks for each stage,
   flick keyboard skin. */

// ---------------------------------------------------------------------------------------------------
// Context Forge: the grammar-pattern and conjugation-drill mode of the same forge.
//   pick — a sentence with a blank; set the grammar pattern that fits (all 330 JLPT points rotate here).
//   type — make a verb's form on the flick keyboard (production, not recognition).
// ---------------------------------------------------------------------------------------------------
export type ContextInput =
  | { mode: 'pick'; question: string; prompt: string; options: string[]; answer: number; level: string; color: string }
  | { mode: 'type'; dict: string; kana: string; written: string; label: string; level: string; color: string };
export interface ContextResult { correct: boolean; choice: number; typed: string; ms: number; excellent: boolean }

export function contextForge(c: ContextInput): Promise<ContextResult> {
  const root = document.createElement('div');
  root.id = 'forge';
  root.style.setProperty('--c', c.color);
  const title = c.mode === 'pick' ? `Set the pattern that fits <span>${esc(c.question.replace(/^Complete it · /, ''))}</span>` : `Make the <b>${esc(c.label)}</b> form`;
  root.innerHTML = `
    <div class="gf-banner mg-banner"><span class="gf-tag">文法 Context Forge <span class="lvl">${c.level}</span></span>
      <div class="gf-stage ctx">${title}</div></div>
    <div class="gf-body">
      <div class="gf-work">
        <div class="gf-anvil mg-paper ctx" lang="ja"></div>
        <div class="gf-tray"></div>
        <div class="gf-act"><div class="gf-msg"></div><button class="gf-strike mg-panel">Strike ⚒</button></div>
      </div>
      <div class="gf-keys"></div>
    </div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const $ = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const anvil = $('.gf-anvil'), tray = $('.gf-tray'), msg = $('.gf-msg'), strike = $<HTMLButtonElement>('.gf-strike'), keys = $('.gf-keys');
  const shown = performance.now();
  let choice = -1, typed = '';
  let kb: Flick | null = null;

  const draw = (state?: 'right' | 'wrong') => {
    if (c.mode === 'pick') {
      const fill = choice >= 0 ? ja(c.options[choice]) : '　　';
      const cls = state === 'right' ? ' g-exact' : state === 'wrong' ? ' g-wrong' : choice >= 0 ? ' filled' : '';
      const slot = `<span class="gf-blank${cls}">${fill}</span>`;
      const html = ja(c.prompt);
      anvil.innerHTML = /[＿_]{2,}/.test(html) ? html.replace(/[＿_]{2,}/, slot) : `${html} ${slot}`;
      if (!state) tray.innerHTML = jaOptions(c.options).map((o, i) => `<button class="gf-tile mg-panel${i === choice ? ' used' : ''}" data-i="${i}" lang="ja">${o}</button>`).join('');
      strike.disabled = choice < 0;
    } else {
      const cls = state === 'right' ? ' g-exact' : state === 'wrong' ? ' g-wrong' : '';
      anvil.innerHTML = `<span class="gf-pred typing big${cls}"><small>${ja(c.dict)} →</small><b class="${typed ? '' : 'ph'}">${typed ? esc(typed) : '…'}</b></span>`;
      strike.disabled = !typed;
    }
  };

  return new Promise(resolve => {
    let busy = false;
    const submit = async () => {
      if (busy || strike.disabled) return;
      busy = true;
      const ms = performance.now() - shown;
      let correct: boolean;
      if (c.mode === 'pick') {
        correct = choice === c.answer;
        draw(correct ? 'right' : 'wrong');
        tray.querySelectorAll<HTMLElement>('.gf-tile').forEach(b => {
          const i = Number(b.dataset.i);
          if (i === c.answer) b.classList.add('g-exact'); else if (i === choice) b.classList.add('g-wrong'); else b.classList.add('dim');
        });
        msg.innerHTML = correct ? '<b class="good">Forged</b>' : `<b class="bad">Cracked</b> · <span lang="ja">${ja(c.options[c.answer])}</span>`;
      } else {
        const r = checkConj(typed, c.kana, c.written);
        correct = r.ok;
        draw(correct ? 'right' : 'wrong');
        msg.innerHTML = correct ? `<b class="good">Tempered</b> · <span lang="ja">${esc(c.written)}</span>`
          : `<b class="bad">${r.stemOk ? 'Right verb, wrong form' : 'Cracked'}</b> · <span lang="ja">${esc(c.written)}</span> (${esc(c.kana)})`;
      }
      await wait(correct ? 900 : 2200);
      kb?.destroy();
      root.classList.remove('open');
      setTimeout(() => root.remove(), 200);
      const excellent = correct && ms <= (c.mode === 'pick' ? 9000 : 12000);
      resolve({ correct, choice, typed, ms, excellent });
    };
    strike.addEventListener('click', () => void submit());
    if (c.mode === 'pick') {
      tray.addEventListener('click', e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button');
        if (!b || busy) return;
        choice = Number(b.dataset.i); draw();
      });
      anvil.addEventListener('click', e => { if (!busy && (e.target as HTMLElement).closest('.gf-blank')) { choice = -1; draw(); } });
    } else {
      root.classList.add('typing');
      kb = flickKeyboard({ onChange: v => { typed = v; draw(); }, onSubmit: () => void submit(), maxLength: 16 });
      keys.appendChild(kb.el);
    }
    draw();
  });
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

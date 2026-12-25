// Character Slash (読解): the Reading branch's minigame.
// A question in the banner, the Japanese text, three stacked answers with a strike node each. Pressing a
// node chooses that answer and locks it; a marker then runs along a slash guide across the row, and
// releasing in the ideal zone gives the strike its timing grade. Japanese correctness decides whether the
// attack lands at all; timing only scales damage and never changes the language grade.
// Placeholder visuals: replaceable nodes, guide and marker (see assets note at the bottom).

import { ja, jaOptions } from '../ui/ui';

import { gradeTiming, timingDamage, type Timing } from './timing';
export { timingDamage, type Timing };
export interface SlashChallenge { question: string; text: string; options: string[]; answer: number; level: string; color: string; textIsWord?: boolean }
export interface SlashResult { correct: boolean; choice: number; ms: number; timing: Timing; execution: number }

// ---- physical difficulty: adapts to timing skill only, kept per device ----
const SKILL_KEY = 'yomichi.slashSkill';
let skill = (() => { try { return Number(localStorage.getItem(SKILL_KEY) ?? 0.3); } catch { return 0.3; } })();
const tune = () => ({
  sweepMs: 1250 - 500 * skill,                 // marker travel time: 1.25 s (new) → 0.75 s (expert); JP: "a little faster"
  // random each strike; the marker bounces, so the zone can sit anywhere except the very edges
  zoneCenter: 0.15 + Math.random() * 0.7,
  maxPasses: 6,                               // holding through 6 passes (3 round trips) counts as a late, poor strike
  zoneHalf: 0.13 - 0.06 * skill,              // ideal zone half-width: 13% → 7% of the guide
});
function learnTiming(t: Timing) {
  skill = Math.max(0, Math.min(1, skill + (t === 'perfect' ? 0.06 : t === 'good' ? 0.02 : -0.05)));
  try { localStorage.setItem(SKILL_KEY, String(skill)); } catch { /* private mode */ }
}
const EXECUTION: Record<Timing, number> = { perfect: 1, good: 0.75, poor: 0.4 };

export function characterSlash(c: SlashChallenge): Promise<SlashResult> {
  const root = document.createElement('div');
  root.id = 'cslash';
  root.style.setProperty('--c', c.color);
  root.innerHTML = `
    <div class="cs-banner mg-banner"><span class="cs-tag">読解 Character Slash <span class="lvl">${c.level}</span></span><div class="cs-q" lang="ja">${ja(c.question)}</div></div>
    <div class="cs-text mg-paper${c.textIsWord ? ' word' : ''}" lang="ja">${ja(c.textIsWord ? c.text.replace(/^\[|\]$/g, '') : c.text)}</div>
    <div class="cs-answers">${jaOptions(c.options).map((o, i) => `
      <div class="cs-row mg-panel" data-i="${i}"><div class="cs-ans" lang="ja">${o}</div>
        <div class="cs-guide"><div class="cs-zone"></div><div class="cs-marker"></div></div>
        <button class="cs-node mg-seal" data-i="${i}" aria-label="Strike answer ${i + 1}"></button></div>`).join('')}
    </div>
    <div class="cs-hint">Press and hold the node of your answer · release in the bright zone</div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const shown = performance.now();
  const T = tune();

  return new Promise(resolve => {
    let locked = -1, pressAt = 0, raf = 0, released = false;
    const rows = [...root.querySelectorAll<HTMLElement>('.cs-row')];

    const finish = (timing: Timing) => {
      if (released) return; released = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
      const correct = locked === c.answer, row = rows[locked];
      root.classList.add('done');
      row.classList.add(correct ? 'cs-right' : 'cs-wrong', `t-${timing}`);
      if (correct) { learnTiming(timing); splitRow(row, timing); }
      else rows[c.answer].classList.add('cs-right');           // show the correct answer after a mistake
      const label = document.createElement('div');
      label.className = 'cs-grade';
      label.textContent = correct ? timing.toUpperCase() : 'MISS';
      row.appendChild(label);
      window.setTimeout(() => {
        root.classList.remove('open');
        window.setTimeout(() => root.remove(), 200);
        resolve({ correct, choice: locked, ms: pressAt - shown, timing, execution: EXECUTION[timing] });
      }, correct ? 850 : 1500);
    };
    let pos = 0, t0 = 0;
    // the marker bounces end to end: position is a triangle wave of elapsed time
    const posAt = (now: number) => { const u = (now - t0) / T.sweepMs, k = Math.floor(u), f = u - k; return k % 2 === 0 ? f : 1 - f; };
    // graded at the exact release moment, not the last drawn frame (matters on slow frames)
    const onUp = () => { if (locked >= 0) finish(gradeTiming(posAt(performance.now()), T.zoneCenter, T.zoneHalf)); };

    root.querySelectorAll<HTMLButtonElement>('.cs-node').forEach(btn => btn.addEventListener('pointerdown', e => {
      if (locked >= 0) return;
      e.preventDefault();
      locked = Number(btn.dataset.i); pressAt = performance.now();
      root.classList.add('locked');
      const row = rows[locked]; row.classList.add('sel');
      const zone = row.querySelector<HTMLElement>('.cs-zone')!, marker = row.querySelector<HTMLElement>('.cs-marker')!;
      zone.style.left = `${(T.zoneCenter - T.zoneHalf) * 100}%`; zone.style.width = `${T.zoneHalf * 200}%`;
      zone.querySelector('i')?.remove(); zone.innerHTML = `<i style="left:${30}%;width:${40}%"></i>`;  // perfect core
      window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
      t0 = performance.now();
      const step = () => {
        const now = performance.now();
        pos = posAt(now);
        marker.style.left = `${pos * 100}%`;
        if (now - t0 >= T.sweepMs * T.maxPasses) { finish('poor'); return; }   // held far too long: a late strike
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }));
  });
}

/**
 * The hit: the answer row is cut along a diagonal through the point where the marker was released, and the
 * two halves slide apart along the cut. Perfect strikes cut wider and glow.
 */
function splitRow(row: HTMLElement, timing: Timing) {
  const r = row.getBoundingClientRect(), m = row.querySelector<HTMLElement>('.cs-marker')!.getBoundingClientRect();
  const x = m.left + m.width / 2 - r.left, tilt = r.height * 0.95;          // the cut leans like a sword stroke ( / )
  const top = x + tilt / 2, bottom = x - tilt / 2;
  const gap = timing === 'perfect' ? 18 : timing === 'good' ? 12 : 7;
  for (const side of [0, 1]) {
    const piece = row.cloneNode(true) as HTMLElement;
    piece.classList.add('cs-piece');
    piece.querySelector('.cs-guide')?.remove(); piece.querySelector('.cs-grade')?.remove();
    Object.assign(piece.style, { position: 'absolute', left: '0', top: '0', width: `${r.width}px`, height: `${r.height}px`, margin: '0',
      clipPath: side === 0 ? `polygon(0 0, ${top}px 0, ${bottom}px 100%, 0 100%)` : `polygon(${top}px 0, 100% 0, 100% 100%, ${bottom}px 100%)` });
    row.appendChild(piece);
    // slide apart along the cut direction (perpendicular-ish to the stroke), then fade
    const dx = side === 0 ? -gap : gap, dy = side === 0 ? gap * 0.6 : -gap * 0.6;
    piece.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) rotate(${side === 0 ? -1.5 : 1.5}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx * 1.4}px,${dy * 1.4}px) rotate(${side === 0 ? -2 : 2}deg)`, opacity: 0 }],
      { duration: 620, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
  }
  row.classList.add('split');
  // the stroke itself: a bright diagonal line through the cut
  const line = document.createElement('div');
  line.className = `cs-stroke t-${timing}`;
  const len = Math.hypot(r.height * 1.6, tilt * 1.6), ang = Math.atan2(r.height, -tilt) * 180 / Math.PI;
  Object.assign(line.style, { left: `${x}px`, top: `${r.height / 2}px`, width: `${len}px`, transform: `translate(-50%,-50%) rotate(${ang}deg)` });
  row.appendChild(line);
}

/*
 * Asset notes (for when the look is decided with JP): replaceable pieces are the strike node (circle,
 * ~56 px on phones, idle/pressed/locked states), the slash guide (horizontal band across one answer row),
 * the ideal zone and its perfect core, the timing marker, and the sword-trail effect on release.
 */

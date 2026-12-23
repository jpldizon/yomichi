// Character Slash (読解): the Reading branch's minigame.
// A question in the banner, the Japanese text, three stacked answers with a strike node each. Pressing a
// node chooses that answer and locks it; a marker then runs along a slash guide across the row, and
// releasing in the ideal zone gives the strike its timing grade. Japanese correctness decides whether the
// attack lands at all; timing only scales damage and never changes the language grade.
// Placeholder visuals: replaceable nodes, guide and marker (see assets note at the bottom).

import { ja } from '../ui/ui';

import { gradeTiming, timingDamage, type Timing } from './timing';
export { timingDamage, type Timing };
export interface SlashChallenge { question: string; text: string; options: string[]; answer: number; level: string; color: string; textIsWord?: boolean }
export interface SlashResult { correct: boolean; choice: number; ms: number; timing: Timing; execution: number }

// ---- physical difficulty: adapts to timing skill only, kept per device ----
const SKILL_KEY = 'yomichi.slashSkill';
let skill = (() => { try { return Number(localStorage.getItem(SKILL_KEY) ?? 0.3); } catch { return 0.3; } })();
const tune = () => ({
  sweepMs: 1500 - 650 * skill,                 // marker travel time: 1.5 s (new) → 0.85 s (expert)
  zoneCenter: 0.78,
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
    <div class="cs-banner"><span class="cs-tag">読解 Character Slash <span class="lvl">${c.level}</span></span><div class="cs-q" lang="ja">${ja(c.question)}</div></div>
    <div class="cs-text${c.textIsWord ? ' word' : ''}" lang="ja">${ja(c.textIsWord ? c.text.replace(/^\[|\]$/g, '') : c.text)}</div>
    <div class="cs-answers">${c.options.map((o, i) => `
      <div class="cs-row" data-i="${i}"><div class="cs-ans" lang="ja">${ja(o)}</div>
        <div class="cs-guide"><div class="cs-zone"></div><div class="cs-marker"></div></div>
        <button class="cs-node" data-i="${i}" aria-label="Strike answer ${i + 1}"></button></div>`).join('')}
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
      row.classList.add(correct ? 'right' : 'wrong', `t-${timing}`);
      if (correct) { learnTiming(timing); row.querySelector('.cs-guide')!.classList.add('cut'); }
      else rows[c.answer].classList.add('right');           // show the correct answer after a mistake
      const label = document.createElement('div');
      label.className = 'cs-grade';
      label.textContent = correct ? timing.toUpperCase() : 'MISS';
      row.appendChild(label);
      window.setTimeout(() => {
        root.classList.remove('open');
        window.setTimeout(() => root.remove(), 200);
        resolve({ correct, choice: locked, ms: pressAt - shown, timing, execution: EXECUTION[timing] });
      }, correct ? 650 : 1500);
    };
    let pos = 0, t0 = 0;
    // graded at the exact release moment, not the last drawn frame (matters on slow frames)
    const onUp = () => { if (locked >= 0) finish(gradeTiming(Math.min(1, (performance.now() - t0) / T.sweepMs), T.zoneCenter, T.zoneHalf)); };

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
        pos = Math.min(1, (performance.now() - t0) / T.sweepMs);
        marker.style.left = `${pos * 100}%`;
        if (pos >= 1) { finish('poor'); return; }           // held too long: the strike goes out late
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }));
  });
}

/*
 * Asset notes (for when the look is decided with JP): replaceable pieces are the strike node (circle,
 * ~56 px on phones, idle/pressed/locked states), the slash guide (horizontal band across one answer row),
 * the ideal zone and its perfect core, the timing marker, and the sword-trail effect on release.
 */

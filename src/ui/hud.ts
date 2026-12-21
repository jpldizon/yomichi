import { BRANCHES, type BranchId } from '../combat/branches';
import { rubyHtml, type Challenge } from '../combat/challenges';
import type { DodgeMethod } from '../input/dodge';

// HTML layer over the canvas: Japanese text, challenge panel, settings, HUD.
// Placeholder look; real UI is pending gate V4.

export interface Settings {
  dodge: Record<DodgeMethod, boolean>;
  leftHanded: boolean;
  enemy: boolean;
  showStats: boolean;
}

export const defaultSettings = (): Settings => ({
  dodge: { flick: true, swipe: false, button: false },
  leftHanded: false, enemy: true, showStats: true,
});

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

export class Hud {
  private pips = $('#pips');
  private panel = $('#challenge');
  private bar = $('#cbar');
  private toastEl = $('#toast');
  private fpsEl = $('#fps');
  private statsEl = $('#stats');
  private hpEl = $('#hp');
  private toastTimer = 0;
  private challengeEnd = 0;
  private challengeLen = 1;

  constructor(public settings: Settings, private onSettings: () => void) {
    this.pips.innerHTML = BRANCHES.map(b =>
      `<div class="pip" data-b="${b.id}" style="--c:${hex(b.color)}"><span>${b.mark}</span><i></i><i></i><i></i></div>`).join('');
    this.buildSettings();
  }

  setProgress(counts: Record<BranchId, number>, armed: BranchId | null) {
    for (const el of this.pips.querySelectorAll<HTMLElement>('.pip')) {
      const b = el.dataset.b as BranchId;
      el.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('on', i < counts[b]));
      el.classList.toggle('armed', armed === b);
    }
  }

  showChallenge(c: Challenge, onAnswer: (i: number | null, ms: number) => void) {
    const started = performance.now();
    this.challengeEnd = started + c.timeMs;
    this.challengeLen = c.timeMs;
    const b = BRANCHES.find(x => x.id === c.branch)!;
    this.panel.style.setProperty('--c', hex(b.color));
    this.panel.innerHTML =
      `<div class="ctag">${b.mark} ${b.label}</div><div class="cprompt" lang="ja">${rubyHtml(c.prompt)}</div>` +
      `<div class="copts">${c.options.map((o, i) => `<button data-i="${i}" lang="ja">${rubyHtml(o)}</button>`).join('')}</div>` +
      `<div class="cbar"><div id="cbar"></div></div>`;
    this.bar = this.panel.querySelector('#cbar') as HTMLElement;
    this.panel.classList.add('open');
    document.body.classList.add('chal');
    this.panel.querySelectorAll<HTMLButtonElement>('button').forEach(btn => {
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        this.hideChallenge();
        onAnswer(Number(btn.dataset.i), performance.now() - started);
      }, { once: true });
    });
  }

  /** Returns true when the open challenge has timed out. */
  tickChallenge(now = performance.now()): boolean {
    if (!this.panel.classList.contains('open')) return false;
    const left = Math.max(0, this.challengeEnd - now);
    this.bar.style.width = (100 * left / this.challengeLen) + '%';
    return left === 0;
  }

  hideChallenge() { this.panel.classList.remove('open'); document.body.classList.remove('chal'); }
  challengeOpen() { return this.panel.classList.contains('open'); }

  toast(msg: string, ms = 1400) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  setFps(fps: number) { this.fpsEl.textContent = `${Math.round(fps)} fps`; }
  setHp(hp: number, max: number) { this.hpEl.innerHTML = '●'.repeat(hp) + '<b>' + '●'.repeat(max - hp) + '</b>'; }

  setStats(lines: string[]) {
    this.statsEl.classList.toggle('off', !this.settings.showStats);
    this.statsEl.innerHTML = lines.join('<br>');
  }

  private buildSettings() {
    const box = $('#settings');
    const s = this.settings;
    const row = (id: string, label: string, on: boolean) =>
      `<label><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
    box.innerHTML =
      `<h3>Controls prototype v0</h3><p class="note">Grey box for gate V1. Try each dodge on its own, then together.</p>` +
      `<h4>Dodge</h4>` +
      row('d-flick', 'Joystick flick (push fast to the edge)', s.dodge.flick) +
      row('d-swipe', 'Swipe on the right side (a stroke that cuts nothing)', s.dodge.swipe) +
      row('d-button', 'Dodge button', s.dodge.button) +
      `<h4>Layout</h4>` +
      row('o-left', 'Left-handed (joystick on the right)', s.leftHanded) +
      row('o-enemy', 'Enemy active', s.enemy) +
      row('o-stats', 'Show test stats', s.showStats) +
      `<button id="s-close">Back to game</button>`;
    const bind = (id: string, fn: (v: boolean) => void) =>
      ($('#' + id) as HTMLInputElement).addEventListener('change', e => { fn((e.target as HTMLInputElement).checked); this.onSettings(); });
    bind('d-flick', v => s.dodge.flick = v);
    bind('d-swipe', v => s.dodge.swipe = v);
    bind('d-button', v => s.dodge.button = v);
    bind('o-left', v => s.leftHanded = v);
    bind('o-enemy', v => s.enemy = v);
    bind('o-stats', v => s.showStats = v);
    $('#s-close').addEventListener('click', () => box.classList.remove('open'));
    $('#gear').addEventListener('pointerdown', e => { e.stopPropagation(); box.classList.toggle('open'); });
  }
}

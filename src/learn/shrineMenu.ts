// The shrine menu: walking into a town's shrine opens 言霊の間 with its keeper, Takeda, on the left and three
// vertical banners on the right: make new ofuda, practice (おさらい), and this town's ofuda (progress).
// Japanese labels chosen by the language reviewer, 23 Dec.

import { ja } from '../ui/ui';
import { townInfo, townProgress, statusOf, readyKeys, keeperOf, type LearnItem } from './ofuda';

export type ShrineChoice = 'make' | 'practice' | 'battle' | 'warlords' | 'leave';
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
const label = (it: LearnItem) => it.kind === 'word' ? it.v.w : it.g.pat;
const meaning = (it: LearnItem) => it.kind === 'word' ? it.v.m.split(';')[0].trim() : it.g.en;
const STATE = { set: ['完成{かんせい}', 'Set'], drying: ['乾{かわ}かし中', 'Drying'], none: ['まだ', 'Not yet made'] } as const;

/* Placeholder keeper (until the art pass): a robed figure in silhouette. */
const KEEPER = `<svg viewBox="0 0 200 320" aria-hidden="true"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#f4efe6"/><stop offset="1" stop-color="#d9d0c0"/></linearGradient></defs>
  <path d="M100 18c-22 0-36 18-36 40s14 42 36 42 36-20 36-42-14-40-36-40z" fill="#e9c9a6"/>
  <path d="M64 46c4-22 20-32 36-32s32 10 36 32c-10-8-22-12-36-12s-26 4-36 12z" fill="#2b2b2b"/>
  <path d="M30 320c0-110 24-196 70-206 46 10 70 96 70 206z" fill="url(#sk)"/>
  <path d="M100 114l-30 120 30 86 30-86z" fill="#9b2c2c"/>
  <path d="M100 114c-12 8-22 24-28 44l28 18 28-18c-6-20-16-36-28-44z" fill="#fff"/></svg>`;

export function shrineMenu(town: string): Promise<ShrineChoice> {
  const info = townInfo(town), prog = townProgress(town), K = keeperOf(town);
  const left = prog.plan.filter(it => statusOf(it.key) === 'none').length;
  const canPractice = readyKeys().length > 0;
  const root = document.createElement('div');
  root.id = 'shrine-menu';
  root.innerHTML = `
    <div class="sm-head"><span lang="ja">${ja('言霊{ことだま}の間{ま}')}</span> · ${esc(info.shrine)}</div>
    <div class="sm-say mg-panel"><b lang="ja">${ja(K.name)}</b><span lang="ja">${ja(K.greet)}</span><small>${esc(K.en)}</small></div>
    <div class="sm-body">
      <div class="sm-keeper"><img src="${K.img}" alt="" onerror="this.outerHTML=window.__keeperSvg">

      </div>
      <div class="sm-banners">
        <button class="sm-banner make" data-c="make" ${left ? '' : 'disabled'}><span class="v" lang="ja">${ja('御札{おふだ}を作{つく}る')}</span><small>${left ? 'Make new ofuda' : 'All made here'}</small></button>
        <button class="sm-banner practice" data-c="practice" ${canPractice ? '' : 'disabled'}><span class="v" lang="ja">おさらい</span><small>${canPractice ? 'Practice' : 'Set an ofuda first'}</small></button>
        <button class="sm-banner progress" data-c="progress"><span class="v" lang="ja">${ja('町{まち}の御札{おふだ}')}</span><small>${prog.set}/${prog.total}</small></button>
      </div>
    </div>
    <div class="sm-games"><button class="sm-battle mg-panel" data-g="warlords">Warlords <small>new prototype</small></button><button class="sm-battle mg-panel" data-g="battle">Tower battle <small>prototype</small></button></div>
    <button class="sm-leave mg-panel"><span lang="ja">${ja('失礼{しつれい}します')}</span> · Leave</button>`;
  (window as unknown as { __keeperSvg: string }).__keeperSvg = KEEPER;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));

  const showProgress = () => {
    const pane = document.createElement('div');
    pane.className = 'sm-progress';
    const cell = (it: LearnItem) => {
      const st = statusOf(it.key);
      return `<button class="sm-of ${st}${it.kind === 'scroll' ? ' scroll' : ''}" data-k="${esc(it.key)}"><span lang="ja">${st === 'none' ? '？' : esc(label(it))}</span>${st === 'set' ? '<i lang="ja">印</i>' : ''}</button>`;
    };
    pane.innerHTML = `<div class="sm-ptitle"><span lang="ja">${ja('この町{まち}の御札{おふだ}')}</span> <b>${prog.set}/${prog.total}</b>
        <span class="sm-key"><span class="set">${ja(STATE.set[0])} ${STATE.set[1]}</span><span class="drying">${ja(STATE.drying[0])} ${STATE.drying[1]}</span><span class="none">${STATE.none[0]} ${STATE.none[1]}</span></span></div>
      <div class="sm-grid">${prog.plan.map(cell).join('')}</div>
      <div class="sm-detail">Tap an ofuda to see it.</div>
      <button class="sm-back mg-panel">← Back</button>`;
    root.appendChild(pane);
    const detail = pane.querySelector<HTMLElement>('.sm-detail')!;
    pane.querySelector('.sm-grid')!.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.sm-of'); if (!b) return;
      const it = prog.plan.find(x => x.key === b.dataset.k)!, st = statusOf(it.key);
      pane.querySelectorAll('.sm-of.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
      detail.innerHTML = st === 'none'
        ? `Not made yet · ${it.kind === 'scroll' ? 'a grammar scroll' : `an N${it.v.lv} word`}`
        : `<span lang="ja">${it.kind === 'word' ? ja(it.v.fur) : esc(it.g.pat)}</span> · ${esc(meaning(it))} · <span lang="ja">${ja(STATE[st][0])}</span> ${STATE[st][1]}`;
    });
    pane.querySelector('.sm-back')!.addEventListener('click', () => pane.remove());
  };

  return new Promise(resolve => {
    const close = (c: ShrineChoice) => { root.classList.remove('open'); setTimeout(() => root.remove(), 200); resolve(c); };
    root.querySelector('.sm-leave')!.addEventListener('click', () => close('leave'));
root.querySelectorAll<HTMLElement>('.sm-battle').forEach(b => b.addEventListener('click', () => close(b.dataset.g as ShrineChoice)));   // until the challengers move into the shops
    root.querySelector('.sm-banners')!.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.sm-banner'); if (!b || b.disabled) return;
      if (b.dataset.c === 'progress') showProgress(); else close(b.dataset.c as ShrineChoice);
    });
  });
}

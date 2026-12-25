import { ja } from './ui';
import { BOWLS } from '../world/shopTalk';
/** The ticket machine (券売機): press the bowl you want and take the ticket to the counter. */
export function ticketPanel(menu: string[], closed: (bowl: string | null) => void): HTMLDivElement {
  const el = document.createElement('div'); el.className = 'ticket-panel mg-panel'; el.dataset.menu = '1';
  const extras = menu.filter(m => !BOWLS.some(b => b.ja === m));
  el.innerHTML = `<div class="tp-title"><span lang="ja">${ja('券売機{けんばいき}')}</span> · ticket machine</div>
      <div class="tp-grid">${BOWLS.map(b => `<button class="tp-btn go" data-b="${b.id}" lang="ja">${ja(b.ja)}</button>`).join('')}${extras.map(m => `<div class="tp-btn" lang="ja">${ja(m)}</div>`).join('')}</div>
      <button class="tp-close mg-panel">Close</button>`;
  el.querySelectorAll<HTMLElement>('.go').forEach(b => b.addEventListener('click', () => closed(b.dataset.b!)));
  el.querySelector('.tp-close')!.addEventListener('click', () => closed(null)); document.body.appendChild(el); return el;
}

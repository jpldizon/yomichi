import { ja } from './ui';
/** The ticket machine (券売機): its menu, with readings. Ordering comes later; for now it is something to read. */
export function ticketPanel(menu: string[], closed: () => void): HTMLDivElement {
  const el = document.createElement('div'); el.className = 'ticket-panel mg-panel';
  el.innerHTML = `<div class="tp-title"><span lang="ja">${ja('券売機{けんばいき}')}</span> · ticket machine</div>
      <div class="tp-grid">${menu.map(m => `<div class="tp-btn" lang="ja">${ja(m)}</div>`).join('')}</div>
      <button class="tp-close mg-panel">Close</button>`;
  el.querySelector('.tp-close')!.addEventListener('click', closed); document.body.appendChild(el); return el;
}

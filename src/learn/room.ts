// Soul Script's room: the painted room behind the shrine menu and the lessons. Its light follows the clock
// (day, sunset, night, fading between them), and the camera can lean in over the paper charm on the desk,
// where the word being learned is written. The three paintings share one layout, so they are simply stacked.

const RATIO = 1672 / 941;
/** The charm in the painting, as fractions of its width and height: writing area, and the sheet's edges. */
const CHARM = { x: 0.506, top: 0.566, mid: 0.694, foot: 0.828, bottom: 0.87, left: 0.383, right: 0.628 };
export type RoomView = 'room' | 'desk' | 'write';

const ramp = (h: number, a: number, b: number) => Math.max(0, Math.min(1, (h - a) / (b - a)));
/** How much of the sunset and night paintings lies over the day one at an hour (0 to 24). Dawn uses the sunset light. */
export function roomLight(h: number): { sunset: number; night: number } {
  if (h < 12) return { sunset: 1 - ramp(h, 6, 7.5), night: 1 - ramp(h, 4.5, 6) };
  return { sunset: ramp(h, 16, 17.5), night: ramp(h, 18, 19.5) };
}
const clock = () => { const t = (window as unknown as { yomichiHour?: number }).yomichiHour; if (t !== undefined) return t; const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

export interface Room { view(v: RoomView): void; charm(text: string, opts?: { stamp?: boolean; dim?: boolean }): void; pad(): HTMLElement; destroy(): void }

/** Put the room behind `host`'s content. Sets --col (where the side panel starts, landscape) and --low (where it ends, portrait). */
export function soulRoom(host: HTMLElement, start: RoomView = 'room'): Room {
  const el = document.createElement('div'); el.className = 'soul-room';
  el.innerHTML = '<div class="sr-scene"><i class="sr-day"></i><i class="sr-sunset"></i><i class="sr-night"></i><div class="sr-charm" lang="ja"></div></div>';
  host.prepend(el);
  const scene = el.querySelector<HTMLElement>('.sr-scene')!, charmEl = el.querySelector<HTMLElement>('.sr-charm')!;
  const layer = (n: string) => el.querySelector<HTMLElement>(`.sr-${n}`)!;
  const light = () => {
    const { sunset, night } = roomLight(clock());
    for (const [n, a] of [['day', night >= 1 || sunset >= 1 ? 0 : 1], ['sunset', night >= 1 ? 0 : sunset], ['night', night]] as const) {
      const l = layer(n); if (a > 0 && !l.style.backgroundImage) l.style.backgroundImage = `url(art/soul/${n}.webp)`; l.style.opacity = String(a);
    }
  };
  let v = start, pad: HTMLElement | null = null, box = { x: 0, y: 0, w: 0, h: 0 };
  const place = () => {
    const W = host.clientWidth, H = host.clientHeight, wide = W > H, cover = Math.max(W, H * RATIO);
    const w = cover * (v === 'room' ? 1 : v === 'desk' ? (wide ? 1.22 : 1.06) : wide ? Math.max(1.6, (H * 0.8) / ((CHARM.bottom - CHARM.top) * (cover / RATIO))) : Math.min(1.35, (W * 0.98) / ((CHARM.right - CHARM.left) * cover))), h = w / RATIO;
    const px = v === 'room' || !wide ? 0.5 : 0.36, clamp = (a: number, lo: number) => Math.min(0, Math.max(lo, a));
    const x = clamp(W * px - (v === 'room' ? 0.5 : CHARM.x) * w, W - w), y = clamp(v === 'room' ? (H - h) * 0.55 : H * 0.975 - CHARM.bottom * h, H - h);
    box = { x, y, w, h }; scene.style.width = `${w}px`; scene.style.height = `${h}px`; scene.style.transform = `translate(${x}px, ${y}px)`; charmEl.style.fontSize = `${w / 100}px`;
    host.style.setProperty('--col', `${Math.round(x + CHARM.right * w + 14)}px`); host.style.setProperty('--low', `${Math.round(H - (y + CHARM.top * h) + 16)}px`);
    if (pad) seat(pad);
  };
  const seat = (p: HTMLElement) => { const s = (CHARM.foot - CHARM.top) * box.h; p.style.cssText = `left:${box.x + CHARM.x * box.w - s / 2}px;top:${box.y + CHARM.top * box.h}px;width:${s}px;height:${s}px`; };
  place(); light();
  requestAnimationFrame(() => { place(); requestAnimationFrame(() => el.classList.add('moving')); });
  window.addEventListener('resize', place); const timer = setInterval(light, 60_000);
  return {
    view(n) { if (n === v) return; v = n; if (n !== 'write') { pad?.remove(); pad = null; } place(); },
    charm(text, o = {}) {
      const n = [...text].length, size = Math.min(7.4, 14.2 / Math.max(1, n));
      charmEl.innerHTML = text ? `<span style="font-size:${size}em"></span>${o.stamp ? '<b>印</b>' : ''}` : ''; const s = charmEl.querySelector('span'); if (s) s.textContent = text;
      charmEl.classList.toggle('dim', !!o.dim);
    },
    pad() { pad?.remove(); pad = document.createElement('div'); pad.className = 'sr-pad'; host.appendChild(pad); seat(pad); return pad; },
    destroy() { window.removeEventListener('resize', place); clearInterval(timer); pad?.remove(); },
  };
}

// Reliable taps for every button. Phones drop a tap ('click') when the finger slides a little, and the game also blocks
// touch scrolling, which makes that worse. So a touch that starts and ends on the same button presses it at once, and the
// browser's own late click for that touch is ignored (it could otherwise land on whatever appeared underneath).

const SLIP = 40;                                    // px a finger may drift and still count as a tap
export function reliableTaps(doc: Document = document) {
  let down: { id: number; b: HTMLElement; x: number; y: number } | null = null, ready: HTMLElement | null = null, last = { t: -1e9, x: 0, y: 0 };
  const button = (t: EventTarget | null) => { const b = t instanceof Element ? t.closest<HTMLElement>('button, [role="button"]') : null; return b && !(b as HTMLButtonElement).disabled ? b : null; };
  const press = (b: HTMLElement) => { if (b.isConnected && !(b as HTMLButtonElement).disabled) b.click(); };
  doc.addEventListener('pointerdown', e => { ready = null; if (e.pointerType === 'mouse') return; const b = button(e.target); down = b ? { id: e.pointerId, b, x: e.clientX, y: e.clientY } : null; }, true);
  // The page started to scroll instead. Inside a scrolling panel a phone calls the slightest slide a scroll, so a quick
  // touch that hardly moved still counts as a tap (JP, 25 Dec: menu options not going on the first tap).
  let slid: { b: HTMLElement; x: number; y: number; t: number } | null = null, downAt = 0;
  doc.addEventListener('pointerdown', () => { downAt = performance.now(); slid = null; }, true);
  doc.addEventListener('pointercancel', e => { if (down?.id === e.pointerId) { slid = e.pointerType === 'touch' ? { ...down, t: downAt } : null; down = null; } }, true);
  doc.addEventListener('pointerup', e => {
    const d = down; if (!d || d.id !== e.pointerId) return; down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLIP) return;
    const over = doc.elementFromPoint(e.clientX, e.clientY), r = d.b.getBoundingClientRect(), M = 14;
    if (!(over && d.b.contains(over)) && !(e.clientX > r.left - M && e.clientX < r.right + M && e.clientY > r.top - M && e.clientY < r.bottom + M)) return;
    last = { t: performance.now(), x: e.clientX, y: e.clientY };
    // A press can remove its own button, and a touchend on a removed element never reaches the game, which then thinks the
    // finger is still down (JP's freeze, 24 Dec). So a touch presses on touchend, while the event is already on its way.
    if (e.pointerType === 'touch') ready = d.b; else press(d.b);
  }, true);
  doc.addEventListener('touchend', e => {
    const s = slid, f = e.changedTouches?.[0]; slid = null;
    if (s && f && performance.now() - s.t < 450 && Math.hypot(f.clientX - s.x, f.clientY - s.y) < 18) { last = { t: performance.now(), x: f.clientX, y: f.clientY }; press(s.b); return; }
    const b = ready; ready = null; if (b) press(b); }, true);
  doc.addEventListener('click', e => {
    if (e.isTrusted && e.detail > 0 && performance.now() - last.t < 600 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < SLIP + 20) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}

interface Finger { active: boolean; identifier: number; isDown: boolean; buttons: number; wasTouch: boolean }
/** Safety net: when a new touch starts, let go of any finger the game still counts but the screen no longer does. */
export function releaseLostFingers<F extends Finger>(fingers: () => F[], lost: (f: F) => void, win: Window = window) {
  win.addEventListener('touchstart', e => {
    const real = new Set(Array.from(e.touches, t => t.identifier));
    for (const f of fingers()) if (f.active && f.wasTouch && !real.has(f.identifier)) { f.active = false; f.isDown = false; f.buttons = 0; lost(f); }
  }, true);
}

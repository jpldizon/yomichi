// Reliable taps for every button. Phones drop a tap ('click') when the finger slides a little, and the game also blocks
// touch scrolling, which makes that worse. So a touch that starts and ends on the same button presses it at once, and the
// browser's own late click for that touch is ignored (it could otherwise land on whatever appeared underneath).

const SLIP = 40;                                    // px a finger may drift and still count as a tap
export function reliableTaps(doc: Document = document) {
  let down: { id: number; b: HTMLElement; x: number; y: number } | null = null, last = { t: -1e9, x: 0, y: 0 };
  const button = (t: EventTarget | null) => { const b = t instanceof Element ? t.closest<HTMLElement>('button, [role="button"]') : null; return b && !(b as HTMLButtonElement).disabled ? b : null; };
  doc.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const b = button(e.target); down = b ? { id: e.pointerId, b, x: e.clientX, y: e.clientY } : null; }, true);
  doc.addEventListener('pointercancel', e => { if (down?.id === e.pointerId) down = null; }, true);      // the page scrolled instead
  doc.addEventListener('pointerup', e => {
    const d = down; if (!d || d.id !== e.pointerId) return; down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLIP || !d.b.isConnected || (d.b as HTMLButtonElement).disabled) return;
    const over = doc.elementFromPoint(e.clientX, e.clientY), r = d.b.getBoundingClientRect(), M = 14;
    if (!(over && d.b.contains(over)) && !(e.clientX > r.left - M && e.clientX < r.right + M && e.clientY > r.top - M && e.clientY < r.bottom + M)) return;
    last = { t: performance.now(), x: e.clientX, y: e.clientY };
    d.b.click();
  }, true);
  doc.addEventListener('click', e => {
    if (e.isTrusted && e.detail > 0 && performance.now() - last.t < 600 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < SLIP + 20) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}

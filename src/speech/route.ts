// iPhones turn everything down ("call mode") while a page is listening, and can stay that way after the mic closes.
// So the page says which mode it wants: recording while the mic is open, and plain playback as soon as it is shut.
type Session = { type: string };
const session = () => (navigator as unknown as { audioSession?: Session }).audioSession;
const set = (type: string) => { const s = session(); if (s) try { s.type = type; } catch { /* not allowed right now */ } };
let timer = 0, open = 0;
const wakers = new Set<() => void>();
/** Sound outputs that need a nudge after the phone switches modes. */
export function onRouteBack(f: () => void) { wakers.add(f); return () => wakers.delete(f); }
export function micOpening() { open++; clearTimeout(timer); set('play-and-record'); }
/** The mic is really off (its tracks are stopped): full volume again. */
export function micClosed() {
  open = Math.max(0, open - 1); if (open) return;
  clearTimeout(timer); set('playback'); wakers.forEach(f => f());
  // then back to normal game sound, which respects the silent switch
  timer = window.setTimeout(() => { if (!open) { set('ambient'); wakers.forEach(f => f()); } }, 600);
}

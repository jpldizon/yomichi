import { strokeStats, type StrokeSample } from './geometry';

// Three dodge candidates for gate V1 (Confirmed: prototype, then choose on iPhone).
export type DodgeMethod = 'flick' | 'swipe' | 'button';

/**
 * Joystick flick: the knob goes from near the centre to near the edge quickly.
 * Feed it the knob's normalized magnitude (0..1) every frame.
 */
export class FlickDetector {
  private lowAt = -1;
  private fired = false;
  constructor(public windowMs = 130, public low = 0.3, public high = 0.92) {}

  update(mag: number, now: number): boolean {
    if (mag < this.low) { this.lowAt = now; this.fired = false; return false; }
    if (!this.fired && mag >= this.high && this.lowAt >= 0 && now - this.lowAt <= this.windowMs) {
      this.fired = true;
      return true;
    }
    return false;
  }
  reset() { this.lowAt = -1; this.fired = false; }
}

/** Right-side swipe that cut nothing: a fast, long-enough stroke. */
export function isDodgeSwipe(stroke: StrokeSample[], hitSomething: boolean, minLen = 70, maxMs = 260): boolean {
  if (hitSomething) return false;
  const s = strokeStats(stroke);
  return s.length >= minLen && s.duration <= maxMs && Math.hypot(s.dx, s.dy) >= minLen * 0.8;
}

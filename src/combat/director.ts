// Encounter director v0 (Recommended system, first version).
// Sizes enemy telegraphs to what the player is doing, so there is always
// enough time to read, listen and respond (Confirmed requirement).

export type PlayerActivity = 'free' | 'selecting' | 'challenge';

export interface DirectorConfig {
  baseTelegraphMs: number;   // warning length when the player is free
  marginMs: number;          // extra time on top of measured response time
  defaultResponseMs: number; // used until we have measurements
  minGapMs: number;          // minimum time between attacks
}

export const DEFAULT_DIRECTOR: DirectorConfig = {
  baseTelegraphMs: 900, marginMs: 400, defaultResponseMs: 1500, minGapMs: 2200,
};

export class Director {
  private responses: number[] = [];
  constructor(public cfg: DirectorConfig = DEFAULT_DIRECTOR) {}

  /** Record how long the player took to answer a challenge. */
  recordResponse(ms: number) {
    this.responses.push(ms);
    if (this.responses.length > 20) this.responses.shift();
  }

  /** 75th percentile of recent responses: generous but not padded by outliers. */
  responseEstimate(): number {
    if (!this.responses.length) return this.cfg.defaultResponseMs;
    const s = [...this.responses].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(s.length * 0.75))];
  }

  telegraphMs(activity: PlayerActivity): number {
    switch (activity) {
      case 'free': return this.cfg.baseTelegraphMs;
      case 'selecting': return this.cfg.baseTelegraphMs + 300;
      case 'challenge': return Math.max(this.cfg.baseTelegraphMs, this.responseEstimate() + this.cfg.marginMs);
    }
  }

  /** Gap before the next attack; longer while a challenge is open (heavy attacks held back). */
  gapMs(activity: PlayerActivity, rand = Math.random()): number {
    const base = this.cfg.minGapMs + rand * 1400;
    return activity === 'challenge' ? base * 1.5 : base;
  }
}

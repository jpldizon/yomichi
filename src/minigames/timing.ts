// Shared timing grades for physical execution (pure, testable). Timing never changes a language grade.

export type Timing = 'perfect' | 'good' | 'poor';

/** Timing grade from where the marker was (0–1 along the guide) when the player released. */
export function gradeTiming(x: number, center: number, half: number): Timing {
  const d = Math.abs(x - center);
  return d <= half * 0.4 ? 'perfect' : d <= half ? 'good' : 'poor';
}
export const timingDamage: Record<Timing, number> = { poor: 0.6, good: 1, perfect: 1.5 };

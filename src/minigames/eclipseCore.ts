// Spirit Eclipse rules (pure, testable): shield contact, scoring, physical grade, recovery.
// Values marked "tunable" are first proposals for playtesting (spec appendix C), not confirmed balance.

export type Polarity = 'gold' | 'purple';   // 陽 healing / 陰 cleansing

/** Smallest signed angle a − b, in (−π, π]. */
export function angDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Which half faces an orb arriving from angle `theta`, with the gold half centred on `phi`. */
export function faceAt(theta: number, phi: number): Polarity {
  return Math.abs(angDiff(theta, phi)) < Math.PI / 2 ? 'gold' : 'purple';
}

/** Seam forgiveness (tunable): an orb landing within this angle of the boundary counts for either half. */
export const SEAM = 10 * Math.PI / 180;
export function absorbs(orb: Polarity, theta: number, phi: number): boolean {
  const d = Math.abs(angDiff(theta, phi));
  if (Math.abs(d - Math.PI / 2) < SEAM) return true;
  return faceAt(theta, phi) === orb;
}

/** Combo multiplier (appendix C proposal): ×1.5 from 5, ×2 from 10, ×3 from 20. */
export const comboMult = (combo: number) => combo >= 20 ? 3 : combo >= 10 ? 2 : combo >= 5 ? 1.5 : 1;

export interface EclipseStats { arrived: number; absorbed: number; wrong: number; maxCombo: number; gold: number; purple: number; score: number }

/**
 * Physical grade 0..1, normalised by opportunities so talking longer earns nothing extra
 * (accuracy carries most of it, a sustained combo the rest).
 */
export function physicalGrade(s: EclipseStats): number {
  if (!s.arrived) return 0.5;                       // nothing arrived (very short answer): neutral, not punished
  const acc = s.absorbed / s.arrived;
  return Math.max(0, Math.min(1, acc * 0.8 + Math.min(1, s.maxCombo / 10) * 0.2));
}

export type SpokenGrade = 'correct' | 'partial' | 'wrong';
export const LANG_FACTOR: Record<SpokenGrade, number> = { correct: 1, partial: 0.45, wrong: 0 };   // tunable

/**
 * Recovery (spec appendix B): Japanese decides whether recovery happens at all; physical play scales it.
 * HP: 10–40% of max (tunable), weighted toward the gold you absorbed. Light (Abura-akago's stolen light is
 * the negative condition here): one level per three purple absorptions, at most two.
 */
export function recovery(lang: SpokenGrade, s: EclipseStats, maxHp: number): { hp: number; light: number } {
  const f = LANG_FACTOR[lang];
  if (!f) return { hp: 0, light: 0 };
  const p = physicalGrade(s);
  const total = s.gold + s.purple;
  const goldShare = total ? s.gold / total : 0.5;
  const hp = Math.round(maxHp * f * (0.10 + 0.30 * p) * Math.min(1, 0.5 + goldShare));
  const light = Math.min(2, Math.floor((s.purple * f) / 3));
  return { hp, light };
}

/** Physical difficulty, adapted from play only (never from Japanese): spawn gap and orb speed. */
export function eclipseTune(skill: number) {
  return { gapMs: 1150 - 500 * skill, speed: 0.30 + 0.22 * skill, tier: skill < 0.33 ? 1 : skill < 0.66 ? 2 : 3 };   // speed: field-radii per second
}

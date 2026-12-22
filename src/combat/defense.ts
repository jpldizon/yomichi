import type { BranchId } from './branches';

// Kanji defense resolution (design hand-off): parry = correct and strong
// execution, block = correct but late, fail = wrong kanji, or none sliced.
export type DefenseResult = 'parry' | 'block' | 'fail';

/** frac: how far through the target's visible window the slice happened (0..1). */
export function resolveDefense(slicedTarget: boolean, slicedDecoy: boolean, frac: number, parryFrac = 0.5): DefenseResult {
  if (slicedDecoy || !slicedTarget) return 'fail';
  return frac <= parryFrac ? 'parry' : 'block';
}

export function damageTaken(base: number, r: DefenseResult): number {
  return r === 'parry' ? 0 : r === 'block' ? Math.round(base * 0.5) : base;
}

/** Display cap from the design: damage numbers never show above 1,000. */
export const displayDamage = (n: number) => Math.min(1000, Math.max(0, Math.round(n)));

/**
 * Next kana's branch in the one-at-a-time stream. Biased toward the branch the
 * player is building, so selection converges in a few kana, while other
 * branches still appear so the player can change their mind.
 */
export function nextBranch(counts: Record<BranchId, number>, last: BranchId | null, rand: () => number = Math.random): BranchId {
  const ids = Object.keys(counts) as BranchId[];
  const lead = ids.reduce((a, b) => (counts[b] > counts[a] ? b : a), ids[0]);
  const hasLead = counts[lead] > 0;
  if (hasLead && rand() < 0.6) return lead;
  const others = ids.filter(b => b !== last && (!hasLead || b !== lead));
  return others[Math.floor(rand() * others.length)] ?? ids[0];
}

/** Look-alike kana groups: each selection round shows a target and similar-looking decoys. */
export const KANA_LOOKALIKES: string[][] = [
  ['は', 'ほ', 'ば', 'け'], ['あ', 'お', 'め', 'ぬ'], ['ね', 'れ', 'わ'], ['さ', 'ち', 'き'], ['る', 'ろ', 'ら'],
  ['い', 'り', 'こ'], ['ぬ', 'め', 'の'], ['う', 'つ', 'ら'], ['た', 'な', 'に'], ['シ', 'ツ', 'ソ', 'ン'],
  ['ク', 'ワ', 'ケ'], ['ウ', 'ワ', 'ラ'], ['ま', 'よ', 'は'], ['ソ', 'リ', 'ン'],
];

export function kanaRound(size = 3, rand: () => number = Math.random): { target: string; options: string[] } {
  const group = KANA_LOOKALIKES[Math.floor(rand() * KANA_LOOKALIKES.length)];
  const pool = [...group].sort(() => rand() - 0.5).slice(0, Math.min(size, group.length));
  const target = pool[Math.floor(rand() * pool.length)];
  return { target, options: pool };
}

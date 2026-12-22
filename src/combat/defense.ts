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

const ROMAJI: Record<string, string> = {
  は: 'ha', ほ: 'ho', ば: 'ba', け: 'ke', あ: 'a', お: 'o', め: 'me', ぬ: 'nu', ね: 'ne', れ: 're', わ: 'wa', さ: 'sa', ち: 'chi', き: 'ki',
  る: 'ru', ろ: 'ro', ら: 'ra', い: 'i', り: 'ri', こ: 'ko', の: 'no', う: 'u', つ: 'tsu', た: 'ta', な: 'na', に: 'ni', ま: 'ma', よ: 'yo',
  シ: 'shi', ツ: 'tsu', ソ: 'so', ン: 'n', ク: 'ku', ワ: 'wa', ケ: 'ke', ウ: 'u', ラ: 'ra', リ: 'ri',
};
export const romaji = (k: string) => ROMAJI[k] ?? k;
/** Hiragana ⇄ katakana. */
export const flipKana = (k: string) => {
  const c = k.charCodeAt(0);
  if (c >= 0x3041 && c <= 0x3096) return String.fromCharCode(c + 0x60);
  if (c >= 0x30a1 && c <= 0x30f6) return String.fromCharCode(c - 0x60);
  return k;
};
export type KanaPrompt = 'romaji' | 'reverse' | 'script';
/** What the prompt says and what each flying piece shows, so the player must recognize, not match. */
export function kanaLabels(mode: KanaPrompt, target: string, options: string[]) {
  if (mode === 'reverse') return { prompt: target, labels: options.map(romaji) };
  if (mode === 'script') return { prompt: flipKana(target), labels: options };
  return { prompt: romaji(target), labels: options };
}

/**
 * Branch steering (playtest decision B): once the first correct slice of a
 * sequence establishes a branch, 60% of rounds offer that branch; the rest
 * offer another branch so off-branch progress is still possible.
 */
export function steerBranch(established: BranchId, last: BranchId | null, rand: () => number = Math.random): BranchId {
  if (rand() < 0.6) return established;
  const ids: BranchId[] = ['reading', 'listening', 'grammar', 'speaking', 'vocab'];
  const others = ids.filter(b => b !== established && b !== last);
  return others[Math.floor(rand() * others.length)] ?? established;
}

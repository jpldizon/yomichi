import type { BranchId } from './branches';

// Kana selection state machine (Confirmed mechanic):
// slash three kana of the same branch to select it; off-branch slashes never
// erase progress within a turn; once a branch has three, slash ATTACK to commit.
// Committing clears all progress, so nothing carries into the next turn.
export const NEEDED = 3;

export type SelectionState =
  | { phase: 'choosing'; counts: Record<BranchId, number> }
  | { phase: 'armed'; branch: BranchId; counts: Record<BranchId, number> };

const zero = (): Record<BranchId, number> =>
  ({ reading: 0, listening: 0, grammar: 0, speaking: 0, vocab: 0 });

export class Selection {
  state: SelectionState = { phase: 'choosing', counts: zero() };

  /** Register a slashed kana. Returns the branch that became armed, if any. */
  slashKana(branch: BranchId): BranchId | null {
    const counts = this.state.counts;
    if (this.state.phase === 'armed') {
      // Already armed: extra slashes still count, but don't change the armed branch.
      counts[branch] = Math.min(NEEDED, counts[branch] + 1);
      return null;
    }
    counts[branch] += 1;
    if (counts[branch] >= NEEDED) {
      this.state = { phase: 'armed', branch, counts };
      return branch;
    }
    return null;
  }

  /** Slash ATTACK. Returns the committed branch, or null if nothing is armed. */
  commit(): BranchId | null {
    if (this.state.phase !== 'armed') return null;
    const b = this.state.branch;
    // every turn starts fresh: no progress carries over into the next turn (playtest decision)
    this.state = { phase: 'choosing', counts: zero() };
    return b;
  }

  count(b: BranchId): number { return this.state.counts[b]; }
  armed(): BranchId | null { return this.state.phase === 'armed' ? this.state.branch : null; }
}

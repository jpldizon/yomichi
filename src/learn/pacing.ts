// When the shrine teaches the next set. There is no daily limit: someone who plays all day can learn all day, as long
// as it sticks. Two things hold new words back, and both are cleared by playing:
//   1. every ofuda of the last set has been got right once more, after a gap, somewhere outside its lesson;
//   2. at most a handful of older words are fading (under 90% likely to be remembered). Mistakes make words fade
//      sooner, so learning too fast slows itself down.

export const GAP_MS = 10 * 60_000, DUE_OK = 5;
export interface Batch { keys: string[]; at: number }
export interface Pace { open: boolean; keys: string[]; used: string[]; pending: string[]; due: number; /** ms until answers start to count */ wait: number }
/** `vocab|v:店|spoken` is evidence for `vocab|v:店`. */
const about = (key: string, item: string) => key === item || key.startsWith(item + '|');

export function pace(batch: Batch | undefined, evidence: { t: number; key: string; ok: boolean; note?: string; kind?: string }[], due: number, now: number): Pace {
  const keys = batch?.keys ?? [], from = (batch?.at ?? 0) + GAP_MS, used: string[] = [];
  if (keys.length) {
    const left = new Set(keys);
    for (let i = evidence.length - 1; i >= 0 && left.size; i--) { const e = evidence[i]; if (e.t < from) break; if (e.ok && !e.note && e.kind !== 'assisted') for (const k of left) if (about(e.key, k)) { left.delete(k); used.push(k); } }
  }
  const pending = keys.filter(k => !used.includes(k));
  return { open: !pending.length && due <= DUE_OK, keys, used, pending, due, wait: pending.length ? Math.max(0, from - now) : 0 };
}

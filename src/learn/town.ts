// How far along a town is, and what the compass should do about it.
//   learning  spirits hide around town; fights ask what this town still needs
//   boss      everything here has been learned and got right again on a later day: the town's great spirit appears
//   cleared   he is beaten: the town turns gold, and stays gold only while you remember it
// The gold is never finished with. It is worked out from memory as it is now: words you are likely to have forgotten
// tarnish it, the compass turns orange and calls you back, and getting them right again makes it shine.
// The next town doesn't wait for any of that: its line opens once most of this town has stuck.

export type Phase = 'learning' | 'boss' | 'cleared';
/** Share of the town that must have stuck before the next town opens. */
export const NEXT_AT = 0.7;
/** This many fading ofuda in a cleared town and its spirits stir again. */
export const CALL_AT = 3;
export interface TownItem { key: string; set: boolean; /** got right again on a later day */ held: boolean; /** likely to be forgotten now */ fading: boolean; /** remembered for three weeks or more */ strong: boolean }
export interface TownState {
  phase: Phase; total: number; made: number; held: number; fading: string[];
  /** 0 to 1: the ring round the compass. How much has stuck while learning; how much is still bright afterwards. */
  ring: number;
  nextOpen: boolean; perfect: boolean; calling: boolean;
}
export function townState(items: TownItem[], beaten: boolean): TownState {
  const total = items.length, made = items.filter(i => i.set).length, held = items.filter(i => i.held).length, fading = items.filter(i => i.set && i.fading).map(i => i.key);
  const all = total > 0 && held === total, phase: Phase = beaten ? 'cleared' : all ? 'boss' : 'learning';
  return {
    phase, total, made, held, fading, ring: total ? (phase === 'cleared' ? (total - fading.length) / total : held / total) : 0,
    nextOpen: beaten || (total > 0 && held >= Math.ceil(total * NEXT_AT)),
    perfect: beaten && !fading.length && items.every(i => i.strong), calling: beaten && fading.length >= CALL_AT,
  };
}

/** The study day a moment belongs to: days turn over at 4 am, so a late night counts as one day. */
export const studyDay = (t: number) => { const d = new Date(t - 4 * 3600_000); return d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate(); };
/** Which of these ofuda were got right, unaided, on a later day than they were made. */
export function heldNow(made: { key: string; at: number }[], evidence: { t: number; key: string; ok: boolean; kind?: string; note?: string }[]): string[] {
  const by = new Map(made.map(m => [m.key, studyDay(m.at)])), out = new Set<string>();
  for (const e of evidence) {
    if (!e.ok || e.note || e.kind === 'assisted') continue;
    const k = e.key.split('|').slice(0, 2).join('|'), day = by.get(k);
    if (day !== undefined && studyDay(e.t) > day) out.add(k);
  }
  return [...out];
}

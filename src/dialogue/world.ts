// NPC memory and relationship state (Confirmed: NPCs remember interactions and learn the player's name).
// Pure data + functions so any dialogue system (Ink or otherwise) can read and write it. Saved with the game.

export interface NpcMemory {
  met: number;                 // first meeting (ms), 0 = never
  last: number;                // last conversation
  visits: number;
  knowsName: boolean;          // has the player told this NPC their name?
  rel: number;                 // relationship, -100..100 (meaning and thresholds are a design decision)
  flags: Record<string, string | number | boolean>;   // things this NPC remembers ("ordered_takoyaki": 3)
  topics: string[];            // recent topics, newest last, so lines aren't repeated
}
export interface WorldState { v: 1; player: { name?: string; reading?: string }; npcs: Record<string, NpcMemory> }

export const newWorld = (): WorldState => ({ v: 1, player: {}, npcs: {} });
const blank = (): NpcMemory => ({ met: 0, last: 0, visits: 0, knowsName: false, rel: 0, flags: {}, topics: [] });

export class World {
  constructor(public state: WorldState = newWorld(), private now: () => number = Date.now) {}
  npc(id: string): NpcMemory { return this.state.npcs[id] ??= blank(); }
  /** Call when a conversation starts. Returns true on a first meeting. */
  meet(id: string): boolean {
    const n = this.npc(id), t = this.now(), first = n.visits === 0;
    if (first) n.met = t || 1;
    n.last = t; n.visits++;
    return first;
  }
  daysSince(id: string): number { const n = this.npc(id); return n.last ? (this.now() - n.last) / 86_400_000 : Infinity; }
  setPlayerName(name: string, reading?: string) { this.state.player = { name, reading: reading ?? name }; }
  learnName(id: string) { if (this.state.player.name) this.npc(id).knowsName = true; }
  /** What the NPC calls the player: their name with an honorific once known, otherwise a fallback. */
  address(id: string, honorific = 'さん', fallback = 'お客さん'): string {
    const n = this.npc(id), p = this.state.player;
    return n.knowsName && p.name ? `${p.name}${honorific}` : fallback;
  }
  rel(id: string, delta = 0): number { const n = this.npc(id); n.rel = Math.max(-100, Math.min(100, n.rel + delta)); return n.rel; }
  flag(id: string, key: string, value?: string | number | boolean) {
    const n = this.npc(id);
    if (value !== undefined) n.flags[key] = value;
    return n.flags[key];
  }
  count(id: string, key: string): number { const v = Number(this.npc(id).flags[key] ?? 0) + 1; this.npc(id).flags[key] = v; return v; }
  topic(id: string, t: string) { const ts = this.npc(id).topics; ts.splice(ts.indexOf(t) >>> 0, ts.includes(t) ? 1 : 0); ts.push(t); if (ts.length > 12) ts.shift(); }
  recentlyDiscussed(id: string, t: string, within = 4): boolean { return this.npc(id).topics.slice(-within).includes(t); }
}

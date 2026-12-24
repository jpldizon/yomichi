// Tower battle simulation (no rendering): one lane, three buildings a side (outer 櫓, inner 櫓, 天守 castle),
// units that always appear at their own castle and walk toward the other. Pure and deterministic given its random
// source, so it can be tested and the AI tuned without a screen.
//
// Anti-snowball rules (agreed with JP, 24 Dec): units spawn at home (a deep push has a long walk for reinforcements),
// towers get stronger toward the castle, a falling tower sends out a shockwave, and the side that has lost towers
// earns more from winning a word round (handled by the battle, see roundReward).

export type Side = 0 | 1;           // 0 = player (left), 1 = challenger (right)
export type UnitId = 'ashigaru' | 'ninja' | 'ronin' | 'yumihei' | 'yoroi' | 'ozutsu';

export interface UnitDef { id: UnitId; ja: string; mark: string; cost: number; hp: number; dmg: number; every: number; range: number; speed: number; buildingsOnly?: boolean; ranged?: boolean; bldgMult?: number; en: string }
export const UNITS: UnitDef[] = [
  { id: 'ashigaru', ja: '足軽', mark: '足', cost: 2, hp: 150, dmg: 20, every: 1.0, range: 2.2, speed: 3.2, en: 'Cheap spearman. Walks and hits.' },
  { id: 'ninja', ja: '忍者', mark: '忍', cost: 2, hp: 80, dmg: 26, every: 0.7, range: 1.2, speed: 6.0, en: 'Invisible until it strikes. One huge first hit on an archer, cannon or tower.' },
  { id: 'ronin', ja: '浪人', mark: '浪', cost: 3, hp: 230, dmg: 34, every: 1.0, range: 1.3, speed: 3.4, en: 'Every third swing sends out a whirlwind that knocks enemies into the air.' },
  { id: 'yumihei', ja: '弓兵', mark: '弓', cost: 4, hp: 100, dmg: 26, every: 1.2, range: 9, speed: 3.0, ranged: true, en: 'Long range. Fires a volley that hits and slows everyone in front.' },
  { id: 'yoroi', ja: '鎧武者', mark: '鎧', cost: 6, hp: 700, dmg: 48, every: 1.4, range: 1.5, speed: 2.4, en: 'Rushes to the front of your troops and raises a shield that blocks arrows and tower shots.' },
  { id: 'ozutsu', ja: '大筒', mark: '筒', cost: 8, hp: 900, dmg: 220, every: 3.2, range: 12, speed: 1.6, buildingsOnly: true, ranged: true, en: 'Very tough siege cannon. Slow, massive shots at buildings, with splash damage.' },
];
export const UNIT = Object.fromEntries(UNITS.map(u => [u.id, u])) as Record<UnitId, UnitDef>;

/** Ability numbers, in one place for balancing. */
export const AB = {
  ambush: 140,                                                  // ninja: the hit that breaks stealth
  windEvery: 3, windDmg: 60, windLen: 10, windSpeed: 14, airborne: 0.9,   // ronin
  volleyCd: 7, volleyDmg: 26, slow: 0.5, slowFor: 2,            // yumihei
  chargeSpeed: 9, shieldFor: 5, shieldReach: 8, shieldTakes: 0.25,        // yoroi
  splash: 2.5, splashMult: 0.4,                                 // ozutsu
};

export const LANE = 100;
/** Buildings from each side's castle outward: castle, inner, outer. Stronger toward home. */
const BLD = [
  { kind: 'castle' as const, at: 4, hp: 1800, dmg: 54, every: 0.8, range: 10 },
  { kind: 'inner' as const, at: 19, hp: 1100, dmg: 42, every: 0.9, range: 9 },
  { kind: 'outer' as const, at: 33, hp: 800, dmg: 32, every: 1.0, range: 9 },
];

export interface Building { side: Side; kind: 'castle' | 'inner' | 'outer'; x: number; hp: number; max: number; dmg: number; every: number; range: number; cd: number; alive: boolean; hitAt: number }
export interface Unit { uid: number; side: Side; def: UnitDef; x: number; lane: number; hp: number; cd: number; stun: number; hitAt: number; atkAt: number;
  stealth: boolean; swings: number; volleyCd: number; slowUntil: number; airUntil: number; charging: boolean; shieldUntil: number }
export interface Wind { side: Side; x: number; end: number; lane: number; hit: Set<number> }
export interface Fx { kind: 'ambush' | 'blast' | 'block'; x: number; lane: number; t: number }
export interface Shot { from: number; to: number; side: Side; kind: 'arrow' | 'ball' | 'tower'; t: number; dur: number; lane: number }
export interface SimEvent { kind: 'fall' | 'win'; side: Side; bkind?: Building['kind']; x?: number }

export class TowerSim {
  t = 0;
  units: Unit[] = [];
  blds: Building[] = [];
  shots: Shot[] = [];
  winds: Wind[] = [];
  fx: Fx[] = [];
  events: SimEvent[] = [];
  winner: Side | null = null;
  private nextId = 1;
  constructor(private rand: () => number = Math.random) {
    for (const s of [0, 1] as Side[]) for (const b of BLD) {
      this.blds.push({ side: s, kind: b.kind, x: s === 0 ? b.at : LANE - b.at, hp: b.hp, max: b.hp, dmg: b.dmg, every: b.every, range: b.range, cd: 0, alive: true, hitAt: -9 });
    }
  }
  dir = (s: Side) => (s === 0 ? 1 : -1);
  castle = (s: Side) => this.blds.find(b => b.side === s && b.kind === 'castle')!;
  /** The enemy building a unit of side s meets first (the frontmost one still standing). */
  frontBuilding(s: Side): Building | undefined {
    const foes = this.blds.filter(b => b.side !== s && b.alive);
    return s === 0 ? foes.sort((a, b) => a.x - b.x)[0] : foes.sort((a, b) => b.x - a.x)[0];
  }
  towersLost = (s: Side) => this.blds.filter(b => b.side === s && !b.alive).length;
  spawn(s: Side, id: UnitId) {
    const d = UNIT[id], c = this.castle(s), x0 = c.x + this.dir(s) * 1.5;
    // a yoroi-musha with friends ahead of it rushes up to shield them; alone, it just walks
    const charging = id === 'yoroi' && this.units.some(u => u.side === s && !u.stealth && (u.x - x0) * this.dir(s) > 2);
    this.units.push({ uid: this.nextId++, side: s, def: d, x: c.x + this.dir(s) * 1.5, lane: (this.rand() - 0.5) * 0.8, hp: d.hp, cd: 0.3, stun: 0, hitAt: -9, atkAt: -9,
      stealth: id === 'ninja', swings: 0, volleyCd: 0, slowUntil: -9, airUntil: -9, charging, shieldUntil: -9 });
  }
  /** How far side s has pushed: its most advanced unit (0..LANE from its own end). */
  front(s: Side): number {
    const xs = this.units.filter(u => u.side === s && !u.stealth).map(u => (s === 0 ? u.x : LANE - u.x));
    return xs.length ? Math.max(...xs) : 0;
  }

  /** Damage a troop. Arrows, cannonballs and tower shots are caught by a raised shield in front of it. */
  private hurt(u: Unit, dmg: number, shot: boolean) {
    if (shot) {
      const d = this.dir(u.side);
      const g = this.units.find(k => k.side === u.side && k.hp > 0 && k.shieldUntil > this.t && (k === u || ((k.x - u.x) * d >= -0.5 && (k.x - u.x) * d <= AB.shieldReach)));
      if (g) { g.hp -= dmg * AB.shieldTakes; this.fx.push({ kind: 'block', x: g.x, lane: g.lane, t: this.t }); return; }
    }
    u.hp -= dmg; u.hitAt = this.t;
  }

  step(dt: number) {
    if (this.winner !== null) return;
    this.t += dt;
    const dist = (a: number, b: number) => Math.abs(a - b);
    // units: everyone picks a target from the same snapshot first, then all act (no first-mover advantage)
    const plans: { u: Unit; target?: Unit | Building; fb?: Building; foes: Unit[] }[] = [];
    for (const u of this.units) {
      if (u.hp <= 0) continue;
      u.cd = Math.max(0, u.cd - dt); u.volleyCd = Math.max(0, u.volleyCd - dt);
      if (u.stun > 0) { u.stun -= dt; continue; }
      const fb = this.frontBuilding(u.side), d = this.dir(u.side);
      let target: Unit | Building | undefined;
      // visible enemies in reach and in front (or overlapping), nearest first; a hidden ninja waits for a soft target
      const foes = u.def.buildingsOnly ? [] : this.units.filter(e => e.side !== u.side && e.hp > 0 && !e.stealth && (!u.stealth || e.def.ranged)
        && (e.x - u.x) * d >= -0.6 && dist(e.x, u.x) <= u.def.range).sort((p, q) => dist(p.x, u.x) - dist(q.x, u.x));
      target = foes[0];
      if (!target && fb && dist(fb.x, u.x) <= u.def.range + 1.2) target = fb;
      if (u.charging) {
        const lead = Math.max(...this.units.filter(k => k.side === u.side && k !== u && k.hp > 0 && !k.stealth).map(k => k.x * d), -Infinity);
        if (lead === -Infinity) u.charging = false;                                   // nobody left to protect
        else if (target || u.x * d >= lead + 0.8) { u.charging = false; u.shieldUntil = this.t + AB.shieldFor; }
      }
      plans.push({ u, target, fb, foes });
    }
    const blows: (() => void)[] = [];
    for (const { u, target, fb, foes } of plans) {
      const d = this.dir(u.side);
      if (target) {
        if (u.cd > 0) continue;
        u.cd = u.def.every; u.atkAt = this.t; u.swings++;
        const isUnit = 'uid' in target, shot = !!u.def.ranged;
        const hit = (e: Unit | Building, dmg: number) => blows.push(() => { if ('uid' in e) this.hurt(e, dmg, shot); else { e.hp -= dmg; e.hitAt = this.t; } });
        const arrow = (e: { x: number }, lane: number) => this.shots.push({ from: u.x, to: e.x, side: u.side, kind: u.def.id === 'ozutsu' ? 'ball' : 'arrow', t: 0, dur: u.def.id === 'ozutsu' ? 0.6 : 0.35, lane });
        if (u.stealth) {
          u.stealth = false; hit(target, AB.ambush); this.fx.push({ kind: 'ambush', x: u.x, lane: u.lane, t: this.t });
        } else if (u.def.id === 'yumihei' && isUnit && u.volleyCd <= 0) {
          u.volleyCd = AB.volleyCd;
          for (const e of foes) { hit(e, AB.volleyDmg); blows.push(() => { e.slowUntil = this.t + AB.slowFor; }); }
          for (let k = -3; k <= 3; k++) arrow({ x: u.x + d * u.def.range }, k * 0.22);
        } else {
          hit(target, u.def.dmg);
          if (shot) arrow(target, isUnit ? (target as Unit).lane : u.lane);
          if (u.def.id === 'ozutsu') {
            const tx = target.x; this.fx.push({ kind: 'blast', x: tx, lane: 0, t: this.t + 0.6 });
            for (const e of this.units) if (e.side !== u.side && e.hp > 0 && dist(e.x, tx) <= AB.splash) hit(e, u.def.dmg * AB.splashMult);
          }
          if (u.def.id === 'ronin' && u.swings % AB.windEvery === 0) this.winds.push({ side: u.side, x: u.x, end: u.x + d * AB.windLen, lane: u.lane, hit: new Set() });
        }
      } else {
        // walk, but troops don't walk through a building that is still standing
        const v = (u.charging ? AB.chargeSpeed : u.def.speed) * (u.slowUntil > this.t ? AB.slow : 1);
        let nx = u.x + d * v * dt;
        if (fb) nx = u.side === 0 ? Math.min(nx, fb.x - 1.2) : Math.max(nx, fb.x + 1.2);
        u.x = nx;
      }
    }
    // buildings shoot the nearest enemy troop they can see
    for (const b of this.blds) {
      if (!b.alive) continue;
      b.cd = Math.max(0, b.cd - dt);
      if (b.cd > 0) continue;
      let best: Unit | undefined, bd = Infinity;
      for (const e of this.units) { if (e.side === b.side || e.hp <= 0 || e.stealth) continue; const d = dist(e.x, b.x); if (d <= b.range && d < bd) { bd = d; best = e; } }
      if (best) { const e = best; b.cd = b.every; blows.push(() => this.hurt(e, b.dmg, true)); this.shots.push({ from: b.x, to: e.x, side: b.side, kind: 'tower', t: 0, dur: 0.3, lane: e.lane }); }
    }
    // whirlwinds roll forward and toss each enemy once
    for (const w of this.winds) {
      const d = this.dir(w.side), from = w.x; w.x += d * AB.windSpeed * dt;
      for (const e of this.units) {
        if (e.side === w.side || e.hp <= 0 || e.stealth || w.hit.has(e.uid)) continue;
        if ((e.x - from) * d < -1 || (w.x - e.x) * d < 0) continue;
        w.hit.add(e.uid);
        blows.push(() => { this.hurt(e, AB.windDmg, false); e.stun = Math.max(e.stun, AB.airborne); e.airUntil = this.t + AB.airborne; e.charging = false; });
      }
    }
    this.winds = this.winds.filter(w => (w.end - w.x) * this.dir(w.side) > 0);
    blows.forEach(f => f());
    this.fx = this.fx.filter(f => this.t - f.t < 0.6);
    // falls: a falling tower knocks the attackers back and stuns them (the defender gets a moment to regroup)
    for (const b of this.blds) {
      if (!b.alive || b.hp > 0) continue;
      b.alive = false; b.hp = 0;
      this.events.push({ kind: 'fall', side: b.side, bkind: b.kind, x: b.x });
      if (b.kind === 'castle') { this.winner = (1 - b.side) as Side; this.events.push({ kind: 'win', side: this.winner }); return; }
      for (const u of this.units) {
        if (u.side === b.side || u.hp <= 0 || dist(u.x, b.x) > 11) continue;
        u.x -= this.dir(u.side) * 7; u.stun = 2.0;
      }
    }
    this.units = this.units.filter(u => u.hp > 0);
    for (const s of this.shots) s.t += dt;
    this.shots = this.shots.filter(s => s.t < s.dur);
  }
}

/** Currency for winning a word round: 3, plus 1 for every tower the winner has lost (the comeback bonus). */
export const roundReward = (towersLost: number) => 3 + towersLost;
export const CAP = 10, START = 5, PASSIVE_EVERY = 16, MATCH = 180, OVERTIME = 60, ROUND = 8, ROUND_GAP = 8;

// ---------- challengers ----------
export type Difficulty = 'easy' | 'medium' | 'medhard' | 'hard';
export interface AiProfile { find: number; wrong: number; react: number; save: UnitId[]; jitter: number }
export const AI: Record<Difficulty, AiProfile> = {
  // find: chance to pick each right tile in a round; wrong: expected wrong picks; react: how readily it defends
  easy: { find: 0.4, wrong: 0.5, react: 0.35, save: ['ronin', 'yumihei'], jitter: 3 },
  medium: { find: 0.55, wrong: 0.3, react: 0.6, save: ['yumihei', 'yoroi'], jitter: 2 },
  medhard: { find: 0.7, wrong: 0.18, react: 0.8, save: ['yoroi', 'yumihei', 'ozutsu'], jitter: 1.2 },
  hard: { find: 0.85, wrong: 0.08, react: 0.95, save: ['ozutsu', 'yoroi', 'yumihei'], jitter: 0.6 },
};

/** The challenger's word-round score: right picks minus wrong picks (never below 0). */
export function aiRoundScore(p: AiProfile, targets: number, rand: () => number): number {
  let right = 0; for (let i = 0; i < targets; i++) if (rand() < p.find) right++;
  const wrong = rand() < p.wrong ? 1 : 0;
  return Math.max(0, right - wrong);
}

/** One challenger decision; returns a unit to deploy or null. Called about twice a second. */
export function aiDecide(sim: TowerSim, p: AiProfile, gold: number, rand: () => number, plan: { next?: UnitId; holdUntil: number }, me: Side = 1): UnitId | null {
  const foe = (1 - me) as Side, d = sim.dir(me);
  const fb = sim.blds.filter(b => b.side === me && b.alive).sort((a, b) => (b.x - a.x) * d)[0];   // my frontmost building
  const threats = sim.units.filter(u => u.side === foe && !u.stealth && fb && (u.x - fb.x) * d < 16);
  const threatHp = threats.reduce((s, u) => s + u.hp, 0);
  const defenders = sim.units.filter(u => u.side === me && fb && Math.abs(u.x - fb.x) < 18 && !u.def.buildingsOnly).reduce((s, u) => s + u.hp, 0);
  // defend when the player is pushing and nothing is holding them
  if (threats.length && threatHp > defenders * 0.8 && rand() < p.react) {
    const counter: UnitId[] = threats.some(u => u.def.id === 'ozutsu') ? ['ronin', 'ninja', 'ashigaru'] : threats.some(u => u.def.id === 'yoroi') ? ['ronin', 'ashigaru', 'yumihei'] : threats.some(u => u.def.ranged) ? ['ronin', 'ashigaru'] : ['yumihei', 'ronin', 'ashigaru'];
    for (const id of counter) if (UNIT[id].cost <= gold) return id;
    return null;
  }
  if (sim.t < plan.holdUntil) return null;
  // otherwise save for the planned push unit, with cheap support when the purse is full
  plan.next ??= p.save[Math.floor(rand() * p.save.length)];
  if (gold >= UNIT[plan.next].cost) { const u = plan.next; plan.next = undefined; plan.holdUntil = sim.t + p.jitter * (0.5 + rand()); return u; }
  if (gold >= CAP - 1) { plan.holdUntil = sim.t + p.jitter; return rand() < 0.5 ? 'ashigaru' : 'ninja'; }
  return null;
}

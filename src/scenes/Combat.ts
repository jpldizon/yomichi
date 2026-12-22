import * as Phaser from 'phaser';
import { branchById, type BranchId } from '../combat/branches';
import { Selection } from '../combat/selection';
import { Director } from '../combat/director';
import { ABILITIES, CHALLENGES, DEFENSE_KANJI, type Challenge } from '../combat/content';
import { resolveDefense, damageTaken, displayDamage, nextBranch, kanaRound, kanaLabels, type DefenseResult } from '../combat/defense';
import { settings } from '../core/settings';
import { segmentHitsCircle, type Pt } from '../input/geometry';
import { getUI } from '../ui/instance';
import { ja } from '../ui/ui';

// Combat prototype v1: staged encounter (design hand-off, Expedition 33 reference).
// Intro → kana one at a time → ATTACK → Japanese challenge → ability → enemy
// telegraph → kanji one at a time (parry / block / fail) → next exchange.

const PLAYER_MAX = 100, ENEMY_MAX = 600, ENEMY_NAME = '油赤子 <span class="dim">Abura-akago</span>';
type EnemyAttack = 'ember' | 'sweep' | 'false' | 'blackout';
const ATTACKS: Record<EnemyAttack, { name: string; damage: number; heavy: boolean; decoys: number }> = {
  ember:    { name: 'Ember Dart',    damage: 10, heavy: false, decoys: 2 },
  sweep:    { name: 'Lantern Sweep', damage: 20, heavy: true,  decoys: 3 },
  false:    { name: 'False Flame',   damage: 10, heavy: false, decoys: 2 },
  blackout: { name: 'Blackout',      damage: 10, heavy: false, decoys: 2 },
};

interface Target { obj: Phaser.GameObjects.Container; r: number; alive: boolean; onCut: () => void; }

export class CombatScene extends Phaser.Scene {
  private U = 1;
  private ui = getUI();
  private player!: Phaser.GameObjects.Container;
  private enemy!: Phaser.GameObjects.Container;
  private core!: Phaser.GameObjects.Arc;
  private afterimages: Phaser.GameObjects.Container[] = [];
  private lanterns: { body: Phaser.GameObjects.Rectangle; glow: Phaser.GameObjects.Arc }[] = [];
  private dark!: Phaser.GameObjects.Rectangle;
  private bars: Phaser.GameObjects.Rectangle[] = [];
  private targets: Target[] = [];
  private strokes = new Map<number, Pt[]>();
  private trail!: Phaser.GameObjects.Graphics;

  private playerHp = PLAYER_MAX;
  private enemyHp = ENEMY_MAX;
  private light = 4;               // 0..4 lit lanterns: Abura-akago's light theft
  private exposed = 0;             // bonus multiplier from parry / Grammar Break
  private interruptNextLight = false;
  private selection = new Selection();
  private kanjiDirector = new Director({ baseTelegraphMs: 900, marginMs: 300, defaultResponseMs: 1100, minGapMs: 0 });
  private lastChallenge = new Map<BranchId, string>();
  private over = false;
  private stats = { turns: 0, excellent: 0, correct: 0, wrong: 0, parry: 0, block: 0, fail: 0, kanaMiss: 0 };

  constructor() { super('combat'); }

  init() {
    this.playerHp = PLAYER_MAX; this.enemyHp = ENEMY_MAX; this.light = 4; this.exposed = 0;
    this.interruptNextLight = false; this.selection = new Selection(); this.over = false;
    this.targets = []; this.afterimages = []; this.lanterns = []; this.bars = [];
    this.stats = { turns: 0, excellent: 0, correct: 0, wrong: 0, parry: 0, block: 0, fail: 0, kanaMiss: 0 };
  }

  create() {
    this.U = Math.min(2, window.devicePixelRatio || 1);
    this.ui.mode('combat');
    this.ui.banner(null);
    this.input.addPointer(3);
    this.cameras.main.setBackgroundColor('#120f14');

    // backdrop: a night street edge with four lanterns
    const W = this.scale.width, H = this.scale.height;
    this.add.rectangle(0, 0, W * 3, H * 3, 0x17131b).setOrigin(0).setName('bg');
    this.add.graphics().setName('floor');
    for (let i = 0; i < 4; i++) {
      const body = this.add.rectangle(0, 0, 18 * this.U, 26 * this.U, 0xc0392b).setStrokeStyle(2, 0x1a0f0a);
      const glow = this.add.circle(0, 0, 46 * this.U, 0xffb347, 0.22);
      this.lanterns.push({ body, glow });
    }

    // grey-box protagonist seen from behind at three-quarters, turned toward the enemy (art pending gate V3)
    const U = this.U;
    this.player = this.add.container(0, 0, [
      this.add.ellipse(6 * U, 46 * U, 70 * U, 18 * U, 0x000000, 0.45),
      this.add.rectangle(0, 12 * U, 46 * U, 62 * U, 0x3b4a6b).setStrokeStyle(2, 0x111111),     // jacket, back view
      this.add.rectangle(-14 * U, 50 * U, 14 * U, 26 * U, 0x22262e), this.add.rectangle(12 * U, 50 * U, 14 * U, 26 * U, 0x22262e),
      this.add.circle(4 * U, -32 * U, 19 * U, 0xe8c9a8).setStrokeStyle(2, 0x111111),              // head
      this.add.ellipse(0, -38 * U, 40 * U, 30 * U, 0x1c1714),                                    // hair from behind
      this.add.rectangle(26 * U, 6 * U, 10 * U, 40 * U, 0x3b4a6b).setAngle(-25),                  // arm raised toward the enemy
    ]).setDepth(4);
    this.enemy = this.makeFlame(1);
    this.core = this.enemy.getByName('core') as Phaser.GameObjects.Arc;
    this.dark = this.add.rectangle(0, 0, W * 3, H * 3, 0x000000, 0).setOrigin(0).setDepth(5);
    this.trail = this.add.graphics().setDepth(30);
    for (let i = 0; i < 2; i++) this.bars.push(this.add.rectangle(0, 0, W * 3, 0, 0x000000).setOrigin(0).setDepth(40));

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.layout, this); this.ui.banner(null); });
    this.time.addEvent({ delay: 130, loop: true, callback: () => this.smoke() });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.strokes.set(p.id, [{ x: p.x, y: p.y }]));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    const up = (p: Phaser.Input.Pointer) => this.strokes.delete(p.id);
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);

    (window as unknown as { yomichi: unknown }).yomichi = { combat: this }; // test hook
    this.ui.hp('player', this.playerHp, PLAYER_MAX, 'You');
    this.ui.hp('enemy', this.enemyHp, ENEMY_MAX, ENEMY_NAME);
    this.ui.progress(this.selection.state.counts, null);
    void this.run();
  }

  // ---------- layout and visuals ----------
  private positions() {
    const W = this.scale.width, H = this.scale.height, portrait = H > W;
    // Pokémon / Expedition 33 staging: the player is near the camera on the left, seen from behind;
    // the enemy stands across the field, further away.
    return portrait
      ? { player: { x: W * 0.3, y: H * 0.76 }, enemy: { x: W * 0.68, y: H * 0.42 }, horizon: H * 0.33, lanternY: H * 0.27, field: { x: W * 0.5, y: H * 0.58 }, pScale: 1.15, eScale: 0.85 }
      : { player: { x: W * 0.27, y: H * 0.74 }, enemy: { x: W * 0.68, y: H * 0.42 }, horizon: H * 0.36, lanternY: H * 0.22, field: { x: W * 0.56, y: H * 0.62 }, pScale: 1.35, eScale: 0.8 };
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height, p = this.positions();
    this.player.setPosition(p.player.x, p.player.y).setScale(p.pScale);
    this.enemy.setPosition(p.enemy.x, p.enemy.y).setScale(p.eScale);
    this.lanterns.forEach((l, i) => {
      const x = W * (0.42 + 0.17 * i);
      l.body.setPosition(x, p.lanternY); l.glow.setPosition(x, p.lanternY);
    });
    // a receding stone street gives the scene depth
    const g = this.children.getByName('floor') as Phaser.GameObjects.Graphics;
    g.clear().fillStyle(0x1d1822, 1).fillRect(0, p.horizon, W, H - p.horizon);
    g.lineStyle(2 * this.U, 0x2a2430, 1);
    const vx = W * 0.72;
    for (let i = -6; i <= 10; i++) g.lineBetween(vx + i * W * 0.02, p.horizon, vx + i * W * 0.25, H);
    for (let k = 1; k <= 6; k++) { const y = p.horizon + (H - p.horizon) * (k / 6) ** 1.8; g.lineBetween(0, y, W, y); }
    this.dark.setSize(W, H);
    this.bars[0].setSize(W, this.bars[0].height); this.bars[1].setSize(W, this.bars[1].height).setY(H - this.bars[1].height);
    this.applyLight();
  }

  private makeFlame(alpha: number) {
    const U = this.U;
    const core = this.add.circle(0, 0, 11 * U, 0xfff1b8).setName('core');
    return this.add.container(0, 0, [
      this.add.circle(0, 6 * U, 40 * U, 0x0d0907, 0.85),   // oily dark body
      this.add.circle(0, 4 * U, 27 * U, 0xff6a13, 0.9),   // flame
      this.add.circle(0, 2 * U, 18 * U, 0xffa63d, 0.95),
      core,
    ]).setAlpha(alpha).setDepth(3);
  }

  private smoke() {
    if (!this.enemy?.visible) return;
    const s = this.add.circle(this.enemy.x + (Math.random() - 0.5) * 20 * this.U, this.enemy.y - 20 * this.U, (8 + Math.random() * 8) * this.U, 0x3a3238, 0.5).setDepth(2);
    this.tweens.add({ targets: s, y: s.y - 70 * this.U, x: s.x + (Math.random() - 0.5) * 40 * this.U, alpha: 0, scale: 2, duration: 1400, onComplete: () => s.destroy() });
  }

  private applyLight() {
    this.lanterns.forEach((l, i) => { const lit = i < this.light; l.glow.setAlpha(lit ? 0.24 : 0.02); l.body.setFillStyle(lit ? 0xc0392b : 0x3a1d1a); });
    this.dark.setAlpha((4 - this.light) * 0.13);
    // as light fades, afterimages and the true body become harder to tell apart
    const dim = 0.35 + 0.15 * this.light;
    this.afterimages.forEach(a => a.setAlpha(Math.min(0.95, dim + 0.25)));
  }

  private wait(ms: number) { return new Promise<void>(r => this.time.delayedCall(ms, () => r())); }
  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) { return new Promise<void>(r => this.tweens.add({ ...cfg, onComplete: () => r() })); }

  private popNumber(x: number, y: number, text: string, color: string, big = false) {
    const t = this.add.text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: `${(big ? 40 : 30) * this.U}px`, color, fontStyle: 'bold', stroke: '#000', strokeThickness: 6 * this.U })
      .setOrigin(0.5).setDepth(35);
    this.tweens.add({ targets: t, y: y - 60 * this.U, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  // ---------- slashing ----------
  private onMove(p: Phaser.Input.Pointer) {
    const s = this.strokes.get(p.id);
    if (!s) return;
    const a = s[s.length - 1], b = { x: p.x, y: p.y };
    s.push(b);
    if (s.length > 12) s.shift();
    for (const t of this.targets) {
      if (t.alive && segmentHitsCircle(a, b, t.obj, t.r)) { t.alive = false; t.onCut(); }
    }
  }

  private makeTarget(text: string, color: number, opts: { kanji?: boolean; size?: number; label?: boolean } = {}) {
    const U = this.U, r = (opts.size ?? 46) * U;
    const bg = opts.kanji
      ? this.add.rectangle(0, 0, r * 2, r * 2, 0x0e0c12, 0.92).setStrokeStyle(3 * U, 0xf2efe6, 0.9)
      : this.add.circle(0, 0, r, color, 0.95).setStrokeStyle(4 * U, 0xffffff, 0.9);
    const t = this.add.text(0, 0, text, {
      fontFamily: opts.kanji ? '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif' : '"Hiragino Sans", "Noto Sans JP", sans-serif',
      fontSize: `${Math.round(opts.label ? r * 0.42 : text.length > 2 ? r * 0.62 : text.length > 1 ? r * 0.8 : r * 1.1)}px`, color: opts.label ? '#111' : '#fff', fontStyle: 'bold',
    }).setOrigin(0.5);
    return this.add.container(0, 0, [bg, t]).setDepth(20);
  }

  private cutBurst(x: number, y: number, color: number) {
    for (let i = 0; i < 8; i++) {
      const p = this.add.rectangle(x, y, 6 * this.U, 16 * this.U, color).setDepth(25).setRotation(Math.random() * 3);
      const a = (i / 8) * Math.PI * 2;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * 60 * this.U, y: y + Math.sin(a) * 60 * this.U, alpha: 0, duration: 380, onComplete: () => p.destroy() });
    }
  }

  /** Random, non-overlapping spots across the open field (avoids the HUD, the prompt and the player). */
  private randomSpots(n: number, minDist: number): { x: number; y: number }[] {
    const W = this.scale.width, H = this.scale.height, portrait = H > W, P = this.player;
    const box = portrait ? { x0: W * 0.1, x1: W * 0.9, y0: H * 0.36, y1: H * 0.66 } : { x0: W * 0.36, x1: W * 0.93, y0: H * 0.34, y1: H * 0.86 };
    const spots: { x: number; y: number }[] = [];
    for (let tries = 0; spots.length < n && tries < 400; tries++) {
      const x = box.x0 + Math.random() * (box.x1 - box.x0), y = box.y0 + Math.random() * (box.y1 - box.y0);
      if (Math.hypot(x - P.x, y - P.y) < 110 * this.U) continue;
      if (spots.every(s => Math.hypot(s.x - x, s.y - y) >= minDist)) spots.push({ x, y });
    }
    while (spots.length < n) spots.push({ x: box.x0 + Math.random() * (box.x1 - box.x0), y: box.y0 + Math.random() * (box.y1 - box.y0) });
    return spots;
  }

  // ---------- encounter flow ----------
  private async run() {
    await this.intro();
    while (!this.over) {
      this.stats.turns++;
      await this.playerTurn();
      if (this.enemyHp <= 0) { await this.victory(); return; }
      await this.wait(350);
      await this.enemyTurn();
      if (this.playerHp <= 0) { await this.defeat(); return; }
      await this.wait(300);
    }
  }

  private async intro() {
    const H = this.scale.height, p = this.positions();
    this.enemy.setPosition(this.scale.width + 120 * this.U, p.enemy.y - 80 * this.U);
    this.bars.forEach(b => b.setSize(this.scale.width, 0));
    await this.tween({ targets: this.bars, height: H * 0.1, duration: 350, ease: 'Cubic.easeOut',
      onUpdate: () => { this.bars[0].setSize(this.scale.width, this.bars[0].height); this.bars[1].setSize(this.scale.width, this.bars[1].height).setY(this.scale.height - this.bars[1].height); } });
    void this.tween({ targets: this.enemy, x: p.enemy.x, y: p.enemy.y, duration: 900, ease: 'Back.easeOut' });
    await this.ui.card(`<div class="title" lang="ja">油赤子</div><div class="sub">Abura-akago</div><p>A wandering flame from old Ōmi (Shiga) that steals the light around it.</p>`, undefined, 1900);
    await this.tween({ targets: this.bars, height: 0, duration: 300,
      onUpdate: () => { this.bars[0].setSize(this.scale.width, this.bars[0].height); this.bars[1].setSize(this.scale.width, this.bars[1].height).setY(this.scale.height - this.bars[1].height); } });
  }

  // ----- player turn -----
  private async playerTurn() {
    const branch = await this.selectBranch();
    await this.sliceAttack(branch);
    const c = this.pickChallenge(branch);
    this.ui.banner(null);
    const res = await this.ui.challenge(c);
    const ab = ABILITIES[branch];
    if (!res.correct) {
      this.stats.wrong++;
      this.ui.toast(`${ab.name} fizzles`);
      await this.wait(500);
      return;
    }
    this.stats.correct++;
    const excellent = res.ms <= ab.excellentMs;
    if (excellent) this.stats.excellent++;
    await this.executeAbility(branch, excellent, c);
    await this.wait(600); // player recovery after ability (0.5–1 s)
  }

  /** Each round: a target kana plus look-alikes, all in one branch colour. Slice the right one. */
  private selectBranch(): Promise<BranchId> {
    return new Promise(resolve => {
      let last: BranchId | null = null;
      const round = () => {
        if (this.over) return;
        const branch = nextBranch(this.selection.state.counts, last);
        last = branch;
        const b = branchById(branch);
        const { target, options } = kanaRound(3);
        const { prompt, labels } = kanaLabels(settings.kanaPrompt, target, options);
        this.ui.banner(this.ui.sliceKanaText(prompt), b.color);
        let resolved = false;
        const pieces: { t: Target; tw: Phaser.Tweens.Tween }[] = [];
        const kill = () => { for (const p of pieces) { p.tw.stop(); this.tweens.killTweensOf(p.t.obj); if (p.t.obj.active) p.t.obj.destroy(); p.t.alive = false; } this.targets = this.targets.filter(t => !pieces.some(p => p.t === t)); };
        const end = (next: number) => { if (resolved) return; resolved = true; kill(); this.time.delayedCall(next, round); };
        const spots = this.randomSpots(options.length, 80 * this.U);
        const lifeMs = 2800;
        options.forEach((kana, i) => {
          const label = labels[i], sp = spots[i];
          const obj = this.makeTarget(label, b.color, { size: 25 }).setPosition(sp.x, sp.y).setScale(0.4).setAlpha(0).setData('id', kana).setData('target', kana === target);
          this.tweens.add({ targets: obj, scale: 1, alpha: 1, duration: 140, delay: i * 60 });
          const dx = (Math.random() - 0.5) * 70 * this.U, dy = (Math.random() - 0.5) * 50 * this.U;
          const tw = this.tweens.add({ targets: obj, x: sp.x + dx, y: sp.y + dy, duration: lifeMs, ease: 'Sine.easeInOut',
            onComplete: () => { if (i === options.length - 1) end(150); } }); // let the round pass: no penalty
          const t: Target = { obj, r: 30 * this.U, alive: true, onCut: () => {
            if (resolved) return;
            this.cutBurst(obj.x, obj.y, kana === target ? b.color : 0xff3355);
            if (kana !== target) { // a real mistake: no progress this round
              this.stats.kanaMiss++;
              this.popNumber(obj.x, obj.y, 'MISS', '#ff6b6b');
              end(450);
              return;
            }
            const armed = this.selection.slashKana(branch);
            this.ui.progress(this.selection.state.counts, this.selection.armed());
            if (armed) { resolved = true; kill(); resolve(armed); return; }
            end(220);
          } };
          this.targets.push(t);
          pieces.push({ t, tw });
        });
      };
      round();
    });
  }

  private sliceAttack(branch: BranchId): Promise<void> {
    const b = branchById(branch), c = this.positions().field;
    this.ui.banner(`${b.mark} ${ABILITIES[branch].name} ready. Slice <b>ATTACK</b>`, b.color);
    const obj = this.makeTarget('ATTACK', 0xffffff, { size: 40, label: true }).setPosition(c.x, c.y);
    (obj.list[0] as Phaser.GameObjects.Arc).setFillStyle(0xf2efe6).setStrokeStyle(6 * this.U, b.color);
    const pulse = this.tweens.add({ targets: obj, scale: 1.06, yoyo: true, repeat: -1, duration: 260 });
    return new Promise(resolve => {
      const target: Target = { obj, r: 46 * this.U, alive: true, onCut: () => {
        pulse.stop(); this.cutBurst(obj.x, obj.y, b.color); obj.destroy();
        this.targets = this.targets.filter(t => t !== target);
        this.selection.commit();
        this.ui.progress(this.selection.state.counts, null);
        resolve();
      } };
      this.targets.push(target);
    });
  }

  private pickChallenge(branch: BranchId): Challenge {
    const pool = CHALLENGES.filter(c => c.branch === branch);
    const key = (c: Challenge) => JSON.stringify(c).slice(0, 60);
    const fresh = pool.filter(c => key(c) !== this.lastChallenge.get(branch));
    const c = fresh[Math.floor(Math.random() * fresh.length)] ?? pool[0];
    this.lastChallenge.set(branch, key(c));
    return c;
  }

  private async executeAbility(branch: BranchId, excellent: boolean, c: Challenge) {
    const ab = ABILITIES[branch], col = branchById(branch).color, U = this.U;
    const P = { x: this.player.x, y: this.player.y - 20 * U }, E = { x: this.enemy.x, y: this.enemy.y };
    if (branch === 'reading') { // Character Slash: dash in, slash, return
      const home = { x: this.player.x, y: this.player.y };
      await this.tween({ targets: this.player, x: E.x - (E.x > P.x ? 70 : -70) * U, y: E.y + 20 * U, duration: 160, ease: 'Cubic.easeIn' });
      const g = this.add.graphics().setDepth(25).lineStyle(8 * U, 0xffffff, 1).lineBetween(E.x - 60 * U, E.y - 50 * U, E.x + 60 * U, E.y + 50 * U);
      this.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
      await this.tween({ targets: this.player, x: home.x, y: home.y, duration: 220, ease: 'Cubic.easeOut' });
    } else if (branch === 'listening') { // Sound Wave: rings travel to the enemy
      for (let i = 0; i < 3; i++) {
        const r = this.add.circle(P.x, P.y, 16 * U).setStrokeStyle(5 * U, col).setDepth(25);
        this.tweens.add({ targets: r, x: E.x, y: E.y, scale: 3, alpha: 0.2, duration: 420, delay: i * 90, onComplete: () => r.destroy() });
      }
      await this.wait(560);
    } else if (branch === 'grammar') { // Grammar Break: the defense shatters
      const shell = this.add.circle(E.x, E.y, 56 * U).setStrokeStyle(6 * U, col).setDepth(25);
      await this.tween({ targets: shell, scale: 0.85, duration: 140, yoyo: true });
      shell.destroy(); this.cutBurst(E.x, E.y, col); this.cutBurst(E.x, E.y, 0xffffff);
    } else if (branch === 'speaking') { // Voice: a focused burst, wider when excellent
      const burst = this.add.circle(P.x, P.y, 20 * U, col, 0.55).setDepth(25);
      await this.tween({ targets: burst, x: E.x, y: E.y, scale: excellent ? 6 : 4, alpha: 0, duration: 450, ease: 'Cubic.easeOut' });
      burst.destroy();
    } else { // Word Projectile: the answer itself flies at the enemy
      const word = c.kind === 'choice' ? c.options[c.answer].replace(/\{[^}]*\}/g, '') : '言葉';
      const t = this.add.text(P.x, P.y, word, { fontFamily: '"Hiragino Sans", sans-serif', fontSize: `${(excellent ? 44 : 32) * U}px`, color: '#fff', fontStyle: 'bold', stroke: '#' + col.toString(16).padStart(6, '0'), strokeThickness: 8 * U }).setOrigin(0.5).setDepth(25);
      await this.tween({ targets: t, x: E.x, y: E.y, angle: 360, duration: 380, ease: 'Quad.easeIn' });
      t.destroy();
    }

    // damage, light theft interaction, special effects
    let dmg = excellent ? ab.excellent : ab.basic;
    let note = '';
    if (this.afterimages.length) {
      if (excellent) note = 'True body revealed';
      else { dmg *= 0.5; note = 'Hit an afterimage'; }
      this.afterimages.forEach(a => a.destroy()); this.afterimages = [];
    }
    dmg *= 1 + this.exposed; this.exposed = 0;
    if (excellent && branch === 'grammar') { this.exposed = 0.25; note = note || 'Enemy exposed'; }
    if (excellent && branch === 'listening') { this.interruptNextLight = true; note = note || 'Next light attack will be interrupted'; }
    this.enemyHp -= Math.round(dmg);
    this.cameras.main.shake(excellent ? 160 : 90, excellent ? 0.01 : 0.005);
    this.tweens.add({ targets: this.enemy, scale: 1.25, yoyo: true, duration: 90 });
    this.popNumber(E.x, E.y - 50 * U, String(displayDamage(dmg)), excellent ? '#ffd54a' : '#ffffff', excellent);
    if (excellent) this.popNumber(E.x, E.y - 100 * U, 'EXCELLENT', '#ffd54a');
    if (this.light < 4) { this.light++; this.applyLight(); note = note ? `${note} · light returns` : 'Light returns'; }
    if (note) this.ui.toast(note);
    this.ui.hp('enemy', this.enemyHp, ENEMY_MAX);
  }

  // ----- enemy turn -----
  private chooseAttack(): EnemyAttack {
    const opts: EnemyAttack[] = ['ember', 'ember', 'sweep'];
    if (!this.afterimages.length) opts.push('false');
    if (this.light >= 2) opts.push('blackout');
    return opts[Math.floor(Math.random() * opts.length)];
  }

  private async enemyTurn() {
    const kind = this.chooseAttack(), atk = ATTACKS[kind];
    if (!atk.heavy && this.interruptNextLight) {
      this.interruptNextLight = false;
      this.ui.toast(`${atk.name} interrupted by Sound Wave`);
      await this.wait(700);
      return;
    }
    this.ui.banner(`<span class="enemy">${atk.name}</span>`, 0xff5d3a);
    await this.telegraph(kind);
    const result = await this.kanjiDefense(atk.decoys);
    this.stats[result]++;
    await this.landAttack(kind, result);
    this.ui.banner(null);
    await this.wait(atk.heavy ? 500 : 300);
  }

  private async telegraph(kind: EnemyAttack) {
    const U = this.U;
    if (kind === 'ember') { // compresses and brightens
      await this.tween({ targets: this.enemy, scale: 0.7, duration: 500, ease: 'Sine.easeIn' });
      this.core.setFillStyle(0xffffff);
    } else if (kind === 'sweep') { // lights flicker in sequence
      for (const l of this.lanterns) { l.glow.setAlpha(0.6); await this.wait(140); l.glow.setAlpha(0.05); }
      this.applyLight();
    } else if (kind === 'false') { // afterimages appear
      for (const dx of [-90, 90]) {
        const a = this.makeFlame(0).setPosition(this.enemy.x, this.enemy.y);
        this.afterimages.push(a);
        this.tweens.add({ targets: a, x: this.enemy.x + dx * U, y: this.enemy.y + (Math.random() - 0.5) * 50 * U, alpha: 0.8, duration: 450 });
      }
      await this.wait(500); this.applyLight();
    } else { // blackout: draws light out of the lanterns
      for (let i = 0; i < 2 && this.light > 0; i++) {
        const l = this.lanterns[this.light - 1];
        const mote = this.add.circle(l.glow.x, l.glow.y, 10 * U, 0xffb347).setDepth(6);
        this.tweens.add({ targets: mote, x: this.enemy.x, y: this.enemy.y, duration: 380, onComplete: () => mote.destroy() });
        this.light--; this.applyLight();
        await this.wait(260);
      }
    }
  }

  /** Kanji defense: the target and look-alike decoys appear together; slice the one the prompt names. */
  private kanjiDefense(decoys: number): Promise<DefenseResult> {
    const item = DEFENSE_KANJI[Math.floor(Math.random() * DEFENSE_KANJI.length)];
    const set = Phaser.Utils.Array.Shuffle([item.kanji, ...Phaser.Utils.Array.Shuffle([...item.decoys]).slice(0, decoys)]);
    const windowMs = Phaser.Math.Clamp(this.kanjiDirector.responseEstimate() * 1.7, 1300, 2600);
    this.ui.banner(`🛡 ${this.ui.sliceKanjiText(item.reading, item.meaning)}`, 0xf2efe6);
    const W = this.scale.width, U = this.U;
    const legibility = 0.45 + 0.55 * (this.light / 4); // stolen light makes kanji harder to read
    const size = 28;
    const spots = this.randomSpots(set.length, 90 * U);
    return new Promise(resolve => {
      let done = false;
      const cards: Target[] = [];
      const clear = () => { for (const c of cards) { c.alive = false; this.tweens.killTweensOf(c.obj); if (c.obj.active) c.obj.destroy(); } this.targets = this.targets.filter(t => !cards.includes(t)); };
      const finish = (r: DefenseResult) => { if (done) return; done = true; timer.remove(); bar.destroy(); clear(); resolve(r); };
      const shownAt = this.time.now + 120;
      set.forEach((k, i) => {
        const { x, y } = spots[i];
        const obj = this.makeTarget(k, 0, { kanji: true, size }).setPosition(x, y).setScale(0.6).setAlpha(0);
        this.tweens.add({ targets: obj, scale: 1, alpha: legibility, duration: 120 });
        this.tweens.add({ targets: obj, y: y + 8 * U, yoyo: true, repeat: -1, duration: 700 + i * 90, ease: 'Sine.easeInOut' });
        const t: Target = { obj, r: size * 1.25 * U, alive: true, onCut: () => {
          const elapsed = Math.max(0, this.time.now - shownAt);
          const isTarget = k === item.kanji;
          if (isTarget) this.kanjiDirector.recordResponse(elapsed);
          this.cutBurst(obj.x, obj.y, isTarget ? 0xffffff : 0xff3355);
          finish(resolveDefense(isTarget, !isTarget, elapsed / windowMs));
        } };
        cards.push(t); this.targets.push(t);
      });
      // a shrinking bar shows the parry half and the block half of the window
      const bar = this.add.rectangle(W / 2, 150 * U, Math.min(W * 0.5, 300 * U), 6 * U, 0x7fe3ff).setDepth(21);
      this.tweens.add({ targets: bar, scaleX: 0, duration: windowMs, ease: 'Linear',
        onUpdate: () => bar.setFillStyle(bar.scaleX > 0.5 ? 0x7fe3ff : 0xc8d0ff) });
      const timer = this.time.delayedCall(windowMs + 120, () => finish('fail'));
    });
  }

  private async landAttack(kind: EnemyAttack, r: DefenseResult) {
    const atk = ATTACKS[kind], U = this.U;
    const P = { x: this.player.x, y: this.player.y - 20 * U };
    const shot = this.add.circle(this.enemy.x, this.enemy.y, (atk.heavy ? 26 : 16) * U, 0xff7a1a).setDepth(24);
    this.tweens.add({ targets: this.enemy, scale: 1, duration: 120 });
    this.core.setFillStyle(0xfff1b8);
    await this.tween({ targets: shot, x: P.x, y: P.y, duration: atk.heavy ? 320 : 240, ease: 'Quad.easeIn' });
    const dmg = damageTaken(atk.damage, r);
    if (r === 'parry') {
      this.cutBurst(P.x, P.y, 0xffffff);
      await this.tween({ targets: shot, x: this.enemy.x, y: this.enemy.y, duration: 220 });
      this.exposed = 0.25;
      this.popNumber(P.x, P.y - 60 * U, 'PARRY', '#7fe3ff', true);
      this.ui.toast('Parried. The flame is briefly vulnerable (next hit +25%)');
    } else {
      this.playerHp -= dmg;
      this.cameras.main.shake(r === 'fail' ? 160 : 80, r === 'fail' ? 0.012 : 0.005);
      if (r === 'fail') this.cameras.main.flash(120, 255, 60, 60);
      this.popNumber(P.x, P.y - 60 * U, r === 'block' ? `BLOCK ${dmg}` : String(dmg), r === 'block' ? '#c8d0ff' : '#ff6b6b', r === 'fail');
      this.ui.hp('player', this.playerHp, PLAYER_MAX);
    }
    shot.destroy();
  }

  // ----- endings -----
  private summary() {
    const s = this.stats;
    return `<p class="stats">${s.turns} turns · ${s.correct} correct (${s.excellent} excellent) · ${s.wrong} missed<br>${s.parry} parries · ${s.block} blocks · ${s.fail} hits taken · ${s.kanaMiss} kana misses</p>`;
  }

  private async victory() {
    this.over = true;
    this.ui.banner(null);
    await this.tween({ targets: this.enemy, scale: 0.1, alpha: 0, duration: 700, ease: 'Cubic.easeIn' });
    this.cameras.main.flash(300, 255, 230, 180);
    this.light = 4; this.applyLight();
    await this.ui.card(`<div class="title">Dispelled</div><div class="sub" lang="ja">${ja('油赤子{あぶらあかご}')}</div><p>The lanterns burn steady again.</p>${this.summary()}`, 'Return to the street');
    this.scene.start('street', { returning: true, won: true });
  }

  private async defeat() {
    this.over = true;
    this.ui.banner(null);
    await this.ui.card(`<div class="title">Overwhelmed</div><p>The flame slips back into the dark.</p>${this.summary()}`, 'Try again');
    this.scene.restart();
  }

  update() {
    this.trail.clear();
    for (const s of this.strokes.values()) {
      for (let i = 1; i < s.length; i++) this.trail.lineStyle((3 + i * 0.8) * this.U, 0xffffff, (i / s.length) * 0.85).lineBetween(s[i - 1].x, s[i - 1].y, s[i].x, s[i].y);
    }
    if (this.core) this.core.setScale(1 + Math.sin(this.time.now / 80) * 0.12);
  }
}

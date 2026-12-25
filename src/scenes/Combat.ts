import * as Phaser from 'phaser';
import { branchById, type BranchId } from '../combat/branches';
import { Selection } from '../combat/selection';
import { Director } from '../combat/director';
import { ABILITIES, type Challenge } from '../combat/content';
import { askOnly, challengeFor, watchAnswers, forgeFor, gaeshiRow, recordAnswer, recordOutcome, defenseFor, recordDefense } from '../learning/session';
import { grammarForge, contextForge } from '../minigames/grammarForge';
import { spiritEclipse } from '../minigames/spiritEclipse';
import { kotodamaGaeshi } from '../minigames/kotodamaGaeshi';
import { recovery } from '../minigames/eclipseCore';
import { characterSlash, timingDamage } from '../minigames/characterSlash';
import { echoRicochet } from '../minigames/echoRicochet';
import type { GenChallenge } from '../learning/generator';
import { resolveDefense, damageTaken, displayDamage, steerBranch, kanaRound, kanaLabels, type DefenseResult } from '../combat/defense';
import { CURRICULUM } from '../content/curriculum';
import { BRANCHES } from '../combat/branches';
import { ensureTextures, buildBackdrop, buildPlateBackdrop, PLATES, makeInkFlame, makeProtagonist, makeSeal, type Backdrop } from '../world/fx';
import { settings } from '../core/settings';
import { segmentHitsCircle, type Pt } from '../input/geometry';
import { getUI } from '../ui/instance';
import { ja } from '../ui/ui';
import { lineOf } from '../world/shopTalk';
import { say } from '../audio/voice';
import { beatTown, townInfo, townNow, townPlan } from '../learn/ofuda';
import { toWritten } from '../language/furigana';
import { bossOf, foeByArt, foesIn, nextFoe, type EnemyAttack, type Foe } from '../content/yokai';
import { closeMic, loadSpeech, speechSupported } from '../speech/service';

// Combat prototype v1: staged encounter (design hand-off, Expedition 33 reference).
// Intro → kana one at a time → ATTACK → Japanese challenge → ability → enemy
// telegraph → kanji one at a time (parry / block / fail) → next exchange.

const PLAYER_MAX = 100;
const ATTACKS: Record<EnemyAttack, { damage: number; heavy: boolean; decoys: number }> = {
  ember:    { damage: 10, heavy: false, decoys: 2 },
  sweep:    { damage: 20, heavy: true,  decoys: 3 },
  false:    { damage: 10, heavy: false, decoys: 2 },
  blackout: { damage: 10, heavy: false, decoys: 2 },
};

const LAST_HIT = 8;
interface Target { obj: Phaser.GameObjects.Container; r: number; alive: boolean; onCut: () => void; }

/**
 * Protagonist key poses (ChatGPT art). The images come on different canvases, so each pose has an anchor:
 * ox = hips, oy = soles of the feet, both as fractions of the image. All are at the same pixel scale.
 */
const HERO_POSES = {
  // s = size correction so he's the same height in every pose (ChatGPT draws him at different sizes)
  idle:  { key: 'hero-idle',  url: 'art/hero/idle.webp',  ox: 0.43, oy: 0.99, s: 1 },
  slash: { key: 'hero-slash', url: 'art/hero/slash.webp', ox: 0.41, oy: 0.943, s: 1.08 },
  wave:  { key: 'hero-wave',  url: 'art/hero/wave.webp',  ox: 0.28, oy: 0.99, s: 1.24 },
  break: { key: 'hero-break', url: 'art/hero/break.webp', ox: 0.33, oy: 0.99, s: 1.2 },
  voice: { key: 'hero-voice', url: 'art/hero/voice.webp', ox: 0.44, oy: 0.97, s: 1.12 },
  parry: { key: 'hero-parry', url: 'art/hero/parry.webp', ox: 0.42, oy: 0.99, s: 1.02 },
  hit:   { key: 'hero-hit',   url: 'art/hero/hit.webp',   ox: 0.47, oy: 0.985, s: 1 },
  vocab: { key: 'hero-vocab', url: 'art/hero/vocab.webp', ox: 0.36, oy: 0.98, s: 1.24 },
} as const;
type HeroPose = keyof typeof HERO_POSES;

/** "What does this pattern mean?" for a grammar ofuda. */
function meaningOf(key: string): GenChallenge | null {
  const g = CURRICULUM.grammar.find(x => `grammar|${x.id}` === key); if (!g) return null;
  const others = Phaser.Utils.Array.Shuffle(CURRICULUM.grammar.filter(x => x.lv === g.lv && x.fn !== g.fn && x.en !== g.en)).slice(0, 3).map(x => x.en), options = Phaser.Utils.Array.Shuffle([g.en, ...others]);
  return { kind: 'choice', branch: 'grammar', question: 'What does this pattern mean?', prompt: `${g.pat}\u3000${g.ex}`, options, answer: options.indexOf(g.en), level: `N${g.lv}`, key, sig: 'meaning', mode: 'choice' };
}

export class CombatScene extends Phaser.Scene {
  private U = 1;
  private ui = getUI();
  private player!: Phaser.GameObjects.Container;
  private enemy!: Phaser.GameObjects.Container;
  private core!: Phaser.GameObjects.Arc;
  private afterimages: Phaser.GameObjects.Container[] = [];
  private backdrop!: Backdrop;
  private heroArt = false;
  private heroH = 1;
  private heroImg?: Phaser.GameObjects.Image;
  private seqBranch: BranchId | null = null; // established by the first correct slice of a sequence
  private dark!: Phaser.GameObjects.Rectangle;
  private bars: Phaser.GameObjects.Rectangle[] = [];
  private targets: Target[] = [];
  private strokes = new Map<number, Pt[]>();
  private trail!: Phaser.GameObjects.Graphics;

  private playerHp = PLAYER_MAX;
  private foe: Foe = foesIn('')[0]; private boss = false; private town = 'dotonbori';
  /** Boss: everything from the town he hasn't heard from you yet in this fight. */
  private left = new Set<string>();
  private enemyHp = 600;
  private light = 4;               // 0..4 lit lanterns: Abura-akago's light theft
  private exposed = 0;             // bonus multiplier from parry / Grammar Break
  private forged = 0;              // Grammar Forge enhancement: bonus on the next offensive ability
  private forgedDef = 0;           // ...and damage reduction during the enemy turn in between
  private forgedUntil = 0;         // the turn by whose end it expires (spec §6: no indefinite stacking)
  private aura: Phaser.GameObjects.Container | null = null;   // Forge buff label above the hero
  private outline: Phaser.GameObjects.Image[] = [];
  private bound = 0;               // Vocabulary Binding for the next enemy turn (0..1.3)
  private bindFx: Phaser.GameObjects.GameObject[] = [];           // Forge buff: glowing outline (tinted silhouettes of the hero behind them)
  private interruptNextLight = false;
  private selection = new Selection();
  private kanjiDirector = new Director({ baseTelegraphMs: 900, marginMs: 300, defaultResponseMs: 1100, minGapMs: 0 });
  private over = false;
  private stats = { turns: 0, excellent: 0, correct: 0, wrong: 0, parry: 0, block: 0, fail: 0, kanaMiss: 0 };

  constructor() { super('combat'); }

  private static encounters = 0;
  private plate = PLATES[0];

  preload() {
    this.plate = PLATES[CombatScene.encounters % PLATES.length];
    for (const p of PLATES) if (!this.textures.exists(p.key)) this.load.image(p.key, p.url);
    for (const pose of Object.values(HERO_POSES)) if (!this.textures.exists(pose.key)) this.load.image(pose.key, pose.url);
    for (const n of ['idle', 'charge', 'lunge']) { const k = `${this.foe.art}-${n}`; if (!this.textures.exists(k)) this.load.image(k, `art/enemy/${k}.webp`); }
    if (!this.textures.exists('talisman')) this.load.image('talisman', 'art/hero/talisman.webp');
    if (!this.textures.exists('seal-ring')) this.load.image('seal-ring', 'art/ui/seal-ring.webp');
  }

  init(d: { town?: string; boss?: boolean; foe?: string } = {}) {
    this.town = d.town ?? 'dotonbori'; this.boss = !!d.boss && !!bossOf(this.town); this.foe = this.boss ? bossOf(this.town)! : foeByArt(d.foe) ?? nextFoe(this.town); this.left.clear();
    this.playerHp = PLAYER_MAX; this.enemyHp = this.foe.max; this.light = 4; this.exposed = 0; this.forged = 0; this.forgedDef = 0; this.forgedUntil = 0; this.bound = 0;
    this.interruptNextLight = false; this.selection = new Selection(); this.over = false;
    this.targets = []; this.afterimages = []; this.bars = []; this.seqBranch = null;
    this.stats = { turns: 0, excellent: 0, correct: 0, wrong: 0, parry: 0, block: 0, fail: 0, kanaMiss: 0 };
  }

  create() {
    this.U = Math.min(2, window.devicePixelRatio || 1);
    this.ui.mode('combat');
    this.ui.banner(null);
    this.input.addPointer(3);
    this.cameras.main.setBackgroundColor('#120f14');

    const W = this.scale.width, H = this.scale.height;
    ensureTextures(this);
    CombatScene.encounters++;
    this.backdrop = this.textures.exists(this.plate.key) ? buildPlateBackdrop(this, this.U, this.plate) : buildBackdrop(this, this.U);
    this.heroArt = this.textures.exists('hero-idle');
    if (this.heroArt) {
      // ChatGPT art: protagonist idle, back three-quarter view; feet at the container origin
      const tex = this.textures.get('hero-idle').getSourceImage() as HTMLImageElement;
      this.heroH = tex.height;
      const rim = this.add.image(-tex.width * 0.1, -tex.height * 0.55, 'soft').setTint(0x9a5cff).setBlendMode(Phaser.BlendModes.ADD).setScale(tex.height / 128 * 0.9, tex.height / 128 * 1.2).setAlpha(0.18);
      const shadow = this.add.ellipse(0, -tex.height * 0.01, tex.width * 0.8, tex.height * 0.08, 0x000000, 0.45);
      const img = this.add.image(0, 0, 'hero-idle').setOrigin(HERO_POSES.idle.ox, HERO_POSES.idle.oy);
      this.heroImg = img;
      this.player = this.add.container(0, 0, [rim, shadow, img]).setDepth(4);
      this.breathe();
    } else this.player = makeProtagonist(this, this.U);
    this.enemyArt = this.textures.exists(`${this.foe.art}-idle`);
    this.enemy = this.enemyArt ? this.makeAbura(false) : makeInkFlame(this, this.U, true);
    this.core = this.enemy.getByName('core') as Phaser.GameObjects.Arc;
    this.dark = this.add.rectangle(0, 0, W * 3, H * 3, 0x000000, 0).setOrigin(0).setDepth(5);
    this.trail = this.add.graphics().setDepth(30);
    for (let i = 0; i < 2; i++) this.bars.push(this.add.rectangle(0, 0, W * 3, 0, 0x000000).setOrigin(0).setDepth(40));

    this.layout();
    this.scale.on('resize', this.layout, this);
    document.body.classList.toggle('boss', this.boss);
    this.events.once('shutdown', () => { document.body.classList.remove('boss'); this.scale.off('resize', this.layout, this); this.ui.banner(null); closeMic(); askOnly(null); watchAnswers(null); });
    if (this.boss) { for (const it of townPlan(this.town)) this.left.add(it.key); askOnly(() => [...this.left]); watchAnswers(ps => { for (const q of ps) if (q.ok) this.left.delete(q.key.split('|').slice(0, 2).join('|')); }); }
    // Speaking Mode: get the speech engine ready in the background (the mic itself opens only for speaking
    // challenges: on iPhone an open mic switches audio to call mode and cuts off the listening audio)
    if (settings.speakingMode && speechSupported()) void loadSpeech().catch(() => undefined);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.strokes.set(p.id, [{ x: p.x, y: p.y }]));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    const up = (p: Phaser.Input.Pointer) => this.strokes.delete(p.id);
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);

    (window as unknown as { yomichi: unknown }).yomichi = { combat: this }; // test hook
    this.ui.hp('player', this.playerHp, PLAYER_MAX, 'You');
    this.ui.hp('enemy', this.enemyHp, this.foe.max, `${toWritten(this.foe.ja)} <span class="dim">${this.foe.en}</span>`);
    this.ui.progress(this.selection.state.counts, null);
    void this.run();
  }

  // ---------- layout and visuals ----------
  private positions() {
    const W = this.scale.width, H = this.scale.height, portrait = H > W;
    // Pokémon / Expedition 33 staging: the player is near the camera on the left, seen from behind;
    // the enemy stands across the field, further away.
    const base = portrait
      ? { player: { x: W * 0.28, y: H * 0.8 }, enemy: { x: W * 0.62, y: H * 0.56 }, horizon: H * 0.42, lanternY: H * 0.27, field: { x: W * 0.5, y: H * 0.6 }, pScale: 1.25, eScale: 0.8 }
      : { player: { x: W * 0.22, y: H * 0.8 }, enemy: { x: W * 0.64, y: H * 0.58 }, horizon: H * 0.45, lanternY: H * 0.22, field: { x: W * 0.56, y: H * 0.62 }, pScale: 1.45, eScale: 0.85 };
    if (this.heroArt) {
      // big foreground figure, feet near the bottom edge, as in the concept combat frame
      base.player = portrait ? { x: W * 0.26, y: H * 0.95 } : { x: W * 0.19, y: H * 1.0 };
      base.pScale = (portrait ? H * 0.38 : H * 0.7) / this.heroH;
    }
    if (this.enemyArt) base.enemy = portrait ? { x: W * (this.boss ? 0.62 : 0.68), y: H * 0.5 } : { x: W * 0.72, y: H * (this.boss ? 0.57 : 0.585) };
    return base;
  }

  private line(n: string) { return lineOf(`${this.foe.says}${n}`); }
  private foeCard() { const f = this.foe; return `<div class="title" lang="ja">${ja(f.ja)}</div><div class="sub">${f.sub ? `${f.en} · ${f.sub}` : f.en}</div>${this.boss ? `<p lang="ja">${ja(this.line('1').ja)}</p><p class="dim">${this.line('1').en}</p>` : `<p>${f.line}</p>`}`; }
  private enemyArt = false;
  /** Abura-akago from ChatGPT art: warm glow behind, the body image, and an invisible 'core' kept for older effects. */
  private makeAbura(ghost: boolean) {
    const glow = this.add.image(0, 0, 'soft').setTint(this.foe.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(ghost ? 0 : 0.35).setName('glow');
    const body = this.add.image(0, 0, `${this.foe.art}-idle`).setOrigin(0.5, 0.55).setName('body');
    if (ghost) body.setTint(0x9a8ab0);
    const core = this.add.circle(0, 0, 10, 0xffffff, 0).setName('core');
    const c = this.add.container(0, 0, [glow, body, core]).setDepth(3);
    this.sizeAbura(c);
    this.tweens.add({ targets: body, angle: { from: -1.2, to: 1.2 }, yoyo: true, repeat: -1, duration: 1300 + Math.random() * 400, ease: 'Sine.easeInOut' });
    if (!ghost) this.tweens.add({ targets: glow, alpha: 0.2, yoyo: true, repeat: -1, duration: 420, ease: 'Sine.easeInOut' });
    return c;
  }
  private sizeAbura(c: Phaser.GameObjects.Container) {
    const H = this.scale.height, W = this.scale.width, p = this.positions();
    const px = (this.textures.get(`${this.foe.art}-idle`).getSourceImage() as HTMLImageElement).height, k = ((H > W ? H * 0.3 : H * 0.58) / px) / p.eScale * this.foe.size;
    (c.getByName('body') as Phaser.GameObjects.Image).setScale(k);
    (c.getByName('glow') as Phaser.GameObjects.Image).setScale(k * px / 128 * (this.boss ? 1.15 : 0.7));
  }
  private enemyPose(n: 'idle' | 'charge' | 'lunge') {
    if (!this.enemyArt) return;
    for (const c of [this.enemy, ...this.afterimages]) (c.getByName('body') as Phaser.GameObjects.Image | null)?.setTexture(`${this.foe.art}-${n}`);
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height, p = this.positions();
    this.backdrop.layout(W, H, p.horizon);
    this.player.setPosition(p.player.x, p.player.y).setScale(p.pScale);
    this.enemy.setPosition(p.enemy.x, p.enemy.y).setScale(p.eScale);
    if (this.enemyArt) this.sizeAbura(this.enemy);
    this.dark.setSize(W, H);
    this.bars[0].setSize(W, this.bars[0].height); this.bars[1].setSize(W, this.bars[1].height).setY(H - this.bars[1].height);
    this.applyLight();
  }

  private applyLight() {
    this.backdrop.setLight(this.light);
    this.dark.setAlpha((4 - this.light) * 0.13);
    // as light fades, afterimages and the true body become harder to tell apart
    const dim = 0.35 + 0.15 * this.light;
    this.afterimages.forEach(a => a.setAlpha(Math.min(0.95, dim + 0.25)));
  }

  private breathe() {
    if (this.heroImg) this.tweens.add({ targets: this.heroImg, scaleY: this.heroImg.scaleX * 1.012, yoyo: true, repeat: -1, duration: 1700, ease: 'Sine.easeInOut' });
  }

  /** Switch the protagonist to a key pose (falls back to idle if that art isn't loaded). */
  private pose(name: HeroPose) {
    const p = this.textures.exists(HERO_POSES[name].key) ? HERO_POSES[name] : HERO_POSES.idle;
    const img = this.heroImg;
    if (!img) return;
    this.tweens.killTweensOf(img);
    img.setTexture(p.key).setOrigin(p.ox, p.oy).setScale(p.s);
    if (name === 'idle') this.breathe();
  }

  /** Anime-timed strike: crouch, snap to the pose with a flash, lunge, effect, hold, return. */
  /** World position of a pixel (px, py) in a pose image, e.g. the hand or mouth. */
  private artPoint(name: HeroPose, px: number, py: number) {
    const p = HERO_POSES[name], tex = this.textures.get(p.key).getSourceImage() as HTMLImageElement;
    const k = this.player.scaleX * p.s;
    return { x: this.player.x + (px - p.ox * tex.width) * k, y: this.player.y + (py - p.oy * tex.height) * k };
  }

  private async strike(name: HeroPose, effect: () => void, holdMs = 260) {
    const U = this.U, home = { x: this.player.x, y: this.player.y };
    if (!this.heroArt) { effect(); await this.wait(holdMs); return; }
    await this.tween({ targets: this.player, scaleY: this.player.scaleY * 0.96, x: home.x - 12 * U, duration: 110, ease: 'Sine.easeIn' });
    this.pose(name);
    this.player.setScale(this.positions().pScale);
    this.cameras.main.flash(60, 255, 255, 255);
    await this.tween({ targets: this.player, x: home.x + 50 * U, duration: 90, ease: 'Cubic.easeOut' });
    effect();
    await this.wait(holdMs);
    this.pose('idle');
    await this.tween({ targets: this.player, x: home.x, y: home.y, duration: 220, ease: 'Cubic.easeOut' });
  }

  /** Where effects leave from and land on the player. */
  private chest() {
    const h = this.heroArt ? this.heroH * this.player.scaleY : 80 * this.U;
    return { x: this.player.x + (this.heroArt ? h * 0.1 : 0), y: this.player.y - (this.heroArt ? h * 0.55 : 20 * this.U) };
  }

  private wait(ms: number) { return new Promise<void>(r => this.time.delayedCall(ms, () => r())); }
  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) { return new Promise<void>(r => this.tweens.add({ ...cfg, onComplete: () => r() })); }

  private popNumber(x: number, y: number, text: string, color: string, big = false) {
    const t = this.add.text(x, y, text, { fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: `${(big ? 44 : 32) * this.U}px`, color, fontStyle: 'bold', stroke: '#000', strokeThickness: 6 * this.U })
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

  private makeTarget(text: string, color: number, opts: { kanji?: boolean; size?: number; label?: boolean; mark?: string } = {}) {
    return makeSeal(this, this.U, text, color, opts);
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
    const W = this.scale.width, H = this.scale.height, portrait = H > W;
    const box = portrait ? { x0: W * 0.1, x1: W * 0.9, y0: H * 0.36, y1: H * 0.7 } : { x0: W * 0.34, x1: W * 0.93, y0: H * 0.3, y1: H * 0.8 };
    // keep clear of the prompt and the enemy's health bar where they really are on this screen, and of the branch
    // diamonds (bottom right). The letters drift a little, so the edge of one never slips underneath either.
    const k = W / window.innerWidth, m = 34 * this.U;
    const panels = ['#banner', '#ehp'].map(q => document.querySelector(q)?.getBoundingClientRect()).filter((r): r is DOMRect => !!r && r.width > 0);
    const blocked = (x: number, y: number) => panels.some(r => x > r.left * k - m && x < r.right * k + m && y > r.top * k - m && y < r.bottom * k + m) || (x > W * 0.6 && y > H - 90 * this.U);
    const spots: { x: number; y: number }[] = [], C = this.chest(), clear = this.heroArt ? Math.min(W, H) * 0.24 : 110 * this.U;
    for (let tries = 0; spots.length < n && tries < 4000; tries++) {
      const x = box.x0 + Math.random() * (box.x1 - box.x0), y = box.y0 + Math.random() * (box.y1 - box.y0);
      if (Math.hypot(x - C.x, y - C.y) < clear || blocked(x, y)) continue;
      const d = minDist * (1 - 0.5 * tries / 4000);                       // a crowded little screen: sit closer rather than under a panel
      if (spots.every(q => Math.hypot(q.x - x, q.y - y) >= d)) spots.push({ x, y });
    }
    while (spots.length < n) spots.push({ x: box.x0 + Math.random() * (box.x1 - box.x0), y: box.y0 + Math.random() * (box.y1 - box.y0) });
    return spots;
  }

  // ---------- encounter flow ----------
  private async run() {
    await this.intro();
    while (!this.over) {
      this.stats.turns++;
      if (this.forgedUntil && this.stats.turns > this.forgedUntil) this.clearForge();
      await this.playerTurn();
      if (this.enemyHp <= 0) { if (this.boss && !await this.lastLight()) { await this.defeat(); return; } await this.victory(); return; }
      await this.wait(350);
      await this.enemyTurn();
      if (this.bound) this.clearBinding();          // Binding lasts one enemy turn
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
    if (this.boss) { void say(this.line('1').ja); this.time.delayedCall(640, () => { this.cameras.main.shake(700, 0.012); this.cameras.main.flash(260, (this.foe.glow >> 16) & 255, (this.foe.glow >> 8) & 255, this.foe.glow & 255); }); }
    await this.ui.card(this.foeCard(), undefined, this.boss ? 5200 : 1900);
    await this.tween({ targets: this.bars, height: 0, duration: 300,
      onUpdate: () => { this.bars[0].setSize(this.scale.width, this.bars[0].height); this.bars[1].setSize(this.scale.width, this.bars[1].height).setY(this.scale.height - this.bars[1].height); } });
  }

  // ----- player turn -----
  private async playerTurn() {
    const branch = await this.selectBranch();
    await this.sliceAttack(branch);
    this.ui.banner(null);
    if (branch === 'grammar') { if (Math.random() < 0.6) await this.grammarForgeTurn(); else await this.contextForgeTurn(); return; }
    if (branch === 'vocab') { await this.gaeshiTurn(); return; }
    if (branch === 'speaking') { if (settings.speakingMode && speechSupported()) await this.spiritEclipseTurn(); else await this.substituteRecovery(); return; }
    const c = this.pickChallenge(branch);
    if (branch === 'reading' && c.kind === 'choice') { await this.readingSlash(c); return; }
    if (branch === 'listening' && c.kind === 'listen') { await this.listeningRicochet(c); return; }
    const res = await this.ui.challenge(c);
    recordAnswer(c, res, 'combat');   // every answer is evidence for the learner model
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
    // player recovery after an ability (0.5–1 s): settle back into stance
    const ps = this.positions().pScale;
    await this.tween({ targets: this.player, scaleY: ps * 0.94, duration: 180, yoyo: true, ease: 'Sine.easeInOut' });
    await this.wait(300);
  }

  /** Reading: Character Slash. Correctness decides whether the strike lands; timing scales its damage. */
  private async readingSlash(c: Extract<GenChallenge, { kind: 'choice' }>, asRecovery = false) {
    const r = await characterSlash({ question: c.question, text: c.prompt, options: c.options, answer: c.answer, level: c.level,
      color: '#' + branchById('reading').color.toString(16).padStart(6, '0'), textIsWord: c.sig === 'kanji' });
    recordOutcome({ language: { parts: [{ key: c.key, ok: r.correct, sig: c.sig }], mode: 'choice', assisted: false, ms: r.ms },
      execution: { score: r.execution, label: r.timing } }, 'combat');
    if (!r.correct) { this.stats.wrong++; this.ui.toast(asRecovery ? 'No recovery' : 'Character Slash misses'); await this.wait(400); return; }
    this.stats.correct++;
    if (r.timing === 'perfect') this.stats.excellent++;
    if (asRecovery) { await this.restore(r.timing === 'perfect' ? 1 : r.timing === 'good' ? 0.65 : 0.35); return; }
    await this.executeAbility('reading', r.timing === 'perfect', c, timingDamage[r.timing]);
    const ps = this.positions().pScale;
    await this.tween({ targets: this.player, scaleY: ps * 0.94, duration: 180, yoyo: true, ease: 'Sine.easeInOut' });
    await this.wait(300);
  }

  /**
   * Grammar: Grammar Forge. Each stage is its own evidence (build and particles are recognition, the
   * conjugation is typed production). The forge strikes lightly and enhances the next non-grammar ability.
   */
  private async grammarForgeTurn(asRecovery = false) {
    const g = forgeFor();
    const r = await grammarForge({ s: g.s, decoys: g.decoys, particles: g.particles, level: g.level,
      color: '#' + branchById('grammar').color.toString(16).padStart(6, '0') });
    const nPrt = r.prt.grades.length;
    recordOutcome({ language: { parts: [
      { key: g.key, ok: r.build.ok, sig: 'build' },
      ...(nPrt ? [{ key: `${g.key}|prt`, ok: r.prt.ok, score: r.prt.grades.filter(x => x !== 'wrong').length / nPrt, sig: 'prt' }] : []),
    ], mode: 'choice', assisted: false, ms: r.build.ms + r.prt.ms } }, 'combat');
    if (!r.conj.skipped) {
      const p = g.s.pred;
      recordOutcome({ language: { parts: [{ key: `${g.key}|conj`, ok: r.conj.ok, sig: 'conj' },
        ...(p.verb && p.form ? [{ key: `conj|${p.verb}|${p.form}`, ok: r.conj.ok, sig: 'forge' }] : [])],
        mode: 'typed', assisted: false, ms: r.conj.ms } }, 'combat');
    }
    if (!r.stagesRight) { this.stats.wrong++; this.ui.toast('The forge cracks'); await this.wait(400); return; }
    this.stats.correct++;
    if (r.excellent) this.stats.excellent++;
    if (asRecovery) { await this.restore(r.stagesRight / 3); return; }
    await this.grantForge(Math.min(0.6, 0.15 * r.stagesRight + (r.excellent ? 0.15 : 0)), Math.min(0.4, 0.1 * r.stagesRight + (r.excellent ? 0.1 : 0)), r.stagesRight < 3);
  }

  /**
   * Speaking: Spirit Eclipse. Japanese decides whether recovery happens; the shield game scales it.
   * Mic or speech-model failures fall back to the Speaking Mode OFF substitution (no spoken evidence).
   */
  private async spiritEclipseTurn() {
    const c = this.pickChallenge('speaking');
    if (c.kind !== 'speak') return;
    const r = await spiritEclipse({ situation: c.situation, accepted: c.accepted, level: c.level, color: '#' + branchById('speaking').color.toString(16).padStart(6, '0') });
    if (r.technical === 'mic' || r.technical === 'speech') {
      this.ui.toast(r.technical === 'mic' ? 'The microphone isn’t available, so another technique takes over' : 'Speech recognition isn’t ready, so another technique takes over');
      await this.wait(900); await this.substituteRecovery(); return;
    }
    if (r.technical === 'unclear' || !r.grade) { this.ui.toast('Couldn’t hear it clearly. No recovery this time (not counted as a mistake)'); await this.wait(700); return; }
    if (!r.trusted) recordOutcome({ language: { parts: [{ key: c.key, ok: r.grade === 'correct' || (r.assisted && r.grade === 'partial'), score: r.grade === 'partial' ? 0.5 : undefined, sig: c.sig }],
      mode: 'spoken', assisted: r.assisted, ms: r.ms, transcript: r.heard } }, 'combat');
    if (r.grade === 'wrong') { this.stats.wrong++; this.ui.toast('The restoration fails'); await this.wait(500); return; }
    this.stats.correct++;
    if (r.grade === 'correct' && r.physical >= 0.85) this.stats.excellent++;
    const rec = recovery(r.grade, r.stats, PLAYER_MAX);
    await this.applyRecovery(rec.hp, rec.light, r.best ? `New best ${r.stats.score.toLocaleString()}` : '');
  }

  /**
   * Speaking Mode OFF (spec §7): another branch's minigame plays as normal, but its effect becomes recovery.
   * Only that branch's skill is logged; nothing counts as speaking. Kotodama Gaeshi joins once it exists.
   */
  private async substituteRecovery() {
    const pick = (['reading', 'listening', 'grammar', 'vocab'] as const)[Math.floor(Math.random() * 4)];
    this.ui.toast('Restoration technique');
    if (pick === 'grammar') { await this.grammarForgeTurn(true); return; }
    if (pick === 'vocab') { await this.gaeshiTurn(true); return; }
    const c = this.pickChallenge(pick);
    if (pick === 'reading' && c.kind === 'choice') await this.readingSlash(c, true);
    else if (pick === 'listening' && c.kind === 'listen') await this.listeningRicochet(c, true);
  }
  /** Recovery from a substitute minigame's performance (0..1); correctness was already required. Tunable. */
  private async restore(perf: number) {
    const hp = Math.round(PLAYER_MAX * (0.10 + 0.25 * perf));
    await this.applyRecovery(hp, perf >= 0.6 ? 1 : 0, '');
  }
  private async applyRecovery(hp: number, light: number, extra: string) {
    const P = this.chest(), U = this.U;
    const healed = Math.min(hp, PLAYER_MAX - this.playerHp);
    this.playerHp += healed;
    const lightBack = Math.min(light, 4 - this.light);
    if (lightBack) { this.light += lightBack; this.applyLight(); }
    for (let i = 0; i < 3; i++) {
      const ring = this.add.circle(P.x, P.y + 30 * U, 30 * U).setStrokeStyle(4 * U, i === 1 && lightBack ? 0x9a6bff : 0xf2c14e, 0.9).setDepth(23);
      this.tweens.add({ targets: ring, y: P.y - 60 * U, scale: 2.2, alpha: 0, duration: 700, delay: i * 140, onComplete: () => ring.destroy() });
    }
    if (healed) this.popNumber(P.x, P.y - 70 * U, `+${healed}`, '#8dffb0', true);
    this.ui.hp('player', this.playerHp, PLAYER_MAX);
    const parts = [healed ? `HP +${healed}` : this.playerHp >= PLAYER_MAX ? 'HP already full' : '', lightBack ? `light +${lightBack}` : '', extra].filter(Boolean);
    this.ui.toast(`Restored · ${parts.join(' · ') || 'nothing to restore'}`);
    await this.wait(800);
  }

  /** Vocabulary: Kotodama Gaeshi. Builds Binding instead of damage (spec §8). */
  private async gaeshiTurn(asRecovery = false) {
    const kinds = Phaser.Utils.Array.Shuffle(['meaning', 'reading', 'kanji'] as const as unknown as ('meaning' | 'reading' | 'kanji')[]);
    let i = 0;
    const r = await kotodamaGaeshi({ rows: () => gaeshiRow(kinds[i++ % 3]), hardRow: () => gaeshiRow(Math.random() < 0.5 ? 'reading' : 'kanji', true),
      color: '#' + branchById('vocab').color.toString(16).padStart(6, '0') });
    for (const e of r.evidence) recordOutcome({ language: { parts: e.parts, mode: e.mode, assisted: false, ms: e.ms } }, 'combat');
    if (!r.banished) { this.stats.wrong++; this.ui.toast(asRecovery ? 'No recovery' : 'No spirits banished'); await this.wait(400); return; }
    this.stats.correct++;
    if (r.banished === r.targets && !r.mistakes) this.stats.excellent++;
    if (asRecovery) { await this.restore(Math.min(1, r.binding)); return; }
    await this.applyBinding(r.binding, r.koikoi === 'won');
  }
  /** Binding: the next enemy attack is weakened and the kanji defense gets more time. Never fewer decoys. */
  private async applyBinding(b: number, koikoi: boolean) {
    this.bound = Math.min(1.3, b);
    this.bindFx.forEach(o => o.destroy()); this.bindFx = [];
    const E = { x: this.enemy.x, y: this.enemy.y }, U = this.U;
    for (let k = 0; k < 3; k++) {
      const ring = this.add.ellipse(E.x, E.y, (170 + k * 40) * U, (60 + k * 14) * U).setStrokeStyle(3 * U, 0xffd54a, 0.85).setDepth(26).setAngle(-15 + k * 15);
      this.tweens.add({ targets: ring, angle: ring.angle + (k % 2 ? -360 : 360), duration: 6000 + k * 1500, repeat: -1 });
      this.bindFx.push(ring);
    }
    const label = this.add.text(E.x, E.y - 150 * U, '語 BOUND', { fontFamily: 'Georgia, serif', fontSize: `${14 * U}px`, fontStyle: 'bold', color: '#ffe08a', stroke: '#3a2400', strokeThickness: 5 * U }).setOrigin(0.5).setDepth(27);
    this.bindFx.push(label);
    this.tweens.add({ targets: this.enemy, scale: this.positions().eScale * 0.88, duration: 400, ease: 'Back.easeOut' });   // the flames compress
    this.ui.toast(`Bound ${Math.round(this.bound * 100)}%${koikoi ? ' · こいこい' : ''} · next attack weaker, more time to defend`);
    await this.wait(800);
  }
  private clearBinding() {
    this.bound = 0; this.bindFx.forEach(o => o.destroy()); this.bindFx = [];
    this.tweens.add({ targets: this.enemy, scale: this.positions().eScale, duration: 300 });
  }

  /** Grammar never attacks (spec §6): it grants an enhancement for the enemy turn and the next player turn. */
  private async grantForge(dmg: number, def: number, partial = false) {
    this.forged = dmg; this.forgedDef = def; this.forgedUntil = this.stats.turns + 1;
    const U = this.U;
    this.pose('break');
    this.aura?.destroy();
    const h = this.heroArt ? this.heroH * this.player.scaleY : 120 * U;
    // outline: solid gold silhouettes of the current pose, nudged in a ring behind the hero; a wider, fainter ring glows
    this.outline.forEach(o => o.destroy()); this.outline = [];
    if (this.heroImg) {
      const img = this.heroImg, idx = (this.player as Phaser.GameObjects.Container).getIndex(img);
      for (const [rad, alpha, n] of [[7, 0.22, 16], [3.2, 0.95, 12]] as const) for (let i = 0; i < n; i++) {
        const o = this.add.image(0, 0, img.texture.key).setTint(0xffd54a).setTintMode(Phaser.TintModes.FILL).setAlpha(alpha);
        if (rad > 5) o.setBlendMode(Phaser.BlendModes.ADD);
        o.setData('dx', Math.cos(i / n * Math.PI * 2) * rad).setData('dy', Math.sin(i / n * Math.PI * 2) * rad);
        (this.player as Phaser.GameObjects.Container).addAt(o, idx);
        this.outline.push(o);
      }
      this.syncOutline();
      this.tweens.add({ targets: this.outline.slice(0, 16), alpha: 0.08, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 300 });
    }
    const label = this.add.text(0, -h * 0.6, '文 FORGED', { fontFamily: 'Georgia, serif', fontSize: `${14 * U}px`, fontStyle: 'bold', color: '#ffe08a', stroke: '#3a2400', strokeThickness: 5 * U }).setOrigin(0.5);
    this.aura = this.add.container(0, 0, [label]).setDepth(6);
    this.followAura();
    this.tweens.add({ targets: label, y: label.y - 4 * U, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.ui.toast(`${partial ? 'Partly forged' : 'Forged'} · guard −${Math.round(def * 100)}% damage · next attack +${Math.round(dmg * 100)}%`);
    await this.wait(700);
    this.pose('idle');
  }
  private clearForge() { this.forged = 0; this.forgedDef = 0; this.forgedUntil = 0; this.aura?.destroy(); this.aura = null; this.outline.forEach(o => o.destroy()); this.outline = []; }

  /** Grammar: Context Forge. Grammar patterns are set into a sentence; conjugation drills are typed. */
  private async contextForgeTurn() {
    const c = this.pickChallenge('grammar');
    if (c.kind !== 'choice') return;
    const color = '#' + branchById('grammar').color.toString(16).padStart(6, '0');
    const t = c.typed;
    const r = await contextForge(t ? { mode: 'type', dict: t.dict, kana: t.kana, written: t.written, label: t.label, level: c.level, color }
      : { mode: 'pick', question: c.question, prompt: c.prompt, options: c.options, answer: c.answer, level: c.level, color });
    recordOutcome({ language: { parts: [{ key: c.key, ok: r.correct, sig: c.sig }], mode: t ? 'typed' : 'choice', assisted: false, ms: r.ms } }, 'combat');
    if (!r.correct) { this.stats.wrong++; this.ui.toast('The forge cracks'); await this.wait(400); return; }
    this.stats.correct++;
    if (r.excellent) this.stats.excellent++;
    await this.grantForge(r.excellent ? 0.45 : 0.3, r.excellent ? 0.3 : 0.2);
  }

  /** Listening: Echo Ricochet. A charged hit locks an answer; physical misses are re-shot, never graded. */
  private async listeningRicochet(c: Extract<GenChallenge, { kind: 'listen' }>, asRecovery = false) {
    const r = await echoRicochet({ question: c.question, audio: c.audio, options: c.options, answer: c.answer, level: c.level,
      color: '#' + branchById('listening').color.toString(16).padStart(6, '0') });
    if (!r.answered) { this.ui.toast('The echo faded'); await this.wait(400); return; }   // no language evidence: nothing was answered
    recordOutcome({ language: { parts: [{ key: c.key, ok: r.correct, sig: c.sig }], mode: 'choice', assisted: r.replays >= 2, ms: r.ms },
      execution: { score: r.execution, label: `shots:${r.shots} bounces:${r.bounces}/${r.need} replays:${r.replays}` } }, 'combat');
    if (!r.correct) { this.stats.wrong++; this.ui.toast(asRecovery ? 'No recovery' : 'Echo Ricochet misses'); await this.wait(400); return; }
    this.stats.correct++;
    const excellent = r.shots === 1 && r.replays === 0;
    if (excellent) this.stats.excellent++;
    if (asRecovery) { await this.restore(r.execution); return; }
    await this.executeAbility('listening', excellent, c, r.damageScale);
    const ps = this.positions().pScale;
    await this.tween({ targets: this.player, scaleY: ps * 0.94, duration: 180, yoyo: true, ease: 'Sine.easeInOut' });
    await this.wait(300);
  }

  /**
   * Kana selection rounds. The opening round of a sequence shows the target in every branch colour
   * (plus decoys), so the player deliberately chooses a branch with the first correct slice.
   * Later rounds lean 60% toward that branch (playtest decision B).
   */
  private selectBranch(): Promise<BranchId> {
    return new Promise(resolve => {
      let last: BranchId | null = null;
      const round = () => {
        if (this.over) return;
        const { target, options } = kanaRound(3);
        const { prompt, labels } = kanaLabels(settings.kanaPrompt, target, options);
        const label = (k: string) => options.includes(k) ? labels[options.indexOf(k)] : kanaLabels(settings.kanaPrompt, k, [k]).labels[0];
        type Piece = { kana: string; branch: BranchId };
        let pieces: Piece[];
        if (!this.seqBranch) {
          // opening round: the target appears in only two branch colours among four decoys,
          // so the player still picks a branch but has to read to do it (let it pass for a different pair)
          const pair = Phaser.Utils.Array.Shuffle(BRANCHES.map(b => b.id)).slice(0, 2);
          const extra = kanaRound(3).options.filter(k => k !== target && !options.includes(k));
          const decoys = [...options.filter(k => k !== target), ...extra].slice(0, 4);
          pieces = [...pair.map(b => ({ kana: target, branch: b })),
            ...decoys.map(k => ({ kana: k, branch: BRANCHES[Math.floor(Math.random() * 5)].id }))];
          this.ui.banner(`${this.ui.sliceKanaText(prompt)} <span class="build">choose a branch</span>`);
        } else {
          const branch = steerBranch(this.seqBranch, last);
          last = branch;
          pieces = options.map(k => ({ kana: k, branch }));
          const sb = branchById(this.seqBranch);
          this.ui.banner(`${this.ui.sliceKanaText(prompt)} <span class="build" style="color:#${sb.color.toString(16).padStart(6, '0')}">${sb.mark} ${sb.label} ${this.selection.count(this.seqBranch)}/3</span>`, branchById(branch).color);
        }
        let resolved = false;
        const objs: { t: Target; tw: Phaser.Tweens.Tween }[] = [];
        const kill = () => { for (const p of objs) { p.tw.stop(); this.tweens.killTweensOf(p.t.obj); if (p.t.obj.active) p.t.obj.destroy(); p.t.alive = false; } this.targets = this.targets.filter(t => !objs.some(p => p.t === t)); };
        const end = (next: number) => { if (resolved) return; resolved = true; kill(); this.time.delayedCall(next, round); };
        const spots = this.randomSpots(pieces.length, (pieces.length > 4 ? 66 : 80) * this.U);
        const lifeMs = pieces.length > 4 ? 3600 : 2800;
        Phaser.Utils.Array.Shuffle(pieces).forEach((pc, i) => {
          const b = branchById(pc.branch), sp = spots[i];
          const obj = this.makeTarget(label(pc.kana), b.color, { size: 25, mark: b.mark }).setPosition(sp.x, sp.y).setScale(0.4).setAlpha(0)
            .setData('kind', 'kana').setData('target', pc.kana === target);
          this.tweens.add({ targets: obj, scale: 1, alpha: 1, duration: 140, delay: i * 50 });
          const dx = (Math.random() - 0.5) * 60 * this.U, dy = (Math.random() - 0.5) * 44 * this.U;
          const tw = this.tweens.add({ targets: obj, x: sp.x + dx, y: sp.y + dy, duration: lifeMs, ease: 'Sine.easeInOut',
            onComplete: () => { if (i === pieces.length - 1) end(150); } }); // let the round pass: no penalty
          const t: Target = { obj, r: 30 * this.U, alive: true, onCut: () => {
            if (resolved) return;
            this.cutBurst(obj.x, obj.y, pc.kana === target ? b.color : 0xff3355);
            if (pc.kana !== target) { // a real mistake: this round gives no progress (decision A)
              this.stats.kanaMiss++;
              this.popNumber(obj.x, obj.y, 'MISS', '#ff6b6b');
              end(450);
              return;
            }
            if (!this.seqBranch) this.seqBranch = pc.branch;
            const armed = this.selection.slashKana(pc.branch);
            this.ui.progress(this.selection.state.counts, this.selection.armed());
            if (armed) { resolved = true; kill(); resolve(armed); return; }
            end(220);
          } };
          this.targets.push(t);
          objs.push({ t, tw });
        });
      };
      round();
    });
  }

  private sliceAttack(branch: BranchId): Promise<void> {
    const b = branchById(branch), c = this.positions().field;
    this.ui.banner(`${b.mark} ${ABILITIES[branch].name} · Slice <b>ATTACK</b>`, b.color);
    const obj = this.makeTarget('ATTACK', b.color, { size: 40, label: true, mark: b.mark }).setPosition(c.x, c.y).setData('kind', 'attack');
    const pulse = this.tweens.add({ targets: obj, scale: 1.06, yoyo: true, repeat: -1, duration: 260 });
    return new Promise(resolve => {
      const target: Target = { obj, r: 46 * this.U, alive: true, onCut: () => {
        pulse.stop(); this.cutBurst(obj.x, obj.y, b.color); obj.destroy();
        this.targets = this.targets.filter(t => t !== target);
        this.selection.commit();
        this.seqBranch = null; // the next sequence starts with a free choice of branch
        this.ui.progress(this.selection.state.counts, null);
        resolve();
      } };
      this.targets.push(target);
    });
  }

  /** Gameplay asks, learning answers: the challenge comes from the learner model's generator. */
  private pickChallenge(branch: BranchId): GenChallenge { return challengeFor(branch); }

  private async executeAbility(branch: BranchId, excellent: boolean, c: Challenge | null, scale?: number) {
    const ab = ABILITIES[branch], col = branchById(branch).color, U = this.U;
    const P = this.chest(), E = { x: this.enemy.x, y: this.enemy.y };
    if (branch === 'reading') { // Character Slash: the slash pose and a brushed arc across the enemy
      await this.strike('slash', () => {
        const g = this.add.graphics().setDepth(25);
        g.lineStyle(10 * U, 0xffffff, 0.95).beginPath(); g.arc(E.x - 40 * U, E.y + 30 * U, 90 * U, -2.2, -0.2, false); g.strokePath();
        g.lineStyle(4 * U, 0x8fb8ff, 0.8).beginPath(); g.arc(E.x - 40 * U, E.y + 30 * U, 100 * U, -2.1, -0.3, false); g.strokePath();
        this.tweens.add({ targets: g, alpha: 0, duration: 340, onComplete: () => g.destroy() });
      });
    } else if (branch === 'listening') { // Sound Wave: thrust pose, rings travel from the blade tip to the enemy
      await this.strike('wave', () => {
        const tip = this.heroArt ? { x: this.player.x + this.heroH * this.player.scaleX * 0.62, y: this.player.y - this.heroH * this.player.scaleY * 0.78 } : P;
        for (let i = 0; i < 3; i++) {
          const r = this.add.circle(tip.x, tip.y, 16 * U).setStrokeStyle(5 * U, col).setDepth(25);
          this.tweens.add({ targets: r, x: E.x, y: E.y, scale: 3, alpha: 0.2, duration: 420, delay: i * 90, onComplete: () => r.destroy() });
        }
      }, 520);
    } else if (branch === 'grammar') { // Grammar Break: the shattering-strike pose (effect drawn into the art) plus shards on the enemy
      await this.strike('break', () => {
        const shell = this.add.circle(E.x, E.y, 56 * U).setStrokeStyle(6 * U, col).setDepth(25);
        this.tweens.add({ targets: shell, scale: 0.85, duration: 120, yoyo: true, onComplete: () => { shell.destroy(); this.cutBurst(E.x, E.y, col); this.cutBurst(E.x, E.y, 0xffffff); } });
      }, 380);
    } else if (branch === 'speaking') { // Voice: the shout pose (burst drawn into the art) plus a shockwave that hits the enemy
      await this.strike('voice', () => {
        const m = this.heroArt ? this.artPoint('voice', 860, 290) : P;
        for (let i = 0; i < (excellent ? 4 : 3); i++) {
          const r = this.add.ellipse(m.x, m.y, 40 * U, 70 * U).setStrokeStyle(6 * U, col, 0.9).setDepth(25);
          this.tweens.add({ targets: r, x: E.x, y: E.y, scale: excellent ? 4 : 3, alpha: 0, duration: 380, delay: i * 70, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
        }
      }, 460);
    } else { // Word Projectile: the throw pose, the talisman (cut from the art) flies at the enemy carrying the answer
      const word = c?.kind === 'choice' ? c.options[c.answer].replace(/\{[^}]*\}/g, '') : '言葉';
      await this.strike('vocab', () => {
        const h = this.heroArt ? this.artPoint('vocab', 1010, 235) : P;
        const tal = this.textures.exists('talisman')
          ? this.add.image(h.x, h.y, 'talisman').setScale(this.player.scaleX * HERO_POSES.vocab.s * (excellent ? 1.2 : 0.95)).setDepth(25)
          : this.add.rectangle(h.x, h.y, 60 * U, 40 * U, 0xf3e6c8).setDepth(25);
        const t = this.add.text(h.x, h.y - 46 * U, word, { fontFamily: '"Hiragino Sans", sans-serif', fontSize: `${(excellent ? 34 : 26) * U}px`, color: '#fff', fontStyle: 'bold', stroke: '#' + col.toString(16).padStart(6, '0'), strokeThickness: 7 * U }).setOrigin(0.5).setDepth(26);
        this.tweens.add({ targets: tal, x: E.x, y: E.y, angle: 25, duration: 300, ease: 'Quad.easeIn', onComplete: () => { tal.destroy(); this.cutBurst(E.x, E.y, col); } });
        this.tweens.add({ targets: t, x: E.x, y: E.y - 60 * U, alpha: { from: 1, to: 0.9 }, duration: 300, ease: 'Quad.easeIn', onComplete: () => this.tweens.add({ targets: t, alpha: 0, y: t.y - 30 * U, duration: 400, onComplete: () => t.destroy() }) });
      }, 420);
    }

    // damage, light theft interaction, special effects
    let dmg = scale !== undefined ? ab.basic * scale : excellent ? ab.excellent : ab.basic;
    let note = '';
    if (this.afterimages.length) {
      if (excellent) note = 'True body revealed';
      else { dmg *= 0.5; note = 'Hit an afterimage'; }
      this.afterimages.forEach(a => a.destroy()); this.afterimages = [];
    }
    dmg *= 1 + this.exposed; this.exposed = 0;
    if (branch !== 'grammar' && this.forged) { dmg *= 1 + this.forged; note = note || 'Forged strike'; this.clearForge(); }
    if (excellent && branch === 'grammar') { this.exposed = 0.25; note = note || 'Enemy exposed'; }
    if (excellent && branch === 'listening') { this.interruptNextLight = true; note = note || 'Next light attack will be interrupted'; }
    this.enemyHp -= Math.round(dmg);
    this.cameras.main.shake(excellent ? 160 : 90, excellent ? 0.01 : 0.005);
    this.tweens.add({ targets: this.enemy, scale: this.positions().eScale * 1.2, yoyo: true, duration: 90 });
    this.popNumber(E.x, E.y - 50 * U, String(displayDamage(dmg)), excellent ? '#ffd54a' : '#ffffff', excellent);
    if (excellent) this.popNumber(E.x, E.y - 100 * U, 'EXCELLENT', '#ffd54a');
    if (this.light < 4) { this.light++; this.applyLight(); note = note ? `${note} · light returns` : 'Light returns'; }
    if (note) this.ui.toast(note);
    this.ui.hp('enemy', this.enemyHp, this.foe.max);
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
      this.ui.toast(`${this.foe.attacks[kind]} interrupted by Sound Wave`);
      await this.wait(700);
      return;
    }
    this.ui.banner(`<span class="enemy">${this.foe.attacks[kind]}</span>`, 0xff5d3a);
    await this.telegraph(kind);
    const result = await this.kanjiDefense(atk.decoys);
    this.stats[result]++;
    await this.landAttack(kind, result);
    this.ui.banner(null);
    // enemy recovery: the flame gutters and re-forms (weight, not a timing window)
    const e = this.positions().eScale, rec = atk.heavy ? 900 : 600;
    await this.tween({ targets: this.enemy, scaleX: e * 1.15, scaleY: e * 0.8, alpha: 0.75, duration: rec * 0.4, ease: 'Sine.easeOut' });
    await this.tween({ targets: this.enemy, scaleX: e, scaleY: e, alpha: 1, duration: rec * 0.6, ease: 'Back.easeOut' });
  }

  private async telegraph(kind: EnemyAttack) {
    const U = this.U;
    this.enemyPose('charge');
    if (kind === 'ember') { // compresses and brightens
      await this.tween({ targets: this.enemy, scale: this.positions().eScale * 0.7, duration: 500, ease: 'Sine.easeIn' });
      this.core.setFillStyle(0xffffff);
    } else if (kind === 'sweep') { // lights flicker in sequence
      for (const l of this.backdrop.lanterns) { const g = l.list[0] as Phaser.GameObjects.Image; g.setAlpha(1); await this.wait(140); g.setAlpha(0.05); }
      this.applyLight();
    } else if (kind === 'false') { // afterimages appear
      for (const dx of [-90, 90]) {
        const a = (this.enemyArt ? this.makeAbura(true) : makeInkFlame(this, U, false)).setPosition(this.enemy.x, this.enemy.y).setScale(this.enemy.scaleX).setAlpha(0);
        this.afterimages.push(a); if (this.enemyArt) (a.getByName('body') as Phaser.GameObjects.Image).setTexture(`${this.foe.art}-charge`);
        this.tweens.add({ targets: a, x: this.enemy.x + dx * U, y: this.enemy.y + (Math.random() - 0.5) * 50 * U, alpha: 0.8, duration: 450 });
      }
      await this.wait(500); this.applyLight();
    } else { // blackout: draws light out of the lanterns
      for (let i = 0; i < 2 && this.light > 0; i++) {
        const l = this.backdrop.lanterns[this.light - 1];
        const mote = this.add.circle(l.x, l.y, 10 * U, 0xffb347).setDepth(6);
        this.tweens.add({ targets: mote, x: this.enemy.x, y: this.enemy.y, duration: 380, onComplete: () => mote.destroy() });
        this.light--; this.applyLight();
        await this.wait(260);
      }
    }
  }

  /** Kanji defense: the target and look-alike decoys appear together; slice the one the prompt names. */
  private kanjiDefense(decoys: number): Promise<DefenseResult> {
    // content from the learner model; the window still adapts to measured reaction time, separately
    const item = defenseFor(decoys);
    const set = Phaser.Utils.Array.Shuffle([item.target, ...item.decoys]);
    // JP playtest (22 Dec): kanji need reading time, so the window runs ~1–2 s longer than a kana round (2.8 s)
    const windowMs = Phaser.Math.Clamp(this.kanjiDirector.responseEstimate() * 1.7 + 2400, 4000, 5200) + (item.target.length > 1 ? 300 : 0) + Math.min(1, this.bound) * 1500;   // Binding: more time, same decoys
    this.ui.banner(`🛡 ${this.ui.sliceKanjiText(item.reading, item.meaning, item.by)}`, 0xf2efe6);
    const W = this.scale.width, U = this.U;
    const legibility = 0.45 + 0.55 * (this.light / 4); // stolen light makes kanji harder to read
    const size = 28;
    const spots = this.randomSpots(set.length, 90 * U);
    return new Promise(resolve => {
      let done = false;
      const cards: Target[] = [];
      const clear = () => { for (const c of cards) { c.alive = false; this.tweens.killTweensOf(c.obj); if (c.obj.active) c.obj.destroy(); } this.targets = this.targets.filter(t => !cards.includes(t)); };
      const finish = (r: DefenseResult, outcome: 'correct' | 'wrong' | 'timeout', ms: number) => {
        if (done) return; done = true; timer.remove(); bar.destroy();
        recordDefense(item, outcome, ms);   // defense answers are learning evidence too
        if (outcome === 'correct') { clear(); resolve(r); return; }
        // a miss teaches: fade the decoys, blink the right kanji with its reading and meaning, then the hit lands
        const right = cards.find(c => c.obj.active && c.obj.getData('word') === item.target) ?? cards.find(c => c.obj.active);
        for (const c of cards) { c.alive = false; if (c !== right && c.obj.active) { this.tweens.killTweensOf(c.obj); this.tweens.add({ targets: c.obj, alpha: 0, duration: 200 }); } }
        this.ui.banner(`${outcome === 'timeout' ? 'Too slow' : 'Wrong one'}: 「${item.target}」 ${item.reading} · ${item.meaning}`, 0xffc96b);
        let ring: Phaser.GameObjects.Arc | null = null;
        if (right) {
          this.tweens.killTweensOf(right.obj);
          right.obj.setAlpha(1).setScale(1.25);
          ring = this.add.circle(right.obj.x, right.obj.y, right.r * 1.15).setStrokeStyle(4 * U, 0xffc96b).setDepth(right.obj.depth - 1);
          this.tweens.add({ targets: [right.obj, ring], alpha: 0.25, duration: 160, yoyo: true, repeat: 3 });
        }
        this.time.delayedCall(1300, () => { ring?.destroy(); clear(); resolve(r); });
      };
      const shownAt = this.time.now + 120;
      set.forEach((k, i) => {
        const { x, y } = spots[i];
        const obj = this.makeTarget(k, 0xf2e2c0, { kanji: true, size }).setPosition(x, y).setScale(0.6).setAlpha(0).setData('kind', 'kanji').setData('word', k);
        this.tweens.add({ targets: obj, scale: 1, alpha: legibility, duration: 120 });
        this.tweens.add({ targets: obj, y: y + 8 * U, yoyo: true, repeat: -1, duration: 700 + i * 90, ease: 'Sine.easeInOut' });
        const t: Target = { obj, r: size * 1.25 * U, alive: true, onCut: () => {
          const elapsed = Math.max(0, this.time.now - shownAt);
          const isTarget = k === item.target;
          if (isTarget) this.kanjiDirector.recordResponse(elapsed);
          this.cutBurst(obj.x, obj.y, isTarget ? 0xffffff : 0xff3355);
          finish(resolveDefense(isTarget, !isTarget, elapsed / windowMs), isTarget ? 'correct' : 'wrong', elapsed);
        } };
        cards.push(t); this.targets.push(t);
      });
      // a shrinking bar shows the parry half and the block half of the window
      const bar = this.add.rectangle(W / 2, 150 * U, Math.min(W * 0.5, 300 * U), 6 * U, 0x7fe3ff).setDepth(21);
      this.tweens.add({ targets: bar, scaleX: 0, duration: windowMs, ease: 'Linear',
        onUpdate: () => bar.setFillStyle(bar.scaleX > 0.5 ? 0x7fe3ff : 0xc8d0ff) });
      const timer = this.time.delayedCall(windowMs + 120, () => finish('fail', 'timeout', windowMs));
    });
  }

  private async landAttack(kind: EnemyAttack, r: DefenseResult) {
    const atk = ATTACKS[kind], U = this.U;
    const P = this.chest();
    const shot = this.add.circle(this.enemy.x, this.enemy.y, (atk.heavy ? 26 : 16) * U, 0xff7a1a).setDepth(24);
    this.enemyPose('lunge');
    if (this.enemyArt) { const ex = this.enemy.x; this.tweens.add({ targets: this.enemy, x: ex - 40 * U, duration: 140, yoyo: true, hold: 200, ease: 'Cubic.easeOut' }); }
    this.tweens.add({ targets: this.enemy, scale: this.positions().eScale, duration: 120 });
    this.core.setFillStyle(0xfff1c8);
    if (r !== 'fail') this.time.delayedCall(atk.heavy ? 160 : 110, () => this.pose('parry')); // blade comes up as the shot arrives
    await this.tween({ targets: shot, x: P.x, y: P.y, duration: atk.heavy ? 320 : 240, ease: 'Quad.easeIn' });
    const dmg = Math.round(damageTaken(atk.damage, r) * (1 - this.forgedDef) * (1 - 0.45 * Math.min(1, this.bound)));
    if (r === 'parry') {
      this.cutBurst(P.x, P.y, 0xffffff);
      await this.tween({ targets: shot, x: this.enemy.x, y: this.enemy.y, duration: 220 });
      this.exposed = 0.25;
      this.popNumber(P.x, P.y - 60 * U, 'PARRY', '#7fe3ff', true);
      this.ui.toast('Parried. The flame is briefly vulnerable (next hit +25%)');
      this.cameras.main.flash(70, 200, 240, 255);
    } else {
      if (r === 'fail') this.pose('hit');
      if (this.heroImg) {
        this.heroImg.setTint(r === 'fail' ? 0xff8080 : 0xc8d0ff); this.time.delayedCall(180, () => this.heroImg?.clearTint());
        const home = this.player.x; // knocked back, then recovers
        this.tweens.add({ targets: this.player, x: home - (r === 'fail' ? 34 : 14) * U, duration: 90, yoyo: true, hold: r === 'fail' ? 260 : 80, ease: 'Quad.easeOut' });
      }
      this.playerHp -= dmg;
      this.cameras.main.shake(r === 'fail' ? 160 : 80, r === 'fail' ? 0.012 : 0.005);
      if (r === 'fail') this.cameras.main.flash(120, 255, 60, 60);
      this.popNumber(P.x, P.y - 60 * U, r === 'block' ? `BLOCK ${dmg}` : String(dmg), r === 'block' ? '#c8d0ff' : '#ff6b6b', r === 'fail');
      this.ui.hp('player', this.playerHp, PLAYER_MAX);
    }
    shot.destroy();
    this.time.delayedCall(r === 'fail' ? 520 : 380, () => this.pose('idle'));
    this.time.delayedCall(500, () => this.enemyPose('idle'));
  }

  // ----- endings -----
  private summary() {
    const s = this.stats;
    return `<p class="stats">${s.turns} turns · ${s.correct} correct (${s.excellent} excellent) · ${s.wrong} missed<br>${s.parry} parries · ${s.block} blocks · ${s.fail} hits taken · ${s.kanaMiss} kana misses</p>`;
  }

  /** The boss is down to his last flame and wants to hear everything you haven't answered yet, one after another. */
  private async lastLight(): Promise<boolean> {
    const queue = Phaser.Utils.Array.Shuffle([...this.left]), total = queue.length; if (!total) return true;
    this.ui.banner(null); void say(this.line('2').ja); this.enemyPose('charge');
    await this.ui.card(`<div class="title">Last light</div><p lang="ja">${ja(this.line('2').ja)}</p><p class="dim">${this.line('2').en}</p><p>${total} left to answer. A miss costs you ${LAST_HIT} HP and comes back later.</p>`, 'Go');
    let done = 0; this.ui.hp('enemy', total, total);      // his bar now counts what is left to answer
    while (queue.length) {
      const key = queue.shift()!; askOnly(() => [key]); let c: GenChallenge;
      try { c = challengeFor(key.startsWith('grammar|') ? 'grammar' : 'vocab'); } catch { c = meaningOf(key)!; }
      if (c?.key.split('|').slice(0, 2).join('|') !== key) c = meaningOf(key)!;      // a pattern with no fill-in example: ask what it means
      if (!c) { done++; continue; }
      const r = await this.ui.challenge(c); recordAnswer(c, r, 'combat');
      if (r.correct) {
        done++; this.ui.hp('enemy', total - done, total); this.stats.correct++; this.cameras.main.shake(70, 0.004); const E = this.enemy, s = this.positions().eScale * (1 - 0.45 * done / total);
        this.tweens.add({ targets: E, scale: s, duration: 220, ease: 'Back.easeOut' }); this.popNumber(E.x, E.y - 50 * this.U, `${total - done}`, '#ffd54a');
      } else {
        this.stats.wrong++; queue.push(key); this.playerHp -= LAST_HIT; this.enemyPose('lunge'); this.pose('hit'); this.cameras.main.flash(120, 255, 60, 60); this.cameras.main.shake(140, 0.01); this.ui.hp('player', this.playerHp, PLAYER_MAX);
        void say(this.line('2b').ja); this.ui.toast(`<span lang="ja">${ja(this.line('2b').ja)}</span>`, 1400); await this.wait(900); this.pose('idle'); this.enemyPose('charge');
        if (this.playerHp <= 0) return false;
      }
      await this.wait(260);
    }
    this.ui.banner(null); return true;
  }

  private async victory() {
    this.over = true;
    this.ui.banner(null);
    await this.tween({ targets: this.enemy, scale: 0.05, alpha: 0, duration: 800, ease: 'Cubic.easeIn' });
    (this.enemy.getData('emitters') as Phaser.GameObjects.Particles.ParticleEmitter[] | undefined)?.forEach(em => em.stop());
    this.cameras.main.flash(300, 255, 230, 180);
    this.light = 4; this.applyLight();
    if (this.boss) {
      if (!settings.playtest) beatTown(this.town); void say(this.line('3').ja);
      await this.ui.card(`<div class="title won">${townInfo(this.town).name} cleared</div><p lang="ja">${ja(this.line('3').ja)}</p><p class="dim">${this.line('3').en}</p><p>The town glows gold as long as you remember it. When words start to fade, the compass will call you back.</p>${this.summary()}`, 'Return to the street');
    } else {
      const T = townNow(this.town), note = settings.playtest ? '' : T.phase === 'boss' ? 'Everything here is mastered. Something big is stirring in town.' : T.phase === 'learning' ? `${T.held} of ${T.total} mastered in ${townInfo(this.town).name}.` : '';
      await this.ui.card(`<div class="title">Dispelled</div><div class="sub" lang="ja">${ja(this.foe.ja)}</div><p>The lanterns burn steady again.</p>${note ? `<p>${note}</p>` : ''}${this.summary()}`, 'Return to the street');
    }
    this.scene.start('street', { returning: true, won: true });
  }

  private async defeat() {
    this.over = true;
    this.ui.banner(null);
    await this.ui.card(`<div class="title">Overwhelmed</div><p>${this.boss ? 'The great spirit laughs and drifts back over the rooftops.' : 'The flame slips back into the dark.'}</p>${this.summary()}`, 'Try again');
    this.scene.restart();
  }

  /** Keep the Forge glow on the hero's body as they move (strikes, layout changes). */
  private followAura() {
    if (!this.aura) return;
    const h = this.heroArt ? this.heroH * this.player.scaleY : 120 * this.U;
    this.aura.setPosition(this.player.x + (this.heroArt ? h * 0.05 : 0), this.player.y - h * 0.5);
  }
  /** The outline copies track the hero's current pose image (texture, origin, scale, breathing). */
  private syncOutline() {
    const img = this.heroImg;
    if (!img || !this.outline.length) return;
    const k = 1 / Math.max(0.01, this.player.scaleX);     // offsets in screen pixels, whatever the hero's scale
    for (const o of this.outline) {
      if (o.texture.key !== img.texture.key) o.setTexture(img.texture.key);
      o.setOrigin(img.originX, img.originY).setScale(img.scaleX, img.scaleY).setAngle(img.angle)
        .setPosition(img.x + o.getData('dx') * this.U * k, img.y + o.getData('dy') * this.U * k).setVisible(img.visible);
    }
  }
  update() {
    this.followAura(); this.syncOutline();
    this.trail.clear();
    for (const s of this.strokes.values()) {
      for (let i = 1; i < s.length; i++) this.trail.lineStyle((3 + i * 0.8) * this.U, 0xffffff, (i / s.length) * 0.85).lineBetween(s[i - 1].x, s[i - 1].y, s[i].x, s[i].y);
    }
    if (this.core) this.core.setScale(1 + Math.sin(this.time.now / 80) * 0.12);
  }
}

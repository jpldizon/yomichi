import * as Phaser from 'phaser';
import { BRANCHES, branchById, type BranchId } from '../combat/branches';
import { Selection } from '../combat/selection';
import { Director, type PlayerActivity } from '../combat/director';
import { pickChallenge } from '../combat/challenges';
import { segmentHitsCircle, type StrokeSample } from '../input/geometry';
import { FlickDetector, isDodgeSwipe, type DodgeMethod } from '../input/dodge';
import { buildStreet, overlaps, WORLD, type Rect } from '../world/street';
import { Hud, defaultSettings, type Settings } from '../ui/hud';

// Controls prototype v0 (gate V1). Grey box: tests joystick movement, kana
// slashing, ATTACK commit, a challenge under pressure, and dodge candidates.

interface Kana {
  branch: BranchId; char: string;
  bg: Phaser.GameObjects.Arc; txt: Phaser.GameObjects.Text;
  anchor: number; phase: number; flash: number;
}
interface Npc { dot: Phaser.GameObjects.Arc; tx: number; ty: number; speed: number; }
type EnemyState = 'move' | 'telegraph' | 'recover' | 'down';

const PLAYER_R = 18, SPEED = 250, DASH_DIST = 170, DASH_MS = 170, IFRAME_MS = 300, DASH_CD = 550;
const MAX_HP = 5;

export class PrototypeScene extends Phaser.Scene {
  private dpr = 1;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private worldObjs: Phaser.GameObjects.GameObject[] = [];
  private uiObjs: Phaser.GameObjects.GameObject[] = [];

  private settings: Settings = defaultSettings();
  private hud!: Hud;
  private blockers: Rect[] = [];

  private player!: Phaser.GameObjects.Container;
  private facing = new Phaser.Math.Vector2(1, 0);
  private hp = MAX_HP;
  private dashUntil = 0; private dashDir = new Phaser.Math.Vector2(); private invulnUntil = 0; private dashReadyAt = 0;

  // joystick
  private joyId = -1; private joyBase = new Phaser.Math.Vector2(); private joyVec = new Phaser.Math.Vector2();
  private joyG!: Phaser.GameObjects.Graphics;
  private flick = new FlickDetector();

  // slashing
  private strokes = new Map<number, { pts: StrokeSample[]; hit: boolean }>();
  private trailG!: Phaser.GameObjects.Graphics;
  private kana: Kana[] = [];
  private anchors: Phaser.Math.Vector2[] = [];
  private kanaR = 34;
  private attackBtn!: Phaser.GameObjects.Container;
  private dodgeBtn!: Phaser.GameObjects.Container;
  private selection = new Selection();

  // enemy and combat
  private director = new Director();
  private enemy!: Phaser.GameObjects.Container;
  private enemyHp = 10;
  private enemyState: EnemyState = 'move';
  private stateUntil = 0; private nextAttackAt = 0;
  private teleG!: Phaser.GameObjects.Graphics;
  private tele = { x: 0, y: 0, r: 95, start: 0, end: 0 };
  private lastChallenge = '';
  private npcs: Npc[] = [];

  private stats = { strokes: 0, kanaCuts: 0, emptyStrokes: 0, attacks: 0, correct: 0, hitsTaken: 0,
    dodges: { flick: 0, swipe: 0, button: 0 } as Record<DodgeMethod, number> };

  constructor() { super('prototype'); }

  create() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.input.addPointer(3);

    this.blockers = buildStreet(this);
    this.worldObjs.push(...this.children.list);

    this.player = this.add.container(500, 540, [
      this.add.circle(0, 0, PLAYER_R, 0xf2efe6),
      this.add.rectangle(PLAYER_R * 0.7, 0, 12, 6, 0x222222),
    ]);
    this.enemy = this.add.container(1100, 560, [
      this.add.circle(0, 0, 30, 0x7a3cff, 0.85),
      this.add.circle(-9, -6, 5, 0xffffff), this.add.circle(9, -6, 5, 0xffffff),
    ]);
    this.teleG = this.add.graphics();
    for (let i = 0; i < 10; i++) {
      const dot = this.add.circle(300 + Math.random() * 2000, 330 + Math.random() * 300, 9, 0x9aa0b4);
      if (i >= 5) dot.y += 520;
      this.npcs.push({ dot, tx: dot.x, ty: dot.y, speed: 40 + Math.random() * 40 });
    }
    this.worldObjs.push(this.player, this.enemy, this.teleG, ...this.npcs.map(n => n.dot));

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD.w, WORLD.h).startFollow(this.player, true, 0.12, 0.12);

    // screen-space UI on its own camera, so world zoom never moves it
    this.trailG = this.add.graphics().setDepth(20);
    this.joyG = this.add.graphics().setDepth(19);
    for (const b of BRANCHES) {
      const bg = this.add.circle(0, 0, 10, b.color, 0.9).setStrokeStyle(3, 0xffffff, 0.85).setDepth(10);
      const txt = this.add.text(0, 0, '', { fontFamily: 'Hiragino Sans, Noto Sans JP, sans-serif', fontSize: '32px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5).setDepth(11);
      this.kana.push({ branch: b.id, char: '', bg, txt, anchor: 0, phase: Math.random() * 6, flash: 0 });
    }
    this.attackBtn = this.makeButton('ATTACK', 0xffffff, 0x111111);
    this.dodgeBtn = this.makeButton('回避', 0x30303c, 0xffffff);
    this.uiObjs.push(this.trailG, this.joyG, ...this.kana.flatMap(k => [k.bg, k.txt]), this.attackBtn, this.dodgeBtn);

    this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    cam.ignore(this.uiObjs);
    this.uiCam.ignore(this.worldObjs);

    this.hud = new Hud(this.settings, () => this.layout());
    this.hud.setHp(this.hp, MAX_HP);
    this.shuffleKana(true);
    this.layout();
    this.scale.on('resize', () => this.layout());

    (window as unknown as { yomuProto: unknown }).yomuProto = this; // test hook
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.onUp(p));

    this.nextAttackAt = this.time.now + 2500;
    this.hud.toast('Left thumb: move. Right thumb: slash 3 kana of one colour, then ATTACK.', 3800);
    this.time.addEvent({ delay: 500, loop: true, callback: () => { this.hud.setFps(this.game.loop.actualFps); this.updateStats(); } });
  }

  private makeButton(label: string, fill: number, color: number) {
    const bg = this.add.circle(0, 0, 10, fill, 0.95).setStrokeStyle(3, 0xffffff, 0.8);
    const t = this.add.text(0, 0, label, { fontFamily: 'Hiragino Sans, Noto Sans JP, sans-serif', fontSize: '20px', color: '#' + color.toString(16).padStart(6, '0'), fontStyle: 'bold' }).setOrigin(0.5);
    return this.add.container(0, 0, [bg, t]).setDepth(12).setVisible(false);
  }

  // ---------- layout ----------
  private get U() { return this.dpr; }
  private insets() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n: string) => (parseFloat(cs.getPropertyValue(n)) || 0) * this.U;
    return { t: v('--sat'), r: v('--sar'), b: v('--sab'), l: v('--sal') };
  }
  private actionSide() { return this.settings.leftHanded ? 'left' : 'right'; }
  private inStickZone(x: number) {
    const W = this.scale.width;
    return this.settings.leftHanded ? x > W * 0.55 : x < W * 0.45;
  }

  layout() {
    const W = this.scale.width, H = this.scale.height, U = this.U, ins = this.insets();
    const shortCss = Math.min(W, H) / U;
    this.cameras.main.setZoom(U * Phaser.Math.Clamp(shortCss / 430, 0.8, 1));
    this.uiCam.setSize(W, H);
    // action zone: a box in the thumb's reach; kana placed on a fixed, well-spaced pattern
    const portrait = H > W;
    const zw = W * (portrait ? 0.62 : 0.40), zh = H * (portrait ? 0.32 : 0.60);
    const right = this.actionSide() === 'right';
    const pad = 12 * U;
    const zx = right ? W - ins.r - pad - zw : ins.l + pad;
    const zy = H - ins.b - pad - zh;
    this.kanaR = Phaser.Math.Clamp(Math.min(zw * 0.11, zh * 0.14), 26 * U, 38 * U);
    const pattern = [[0.15, 0.25], [0.5, 0.12], [0.85, 0.3], [0.3, 0.72], [0.75, 0.8]];
    this.anchors = pattern.map(([px, py]) => new Phaser.Math.Vector2(zx + (right ? px : 1 - px) * zw, zy + py * zh));
    for (const k of this.kana) {
      k.bg.setRadius(this.kanaR);
      k.txt.setFontSize(Math.round(this.kanaR * 1.05));
    }
    (this.attackBtn.list[0] as Phaser.GameObjects.Arc).setRadius(this.kanaR * 1.1);
    (this.attackBtn.list[1] as Phaser.GameObjects.Text).setFontSize(Math.round(this.kanaR * 0.42));
    this.attackBtn.setPosition(zx + (right ? 0.53 : 0.47) * zw, zy + 0.47 * zh);
    (this.dodgeBtn.list[0] as Phaser.GameObjects.Arc).setRadius(this.kanaR * 0.85);
    (this.dodgeBtn.list[1] as Phaser.GameObjects.Text).setFontSize(Math.round(this.kanaR * 0.5));
    this.dodgeBtn.setPosition(right ? zx - this.kanaR * 1.1 : zx + zw + this.kanaR * 1.1, H - ins.b - pad - this.kanaR);
    this.dodgeBtn.setVisible(this.settings.dodge.button);
    document.body.classList.toggle('lefty', this.settings.leftHanded);
  }

  private shuffleKana(all = false, only?: Kana) {
    const order = Phaser.Utils.Array.Shuffle([0, 1, 2, 3, 4]);
    this.kana.forEach((k, i) => {
      if (all || k === only) {
        const pool = branchById(k.branch).kana.filter(c => c !== k.char);
        k.char = pool[Math.floor(Math.random() * pool.length)];
        k.txt.setText(k.char);
      }
      k.anchor = order[i]; // everyone moves, so colour has to be read, not memorized
    });
  }

  // ---------- input ----------
  private onDown(p: Phaser.Input.Pointer) {
    if (this.inStickZone(p.x) && this.joyId < 0) {
      this.joyId = p.id; this.joyBase.set(p.x, p.y); this.joyVec.set(0, 0); this.flick.reset();
      return;
    }
    if (this.settings.dodge.button && this.dodgeBtn.visible &&
        Phaser.Math.Distance.Between(p.x, p.y, this.dodgeBtn.x, this.dodgeBtn.y) < this.kanaR * 1.1) {
      this.dodge('button', this.joyVec.lengthSq() > 0.01 ? this.joyVec : this.facing);
      return;
    }
    this.strokes.set(p.id, { pts: [{ x: p.x, y: p.y, t: this.time.now }], hit: false });
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (p.id === this.joyId) {
      const max = 70 * this.U;
      const v = new Phaser.Math.Vector2(p.x - this.joyBase.x, p.y - this.joyBase.y);
      if (v.length() > max) { // base follows the thumb, so it never runs out of room
        const over = v.clone().setLength(v.length() - max);
        this.joyBase.add(over); v.setLength(max);
      }
      this.joyVec.set(v.x / max, v.y / max);
      return;
    }
    const s = this.strokes.get(p.id);
    if (!s) return;
    const a = s.pts[s.pts.length - 1], b = { x: p.x, y: p.y, t: this.time.now };
    s.pts.push(b);
    if (this.hud.challengeOpen()) return;
    for (const k of this.kana) {
      if (k.flash > 0) continue;
      if (segmentHitsCircle(a, b, k.bg, this.kanaR * 0.95)) { s.hit = true; this.cutKana(k); }
    }
    if (this.attackBtn.visible && segmentHitsCircle(a, b, this.attackBtn, this.kanaR * 1.1)) {
      s.hit = true; this.commitAttack();
    }
  }

  private onUp(p: Phaser.Input.Pointer) {
    if (p.id === this.joyId) { this.joyId = -1; this.joyVec.set(0, 0); return; }
    const s = this.strokes.get(p.id);
    if (!s) return;
    this.strokes.delete(p.id);
    if (s.pts.length < 2) return;
    this.stats.strokes++;
    if (!s.hit) this.stats.emptyStrokes++;
    if (this.settings.dodge.swipe && isDodgeSwipe(s.pts, s.hit, 70 * this.U)) {
      const f = s.pts[0], l = s.pts[s.pts.length - 1];
      this.dodge('swipe', new Phaser.Math.Vector2(l.x - f.x, l.y - f.y));
    }
  }

  private cutKana(k: Kana) {
    this.stats.kanaCuts++;
    k.flash = 1;
    const armed = this.selection.slashKana(k.branch);
    this.hud.setProgress(this.selection.state.counts, this.selection.armed());
    if (armed) { this.attackBtn.setVisible(true); this.hud.toast(`${branchById(armed).label} ready: slash ATTACK`); }
    this.time.delayedCall(140, () => { k.flash = 0; this.shuffleKana(false, k); });
  }

  private commitAttack() {
    const branch = this.selection.commit();
    this.attackBtn.setVisible(false);
    this.hud.setProgress(this.selection.state.counts, null);
    if (!branch) return;
    this.stats.attacks++;
    const c = pickChallenge(branch, this.lastChallenge);
    this.lastChallenge = c.prompt;
    this.hud.showChallenge(c, (i, ms) => this.resolveChallenge(branch, i === c.answer, ms));
  }

  private resolveChallenge(branch: BranchId, ok: boolean, ms: number) {
    this.director.recordResponse(ms);
    if (ok) { this.stats.correct++; this.fireAbility(branch); }
    else this.hud.toast('The ability fizzles');
  }

  private fireAbility(branch: BranchId) {
    const col = branchById(branch).color;
    const orb = this.add.circle(this.player.x, this.player.y, 12, col);
    this.uiCam.ignore(orb);
    this.tweens.add({
      targets: orb, x: this.enemy.x, y: this.enemy.y, duration: 260, ease: 'Quad.easeIn',
      onComplete: () => {
        orb.destroy();
        if (this.enemyState === 'down' || !this.settings.enemy) return;
        this.enemyHp -= 3;
        this.cameras.main.shake(90, 0.004);
        this.tweens.add({ targets: this.enemy, scale: 1.25, yoyo: true, duration: 80 });
        if (this.enemyHp <= 0) this.defeatEnemy();
      },
    });
  }

  private dodge(method: DodgeMethod, dir: Phaser.Math.Vector2) {
    const now = this.time.now;
    if (now < this.dashReadyAt || dir.lengthSq() < 1e-4) return;
    this.dashDir.copy(dir).normalize();
    this.dashUntil = now + DASH_MS; this.invulnUntil = now + IFRAME_MS; this.dashReadyAt = now + DASH_CD;
    this.stats.dodges[method]++;
    this.tweens.add({ targets: this.player, alpha: 0.45, yoyo: true, duration: DASH_MS / 2 });
  }

  // ---------- enemy ----------
  private activity(): PlayerActivity {
    if (this.hud.challengeOpen()) return 'challenge';
    const c = this.selection.state.counts;
    return Object.values(c).some(n => n > 0) ? 'selecting' : 'free';
  }

  private updateEnemy(now: number, dt: number) {
    const on = this.settings.enemy;
    this.enemy.setVisible(on && this.enemyState !== 'down');
    if (!on) { this.teleG.clear(); return; }
    if (this.enemyState === 'down') {
      if (now > this.stateUntil) this.respawnEnemy();
      return;
    }
    const toP = new Phaser.Math.Vector2(this.player.x - this.enemy.x, this.player.y - this.enemy.y);
    const d = toP.length();
    if (this.enemyState === 'move') {
      // keep a fighting distance and circle a little
      const want = d > 260 ? 1 : d < 160 ? -1 : 0;
      const side = new Phaser.Math.Vector2(-toP.y, toP.x).normalize().scale(0.5);
      const mv = toP.clone().normalize().scale(want).add(side).scale(110 * dt);
      this.moveBody(this.enemy, mv.x, mv.y, 28);
      if (now > this.nextAttackAt) {
        const len = this.director.telegraphMs(this.activity());
        this.tele = { x: this.player.x, y: this.player.y, r: 95, start: now, end: now + len };
        this.enemyState = 'telegraph';
      }
    } else if (this.enemyState === 'telegraph') {
      const t = (now - this.tele.start) / (this.tele.end - this.tele.start);
      this.teleG.clear()
        .lineStyle(3, 0xff3355, 0.9).strokeCircle(this.tele.x, this.tele.y, this.tele.r)
        .fillStyle(0xff3355, 0.25).fillCircle(this.tele.x, this.tele.y, this.tele.r * Math.min(1, t));
      if (now >= this.tele.end) {
        const hit = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.tele.x, this.tele.y) < this.tele.r + PLAYER_R * 0.5;
        if (hit && now > this.invulnUntil) this.playerHit();
        this.teleG.clear().fillStyle(0xff3355, 0.6).fillCircle(this.tele.x, this.tele.y, this.tele.r);
        this.time.delayedCall(90, () => this.teleG.clear());
        this.enemyState = 'recover';
        this.stateUntil = now + 500;
      }
    } else if (this.enemyState === 'recover' && now > this.stateUntil) {
      this.enemyState = 'move';
      this.nextAttackAt = now + this.director.gapMs(this.activity());
    }
  }

  private playerHit() {
    this.stats.hitsTaken++;
    this.hp--;
    this.invulnUntil = this.time.now + 700;
    this.cameras.main.shake(140, 0.008);
    this.cameras.main.flash(120, 255, 60, 80);
    if (this.hp <= 0) { this.hp = MAX_HP; this.hud.toast('Knocked down (prototype: no game over)'); }
    this.hud.setHp(this.hp, MAX_HP);
  }

  private defeatEnemy() {
    this.enemyState = 'down';
    this.stateUntil = this.time.now + 2500;
    this.teleG.clear();
    this.hud.toast('Placeholder enemy defeated. Another appears soon.');
  }

  private respawnEnemy() {
    this.enemyHp = 10;
    const a = Math.random() * Math.PI * 2;
    this.enemy.setPosition(
      Phaser.Math.Clamp(this.player.x + Math.cos(a) * 320, 60, WORLD.w - 60),
      Phaser.Math.Clamp(this.player.y + Math.sin(a) * 200, 300, WORLD.h - 300));
    this.enemyState = 'move';
    this.nextAttackAt = this.time.now + 2000;
  }

  // ---------- movement ----------
  private moveBody(obj: Phaser.GameObjects.Container, dx: number, dy: number, r: number) {
    const box = (x: number, y: number): Rect => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 });
    const nx = Phaser.Math.Clamp(obj.x + dx, r, WORLD.w - r);
    if (!this.blockers.some(b => overlaps(box(nx, obj.y), b))) obj.x = nx;
    const ny = Phaser.Math.Clamp(obj.y + dy, r, WORLD.h - r);
    if (!this.blockers.some(b => overlaps(box(obj.x, ny), b))) obj.y = ny;
  }

  update(now: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);
    // player
    const mag = Math.min(1, this.joyVec.length());
    if (this.joyId >= 0 && this.settings.dodge.flick && this.flick.update(mag, now)) this.dodge('flick', this.joyVec);
    if (now < this.dashUntil) {
      const v = this.dashDir.clone().scale(DASH_DIST / (DASH_MS / 1000) * dt);
      this.moveBody(this.player, v.x, v.y, PLAYER_R);
    } else if (mag > 0.12) {
      const v = this.joyVec.clone().normalize().scale(SPEED * dt * Math.min(1, (mag - 0.12) / 0.6 + 0.35));
      this.moveBody(this.player, v.x, v.y, PLAYER_R);
      this.facing.copy(this.joyVec).normalize();
    }
    this.player.rotation = Math.atan2(this.facing.y, this.facing.x);

    this.updateEnemy(now, dt);
    this.updateNpcs(dt);

    // kana drift gently around their anchors
    const open = this.hud.challengeOpen();
    for (const k of this.kana) {
      const an = this.anchors[k.anchor];
      if (!an) continue;
      k.phase += dt * 1.6;
      const x = an.x + Math.cos(k.phase) * this.kanaR * 0.25, y = an.y + Math.sin(k.phase * 1.3) * this.kanaR * 0.2;
      k.bg.setPosition(x, y).setScale(k.flash ? 1.3 : 1).setAlpha(open ? 0.15 : k.flash ? 0.4 : 0.92);
      k.txt.setPosition(x, y).setAlpha(open ? 0.15 : 1);
    }
    if (this.attackBtn.visible) this.attackBtn.setScale(1 + Math.sin(now / 140) * 0.05);
    if (this.hud.tickChallenge()) { this.hud.hideChallenge(); this.director.recordResponse(8000); this.hud.toast('Too slow: the ability fizzles'); }

    // joystick and slash trails
    this.joyG.clear();
    if (this.joyId >= 0) {
      const max = 70 * this.U;
      this.joyG.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.joyBase.x, this.joyBase.y, max)
        .fillStyle(0xffffff, 0.55).fillCircle(this.joyBase.x + this.joyVec.x * max, this.joyBase.y + this.joyVec.y * max, 26 * this.U);
    }
    this.trailG.clear();
    for (const s of this.strokes.values()) {
      const pts = s.pts.slice(-10);
      for (let i = 1; i < pts.length; i++) {
        this.trailG.lineStyle((3 + i) * this.U, 0xffffff, i / pts.length * 0.8).lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      }
    }
  }

  private updateNpcs(dt: number) {
    const fight = this.settings.enemy && this.enemyState !== 'down';
    const fx = (this.player.x + this.enemy.x) / 2, fy = (this.player.y + this.enemy.y) / 2;
    for (const n of this.npcs) {
      // ordinary people can't see the fight, but drift away from it naturally (Confirmed behavior)
      if (fight && Phaser.Math.Distance.Between(n.tx, n.ty, fx, fy) < 320) {
        const away = new Phaser.Math.Vector2(n.tx - fx, n.ty - fy).normalize().scale(380);
        n.tx = Phaser.Math.Clamp(fx + away.x, 40, WORLD.w - 40);
        n.ty = Phaser.Math.Clamp(fy + away.y, 280, WORLD.h - 280);
      }
      const d = Phaser.Math.Distance.Between(n.dot.x, n.dot.y, n.tx, n.ty);
      if (d < 8) { n.tx = Phaser.Math.Clamp(n.dot.x + (Math.random() - 0.5) * 600, 40, WORLD.w - 40); n.ty = n.dot.y < 700 ? 300 + Math.random() * 360 : 860 + Math.random() * 340; continue; }
      const step = Math.min(d, n.speed * dt);
      n.dot.x += (n.tx - n.dot.x) / d * step;
      const ny = n.dot.y + (n.ty - n.dot.y) / d * step;
      if (!this.blockers.some(b => overlaps({ x: n.dot.x - 9, y: ny - 9, w: 18, h: 18 }, b))) n.dot.y = ny;
      else n.ty = n.dot.y;
    }
  }

  private updateStats() {
    const s = this.stats;
    const acc = s.strokes ? Math.round(100 * (s.strokes - s.emptyStrokes) / s.strokes) : 0;
    this.hud.setStats([
      `strokes ${s.strokes} · cut kana ${s.kanaCuts} · strokes that cut something ${acc}%`,
      `attacks ${s.attacks} · correct ${s.correct} · hits taken ${s.hitsTaken}`,
      `dodges: flick ${s.dodges.flick} · swipe ${s.dodges.swipe} · button ${s.dodges.button}`,
      `telegraph during challenge ${Math.round(this.director.telegraphMs('challenge'))} ms`,
    ]);
  }
}

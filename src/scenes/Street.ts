import * as Phaser from 'phaser';
import { buildStreet, overlaps, WORLD, type Rect } from '../world/street';
import { settings } from '../core/settings';
import { getUI } from '../ui/instance';

// Exploration grey box: walk with the joystick; walking up to the strange flame
// starts the staged encounter (design hand-off: dedicated combat presentation).

const PLAYER_R = 18, SPEED = 250;
interface Npc { dot: Phaser.GameObjects.Arc; tx: number; ty: number; speed: number; }

export class StreetScene extends Phaser.Scene {
  private U = 1;
  private player!: Phaser.GameObjects.Container;
  private flame!: Phaser.GameObjects.Container;
  private flameCore!: Phaser.GameObjects.Arc;
  private blockers: Rect[] = [];
  private npcs: Npc[] = [];
  private joyId = -1; private joyBase = new Phaser.Math.Vector2(); private joyVec = new Phaser.Math.Vector2();
  private joyG!: Phaser.GameObjects.Graphics;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private starting = false;
  private flameBackAt = 0;
  private announced = false;

  constructor() { super('street'); }

  init(data: { returning?: boolean; won?: boolean }) {
    this.starting = false;
    this.announced = false;
    this.flameBackAt = data.returning ? this.time.now + 15000 : 0;
  }

  create() {
    this.U = Math.min(2, window.devicePixelRatio || 1);
    const ui = getUI();
    ui.mode('street');
    this.input.addPointer(3);
    this.blockers = buildStreet(this);
    const world: Phaser.GameObjects.GameObject[] = [...this.children.list];

    this.player = this.add.container(500, 540, [this.add.circle(0, 0, PLAYER_R, 0xf2efe6), this.add.rectangle(PLAYER_R * 0.7, 0, 12, 6, 0x222222)]);
    this.flameCore = this.add.circle(0, 0, 9, 0xfff1b8);
    this.flame = this.add.container(1250, 600, [this.add.circle(0, 0, 22, 0x1b120c, 0.9), this.add.circle(0, 2, 15, 0xff7a1a, 0.85), this.flameCore]);
    this.npcs = [];
    for (let i = 0; i < 10; i++) {
      const dot = this.add.circle(300 + Math.random() * 2000, 330 + Math.random() * 300 + (i >= 5 ? 520 : 0), 9, 0x9aa0b4);
      this.npcs.push({ dot, tx: dot.x, ty: dot.y, speed: 40 + Math.random() * 40 });
    }
    world.push(this.player, this.flame, ...this.npcs.map(n => n.dot));

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD.w, WORLD.h).startFollow(this.player, true, 0.12, 0.12);
    this.joyG = this.add.graphics();
    this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    cam.ignore(this.joyG);
    this.uiCam.ignore(world);
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const W = this.scale.width;
      const inZone = settings.leftHanded ? p.x > W * 0.4 : p.x < W * 0.6;
      if (this.joyId < 0 && inZone) { this.joyId = p.id; this.joyBase.set(p.x, p.y); this.joyVec.set(0, 0); }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id !== this.joyId) return;
      const max = 70 * this.U;
      const v = new Phaser.Math.Vector2(p.x - this.joyBase.x, p.y - this.joyBase.y);
      if (v.length() > max) { this.joyBase.add(v.clone().setLength(v.length() - max)); v.setLength(max); }
      this.joyVec.set(v.x / max, v.y / max);
    });
    const up = (p: Phaser.Input.Pointer) => { if (p.id === this.joyId) { this.joyId = -1; this.joyVec.set(0, 0); } };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);

    ui.banner(this.flameBackAt ? 'The street is quiet again.' : 'A strange flame flickers by the canal. No one else seems to notice it. Walk up to it.');
    (window as unknown as { yomichi: unknown }).yomichi = { street: this }; // test hook
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height;
    this.cameras.main.setZoom(this.U * Phaser.Math.Clamp(Math.min(W, H) / this.U / 430, 0.8, 1));
    this.uiCam.setSize(W, H);
  }

  private move(dx: number, dy: number) {
    const o = this.player, r = PLAYER_R;
    const box = (x: number, y: number): Rect => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 });
    const nx = Phaser.Math.Clamp(o.x + dx, r, WORLD.w - r);
    if (!this.blockers.some(b => overlaps(box(nx, o.y), b))) o.x = nx;
    const ny = Phaser.Math.Clamp(o.y + dy, r, WORLD.h - r);
    if (!this.blockers.some(b => overlaps(box(o.x, ny), b))) o.y = ny;
  }

  update(now: number, dms: number) {
    const dt = Math.min(0.05, dms / 1000);
    const mag = Math.min(1, this.joyVec.length());
    if (mag > 0.12 && !this.starting) {
      const v = this.joyVec.clone().normalize().scale(SPEED * dt * Math.min(1, (mag - 0.12) / 0.6 + 0.35));
      this.move(v.x, v.y);
      this.player.rotation = Math.atan2(this.joyVec.y, this.joyVec.x);
    }
    // the flame drifts and flickers; it is only visible to the protagonist
    const active = now >= this.flameBackAt;
    this.flame.setVisible(active);
    this.flame.x += Math.sin(now / 700) * 0.6; this.flame.y += Math.cos(now / 900) * 0.4;
    this.flameCore.setScale(1 + Math.sin(now / 90) * 0.15);
    if (active && this.flameBackAt && !this.announced) { this.announced = true; getUI().banner('The flame is back by the canal.'); }
    if (active && !this.starting && Phaser.Math.Distance.Between(this.player.x, this.player.y, this.flame.x, this.flame.y) < 110) this.startEncounter();

    for (const n of this.npcs) { // ordinary people walk on, unaware
      const d = Phaser.Math.Distance.Between(n.dot.x, n.dot.y, n.tx, n.ty);
      if (d < 8) { n.tx = Phaser.Math.Clamp(n.dot.x + (Math.random() - 0.5) * 600, 40, WORLD.w - 40); n.ty = n.dot.y < 700 ? 300 + Math.random() * 360 : 860 + Math.random() * 340; continue; }
      const step = Math.min(d, n.speed * dt);
      n.dot.x += (n.tx - n.dot.x) / d * step;
      const ny = n.dot.y + (n.ty - n.dot.y) / d * step;
      if (!this.blockers.some(b => overlaps({ x: n.dot.x - 9, y: ny - 9, w: 18, h: 18 }, b))) n.dot.y = ny; else n.ty = n.dot.y;
    }

    this.joyG.clear();
    if (this.joyId >= 0) {
      const max = 70 * this.U;
      this.joyG.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.joyBase.x, this.joyBase.y, max)
        .fillStyle(0xffffff, 0.55).fillCircle(this.joyBase.x + this.joyVec.x * max, this.joyBase.y + this.joyVec.y * max, 26 * this.U);
    }
  }

  private startEncounter() {
    this.starting = true;
    this.joyId = -1; this.joyVec.set(0, 0);
    getUI().banner(null);
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(this.flame.x, this.flame.y, 450, 'Sine.easeInOut');
    cam.zoomTo(cam.zoom * 1.8, 650, 'Sine.easeIn');
    this.time.delayedCall(500, () => cam.flash(250, 255, 240, 220));
    this.time.delayedCall(720, () => this.scene.start('combat'));
  }
}

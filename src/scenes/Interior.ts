import * as Phaser from 'phaser';
import { settings } from '../core/settings';
import { getUI } from '../ui/instance';
import { ja } from '../ui/ui';
import { generateRoom, type Room, type ShopPoi } from '../world/interiors';
import { setReturnPos } from './Town';
import { komaTag } from '../world/komaTag';
import { CHALLENGERS, challengerIn, wins, type Challenger } from '../world/challengers';

// Inside a shop: the room comes from its rulebook and seed (src/world/interiors.ts), drawn as a cutaway (the two
// back walls stand, the front ones are left open). Walk back out through the door to return to the street.
// Placeholder blocks until the interior art kit exists.

const T = 64, HERO_M = 1.75, HERO_PX = HERO_M * T / 2, PLAYER_R = 0.25, SPEED = 3.2;
const iso = (x: number, y: number, z = 0) => ({ x: (x - y) * T / 2, y: (x + y) * T / 4 - z * T / 2 });
// inside, rows run along x, so things sort by how far forward they are (y), then by x
const depthOf = (x: number, y: number) => y * 1000 + x;
const OW_DIRS = ['s', 'se', 'e', 'ne', 'n'] as const;
type OwDir = typeof OW_DIRS[number];
const OCTANTS: { d: OwDir; flip: boolean }[] = [
  { d: 'e', flip: false }, { d: 'se', flip: false }, { d: 's', flip: false }, { d: 'se', flip: true },
  { d: 'e', flip: true }, { d: 'ne', flip: true }, { d: 'n', flip: false }, { d: 'ne', flip: false },
];
const FALLBACK: Record<OwDir, OwDir[]> = { s: ['s', 'se'], se: ['se', 's'], e: ['e', 'se', 'ne'], ne: ['ne', 'n', 'e', 'se'], n: ['n', 'ne', 'se'] };
const shade = (c: number, k: number) => ((Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k)) >>> 0;
const plain = (m: string) => m.replace(/\{[^}]*\}/g, '');

export class InteriorScene extends Phaser.Scene {
  private room!: Room; private doorOut!: { x: number; y: number };
  private pos = { x: 0, y: 0 }; private U = 1;
  private player!: Phaser.GameObjects.Container; private heroImg?: Phaser.GameObjects.Image; private dir: OwDir = 'n'; private walkT = 0;
  private joyId = -1; private joyBase = new Phaser.Math.Vector2(); private joyVec = new Phaser.Math.Vector2();
  private joyG!: Phaser.GameObjects.Graphics; private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private drawn: { g: Phaser.GameObjects.Graphics; p: Room['pieces'][number]; base: number }[] = [];
  private shop = ''; private leaving = false; private exitArmed = false; private panel?: HTMLDivElement; private ticketArmed = true; private moving = { x: 0, y: 0 };

  private rival: { c: Challenger; x: number; y: number; r: number; tag: Phaser.GameObjects.Container; im?: Phaser.GameObjects.Image; depth: number } | null = null; private rivalBtn?: HTMLButtonElement; private playing = false;

  constructor() { super('interior'); }

  init(data: { poi: ShopPoi; frontage: number; doorOut: { x: number; y: number } }) {
    this.doorOut = data.doorOut; this.leaving = false; this.playing = false; this.rival = null; this.shop = data.poi.n;
    this.room = generateRoom(data.poi, data.frontage);
  }

  preload() {
    const ch = challengerIn('dotonbori', this.shop), key = ch && `${ch.art}-se-idle`;
    if (key && !this.textures.exists(key)) this.load.image(key, `art/npc/${key}.webp`);
  }

  create() {
    this.U = Math.min(2, window.devicePixelRatio || 1);
    getUI().mode('street');
    this.input.addPointer(3);
    const R = this.room;
    this.cameras.main.setBackgroundColor('#0c090e');
    const g = this.add.graphics().setDepth(-100000);
    const quad = (pts: [number, number, number][], c: number, a = 1) => { g.fillStyle(c, a).beginPath(); pts.forEach(([x, y, z], i) => { const p = iso(x, y, z); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.closePath().fillPath(); };
    // floor: checked tiles (or boards), back walls with a trim band, a lit doorway in the open front
    for (let y = 0; y < R.d; y += 0.5) for (let x = 0; x < R.w; x += 0.5) quad([[x, y, 0], [x + 0.5, y, 0], [x + 0.5, y + 0.5, 0], [x, y + 0.5, 0]], ((x * 2 + y * 2) | 0) % 2 ? R.floor : R.floor2);
    const H = 3;
    quad([[0, 0, 0], [R.w, 0, 0], [R.w, 0, H], [0, 0, H]], shade(R.wall, 0.9));
    quad([[0, 0, 0], [0, R.d, 0], [0, R.d, H], [0, 0, H]], shade(R.wall, 0.72));
    quad([[0, 0, H - 0.5], [R.w, 0, H - 0.5], [R.w, 0, H - 0.3], [0, 0, H - 0.3]], R.trim);
    quad([[0, 0, H - 0.5], [0, R.d, H - 0.5], [0, R.d, H - 0.3], [0, 0, H - 0.3]], shade(R.trim, 0.8));
    // the open front edge, with the doorway glowing
    g.lineStyle(3, shade(R.wall, 0.5), 1); { const a = iso(0, R.d), b = iso(R.w, R.d), c = iso(R.w, 0); g.lineBetween(a.x, a.y, b.x, b.y); g.lineBetween(b.x, b.y, c.x, c.y); }
    quad([[R.door.x - 0.7, R.d - 0.05, 0], [R.door.x + 0.7, R.d - 0.05, 0], [R.door.x + 0.7, R.d + 0.6, 0], [R.door.x - 0.7, R.d + 0.6, 0]], 0xfff0c0, 0.5);

    for (const p of R.pieces) this.drawPiece(p);
    for (const s of R.signs) {
      const q = iso(s.x, s.y, s.z);
      this.add.text(q.x, q.y, [...plain(s.text)].join('\n'), { fontFamily: '"Noto Serif JP", serif', fontSize: `${Math.round(HERO_PX * 0.2)}px`, color: '#1d1a22', backgroundColor: s.color, padding: { x: 3, y: 3 }, align: 'center', lineSpacing: -3 })
        .setOrigin(0.5, 0).setDepth(depthOf(s.x, s.y) + 5);
    }
    // staff behind the counter, facing you
    const uniform = R.type === 'noodle' || R.type === 'izakaya' || R.type === 'teishoku' ? 'staff-chef-idle' : 'staff-clerk-idle';
    const npcKey = this.textures.exists(uniform) ? uniform : this.textures.getTextureKeys().find(k => /-se-idle$/.test(k) && !k.startsWith('ow-') && !k.startsWith('keeper'));
    const ch = challengerIn('dotonbori', this.shop), spot = ch ? this.rivalSpot(ch) : null;
    for (const s of R.staff) {
      if (ch?.owner || s !== R.staff[0]) continue;                       // the owner is the one you play; never the same face twice in a room
      const p = iso(s.x, s.y);
      const img = npcKey ? this.add.image(p.x, p.y, npcKey).setOrigin(0.5, 0.994) : this.add.rectangle(p.x, p.y - HERO_PX / 2, HERO_PX * 0.3, HERO_PX, 0xf0f0f0);
      if (img instanceof Phaser.GameObjects.Image) img.setScale(HERO_PX * 0.96 / (img.height * 0.985));
      img.setDepth(this.standDepth(s.x, s.y));
    }

    if (ch && spot) this.seatRival(ch, spot);
    // the hero comes in through the door
    this.pos = { x: R.door.x, y: R.d - 1.8 }; this.exitArmed = false;   // a step inside; the door only works again once you let go or walk in
    const kids: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 0, HERO_PX * 0.5, HERO_PX * 0.18, 0x000000, 0.35)];
    this.dir = this.textures.exists('ow-n-idle') ? 'n' : 'ne';
    if (this.textures.exists(`ow-${this.dir}-idle`)) { this.heroImg = this.add.image(0, 1, `ow-${this.dir}-idle`).setOrigin(0.5, 0.994); this.heroImg.setScale(HERO_PX / (this.heroImg.height * 0.985)); kids.push(this.heroImg); }
    this.player = this.add.container(0, 0, kids);

    const cam = this.cameras.main;
    this.joyG = this.add.graphics();
    this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    cam.ignore(this.joyG); this.uiCam.ignore(this.children.list.filter(o => o !== this.joyG));
    this.layout(); this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.layout, this); this.closePanel(); this.nameTag?.remove(); this.rivalBtn?.remove(); this.rivalBtn = undefined; });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.panel || this.playing) return;
      const inZone = settings.leftHanded ? p.x > this.scale.width * 0.4 : p.x < this.scale.width * 0.6;
      if (this.joyId < 0 && inZone) { this.joyId = p.id; this.joyBase.set(p.x, p.y); this.joyVec.set(0, 0); }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id !== this.joyId) return;
      const max = 70 * this.U, v = new Phaser.Math.Vector2(p.x - this.joyBase.x, p.y - this.joyBase.y);
      if (v.length() > max) { this.joyBase.add(v.clone().setLength(v.length() - max)); v.setLength(max); }
      this.joyVec.set(v.x / max, v.y / max);
    });
    const up = (p: Phaser.Input.Pointer) => { if (p.id === this.joyId) { this.joyId = -1; this.joyVec.set(0, 0); } };
    this.input.on('pointerup', up); this.input.on('pointerupoutside', up);

    // the shop's name, and the staff call out as you come in
    this.nameTag = document.createElement('div'); this.nameTag.className = 'place-label show'; this.nameTag.textContent = R.name; document.body.appendChild(this.nameTag);
    getUI().banner(`「${R.greeting}」`);
    this.time.delayedCall(2600, () => getUI().banner(null));
    this.place();
    (window as unknown as { yomichi: unknown }).yomichi = { interior: this };
  }
  private nameTag?: HTMLDivElement;

  private drawPiece(p: Room['pieces'][number]) {
    const g = this.add.graphics();
    const q = (pts: [number, number, number][], c: number, a = 1) => { g.fillStyle(c, a).beginPath(); pts.forEach(([x, y, z], i) => { const s = iso(x, y, z); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath().fillPath(); };
    const { x, y, w, d, h } = p;
    // the two faces toward the camera, then the top
    q([[x + w, y, 0], [x + w, y + d, 0], [x + w, y + d, h], [x + w, y, h]], shade(p.color, 0.78));
    q([[x, y + d, 0], [x + w, y + d, 0], [x + w, y + d, h], [x, y + d, h]], p.front ?? shade(p.color, 0.9));
    if (p.front && p.kind !== 'counter') q([[x + w, y, 0.15], [x + w, y + d, 0.15], [x + w, y + d, h - 0.15], [x + w, y, h - 0.15]], shade(p.front, 0.8), 0.85);
    if (p.kind === 'counter' && p.front) q([[x, y + d, h * 0.55], [x + w, y + d, h * 0.55], [x + w, y + d, h * 0.7], [x, y + d, h * 0.7]], p.front);
    q([[x, y, h], [x + w, y, h], [x + w, y + d, h], [x, y + d, h]], p.top ?? shade(p.color, 1.1));
    // shelves: rows of goods in assorted colours
    if (p.kind === 'shelf' || p.kind === 'fridge') for (let z = 0.3; z < h - 0.2; z += 0.4) for (let t = 0; t < (p.kind === 'shelf' ? d : w) - 0.2; t += 0.25) {
      const c = [0xe84a3a, 0xf0c040, 0x3a8ae8, 0x5ac86a, 0xf08ac0, 0xffffff][(Math.floor(t * 4) * 7 + Math.floor(z * 10)) % 6];
      if (p.kind === 'shelf') q([[x + w, y + t + 0.05, z], [x + w, y + t + 0.2, z], [x + w, y + t + 0.2, z + 0.25], [x + w, y + t + 0.05, z + 0.25]], c, 0.9);
      else q([[x + t + 0.05, y + d, z], [x + t + 0.2, y + d, z], [x + t + 0.2, y + d, z + 0.28], [x + t + 0.05, y + d, z + 0.28]], c, 0.85);
    }
    const base = depthOf(x + w, y + d) - 1; g.setDepth(base); this.drawn.push({ g, p, base });
    if (p.lit) { const c = iso(x + w / 2, y + d, h * 0.6); this.add.image(c.x, c.y, 'soft').setTint(p.kind === 'lantern' ? 0xff5a3a : 0xbfe8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(HERO_PX / 80).setAlpha(0.45).setDepth(500000); }
    if (p.kind === 'ticket') { const c = iso(x + w / 2, y + d, h + 0.3); this.add.text(c.x, c.y, '券売機', { fontFamily: '"Noto Serif JP", serif', fontSize: `${Math.round(HERO_PX * 0.2)}px`, color: '#fff', backgroundColor: '#2a2a3acc', padding: { x: 3, y: 2 } }).setOrigin(0.5, 1).setDepth(depthOf(x + w, y + d) + 5); }
  }

  private blocked(x: number, y: number) {
    const R = this.room, r = PLAYER_R;
    if (x < r || y < r || x > R.w - r) return true;
    if (y > R.d - r && Math.abs(x - R.door.x) > 0.7) return true;   // the front wall, except the doorway
    return R.pieces.some(p => p.block !== false && x + r > p.x && x - r < p.x + p.w && y + r > p.y && y - r < p.y + p.d);
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height, R = this.room;
    // fit the whole room on screen
    const a = iso(0, R.d), b = iso(R.w, 0), top = iso(0, 0, 3.2), bot = iso(R.w, R.d);
    const zoom = Math.min(W / (b.x - a.x + 80), H * 0.86 / (bot.y - top.y + 60));
    const cam = this.cameras.main; cam.setZoom(zoom); cam.centerOn((a.x + b.x) / 2, (top.y + bot.y) / 2 + 20);
    this.uiCam.setSize(W, H);
  }

  private place() {
    const p = iso(this.pos.x, this.pos.y);
    const pd = depthOf(this.pos.x, this.pos.y);
    this.player.setPosition(p.x, p.y).setDepth(pd);
    // a piece in the player's screen column sorts by whether it reaches in front of them (u = x − y, v = x + y)
    const pu = this.pos.x - this.pos.y, pv = this.pos.x + this.pos.y;
    for (const o of this.drawn) {
      const { x, y, w, d } = o.p;
      // along the line x − y = pu inside the box: y runs from max(y, x − pu) to min(y + d, x + w − pu)
      const ylo = Math.max(y, x - pu), yhi = Math.min(y + d, x + w - pu);
      if (yhi < ylo - 0.3) { o.g.setDepth(o.base); continue; }
      const front = 2 * yhi + pu > pv;   // the box's nearest point on this column is nearer the camera than the player
      o.g.setDepth(front ? Math.max(o.base, pd + 1) : Math.min(o.base, pd - 1));
    }
    const rv = this.rival; if (rv?.im) rv.im.setDepth(Math.abs(pu - (rv.x - rv.y)) < 1.4 && pv > rv.x + rv.y ? Math.min(rv.depth, pd - 0.5) : Math.max(rv.depth, Math.abs(pu - (rv.x - rv.y)) < 1.4 ? pd + 0.5 : 0));
  }

  update(_now: number, dms: number) {
    const dt = Math.min(0.05, dms / 1000), mag = Math.min(1, this.joyVec.length());
    this.moving = { x: 0, y: 0 };
    if (mag > 0.12 && !this.leaving && !this.panel && !this.playing) {
      const v = this.joyVec.clone().normalize().scale(SPEED * T * 0.56 * dt * Math.min(1, (mag - 0.12) / 0.6 + 0.35));
      const dx = (v.x / (T / 2) + v.y / (T / 4)) / 2, dy = (v.y / (T / 4) - v.x / (T / 2)) / 2;
      this.moving = { x: dx, y: dy };
      if (!this.blocked(this.pos.x + dx, this.pos.y + dy)) { this.pos.x += dx; this.pos.y += dy; }
      else if (!this.blocked(this.pos.x + dx, this.pos.y)) this.pos.x += dx;
      else if (!this.blocked(this.pos.x, this.pos.y + dy)) this.pos.y += dy;
      const oct = ((Math.round(Math.atan2(v.y, v.x) / (Math.PI / 4)) % 8) + 8) % 8, o = OCTANTS[oct];
      this.dir = FALLBACK[o.d].find(k => this.textures.exists(`ow-${k}-idle`)) ?? 'se'; this.heroImg?.setFlipX(o.flip);
      this.walkT += dt * (6 + 5 * mag);
      this.frame(`walk${1 + (Math.floor(this.walkT) % 4)}`);
    } else { this.walkT = 0; this.frame('idle'); }
    this.place();

    // out through the door
    if (mag <= 0.12 || this.pos.y < this.room.d - 2.6) this.exitArmed = true;   // still holding the stick from outside: don't bounce straight back out
    if (!this.leaving && this.exitArmed && this.pos.y > this.room.d - 0.35 && this.moving.y > 0) this.leave();
    // the ticket machine: walk up to it to read the menu
    const tk = this.room.pieces.find(p => p.kind === 'ticket');
    if (tk) {
      const d = Math.hypot(this.pos.x - (tk.x + tk.w / 2), this.pos.y - (tk.y + tk.d + 0.3));
      if (d > 1.6) this.ticketArmed = true;
      if (d < 0.9 && this.ticketArmed && !this.panel) { this.ticketArmed = false; this.openTicket(); }
    }

    if (this.rival && this.rivalBtn) {
      const near = Math.hypot(this.pos.x - this.rival.x, this.pos.y - this.rival.y) < this.rival.r && !this.playing && !this.panel && !this.leaving;
      if (near && !this.rivalBtn.classList.contains('show')) getUI().banner(null);
      this.rivalBtn.classList.toggle('show', near);
    }

    this.joyG.clear();
    if (this.joyId >= 0) {
      const max = 70 * this.U;
      this.joyG.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.joyBase.x, this.joyBase.y, max).fillStyle(0xffffff, 0.55).fillCircle(this.joyBase.x + this.joyVec.x * max, this.joyBase.y + this.joyVec.y * max, 26 * this.U);
    }
  }
  private frame(f: string) {
    const key = `ow-${this.dir}-${f}`;
    if (this.heroImg && this.textures.exists(key) && this.heroImg.texture.key !== key) { this.heroImg.setTexture(key); this.heroImg.setScale(HERO_PX / (this.heroImg.height * 0.985)); }
  }

  /** The ticket machine (券売機): its menu, with readings. Ordering comes later; for now it is something to read. */
  private openTicket() {
    this.joyId = -1; this.joyVec.set(0, 0);
    const el = document.createElement('div'); el.className = 'ticket-panel mg-panel';
    el.innerHTML = `<div class="tp-title"><span lang="ja">${ja('券売機{けんばいき}')}</span> · ticket machine</div>
      <div class="tp-grid">${(this.room.menu ?? []).map(m => `<div class="tp-btn" lang="ja">${ja(m)}</div>`).join('')}</div>
      <button class="tp-close mg-panel">Close</button>`;
    el.querySelector('.tp-close')!.addEventListener('click', () => this.closePanel());
    document.body.appendChild(el); this.panel = el;
  }
  /** Where the challenger waits: behind the counter if it's their shop, else by a table or stool you can walk up to. */
  private rivalSpot(ch: Challenger): { x: number; y: number; r: number } | null {
    const R = this.room, st = 0.25, seen = new Set<string>(), reach: [number, number][] = [], q: [number, number][] = [[R.door.x, R.d - 1.8]];
    while (q.length) { const [x, y] = q.pop()!, k = `${Math.round(x / st)},${Math.round(y / st)}`; if (seen.has(k) || y > R.d - 0.4 || this.blocked(x, y)) continue; seen.add(k); reach.push([x, y]); q.push([x + st, y], [x - st, y], [x, y + st], [x, y - st]); }
    if (ch.owner && R.staff[0]) { const s = R.staff[0], d = Math.min(...reach.map(([x, y]) => Math.hypot(x - s.x, y - s.y))); return { ...s, r: Math.max(1.7, d + 0.6) }; }
    const seats = R.pieces.filter(p => p.kind === 'stool' || p.kind === 'table'), open = (x: number, y: number) => [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].filter(([a, b]) => !this.blocked(x + a, y + b)).length;
    // whether something tall stands between this spot and the camera (same column on screen, just in front)
    const covered = (x: number, y: number) => R.pieces.some(p => { const u = x - y, lo = Math.max(p.y, p.x - u), hi = Math.min(p.y + p.d, p.x + p.w - u), v = 2 * lo + u - (x + y); return hi >= lo && v > -0.3 && v < p.h * 1.5; });
    const score = ([x, y]: [number, number]) => Math.min(6, ...seats.map(p => Math.hypot(x - (p.x + p.w / 2), y - (p.y + p.d / 2)))) + Math.abs(x - R.w / 2) * 0.15 + Math.max(0, 3.4 - Math.hypot(x - R.door.x, y - R.d)) * 3 + (open(x, y) < 3 ? 2 : 0) - (x + y) * 0.12 + (covered(x, y) ? 4 : 0) + (R.staff.some(p => Math.hypot(p.x - x, p.y - y) < 1.4) ? 6 : 0);   // in plain view, on the customers' side
    const best = reach.sort((a, b) => score(a) - score(b))[0]; return best ? { x: best[0], y: best[1], r: 1.7 } : null;
  }
  /** Depth for someone standing still: over every piece that is behind them in their screen column. */
  private standDepth(x: number, y: number) {
    let d = depthOf(x, y); const u = x - y, v = x + y;
    for (const o of this.drawn) { const p = o.p, lo = Math.max(p.y, p.x - u), hi = Math.min(p.y + p.d, p.x + p.w - u); if (hi >= lo - 0.3 && 2 * hi + u <= v) d = Math.max(d, o.base + 1); }
    return d;
  }
  private seatRival(ch: Challenger, at: { x: number; y: number; r: number }) {
    const p = iso(at.x, at.y), key = `${ch.art}-se-idle`;
    this.add.ellipse(p.x, p.y, HERO_PX * 0.45, HERO_PX * 0.16, 0x000000, 0.35).setDepth(this.standDepth(at.x, at.y) - 0.5);
    let im: Phaser.GameObjects.Image | undefined; if (this.textures.exists(key)) { im = this.add.image(p.x, p.y, key).setOrigin(0.5, 0.994).setDepth(this.standDepth(at.x, at.y)); im.setScale(HERO_PX / (im.height * 0.985)); if (at.x > this.room.w / 2) im.setFlipX(true); }
    // a shogi piece over their head: this one plays
    const tag = komaTag(this, p.x, p.y - HERO_PX * 1.12, HERO_PX * 0.3, !!wins()[ch.id]);
    this.rival = { c: ch, ...at, tag, im, depth: this.standDepth(at.x, at.y) };
    const b = this.rivalBtn = document.createElement('button'); b.className = 'sense-btn mg-panel'; b.textContent = `Talk to the ${ch.name.toLowerCase()}`; document.body.appendChild(b);
    b.addEventListener('click', () => void this.play());
  }
  private async play() {
    const r = this.rival; if (!r || this.playing) return;
    this.playing = true; this.joyId = -1; this.joyVec.set(0, 0); this.rivalBtn!.classList.remove('show');
    const [{ warlords }, { reviewWord, facetRecall, recordOutcome }] = await Promise.all([import('../minigames/warlords'), import('../learning/session')]);
    const rest = CHALLENGERS.dotonbori.filter(c => c !== r.c), others = [rest[0], rest[1]] as [Challenger, Challenger];
    this.game.loop.sleep();                                              // the board covers the screen: don't draw the shop behind it
    try { await warlords({ host: r.c, others, word: reviewWord, recall: facetRecall, record: e => recordOutcome({ language: { parts: e.parts, mode: e.mode, assisted: false, ms: e.ms } }, 'arena') }); }
    finally { this.game.loop.wake(); this.playing = false; }
  }

  private closePanel() { this.panel?.remove(); this.panel = undefined; }

  private leave() {
    this.leaving = true; getUI().banner(null);
    setReturnPos(this.doorOut.x, this.doorOut.y);
    this.cameras.main.fadeOut(180, 0, 0, 0);
    this.time.delayedCall(200, () => this.scene.start('street', { fromShop: true }));
  }
}

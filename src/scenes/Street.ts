import * as Phaser from 'phaser';
import { overlaps, type Rect } from '../world/street';
import { ensureTextures } from '../world/fx';
import { settings } from '../core/settings';
import { getUI } from '../ui/instance';
import { streetTreeState } from '../core/season';

// Overworld: 2:1 isometric (dimetric), camera follows the protagonist, free 8-direction joystick movement.
// Game logic runs in flat "world" coordinates measured in grid squares (1 square ≈ one stride);
// everything is projected to the screen with iso(). Depth sorting keeps the player in front of or
// behind buildings and props correctly. Walking up to the strange flame starts the staged encounter.

const T = 64;                       // screen width of one grid square (height T/2): the 2:1 diamond
const MAP = { w: 100, h: 24 };
const CANAL = { y0: 12, y1: 16 };
const RAIL_GAP = { west: 0.3, east: 1.8 };   // tiles between the bridge deck and the canal railing's end posts
const BRIDGES = [{ x0: 13, x1: 16 }, { x0: 34, x1: 37 }, { x0: 54, x1: 57 }, { x0: 72, x1: 75 }, { x0: 88, x1: 91 }];
const PLAYER_R = 0.3, SPEED = 230;  // speed in screen px/s so diagonal and straight feel the same
const HERO_PX = 96;                 // protagonist height on screen at zoom 1

// Painted buildings: footprint in squares, anchored at the footprint's front corner (max x, max y).
// The image's angle is corrected to true 2:1 by the asset pipeline before it gets here.
// buildings.json is written by tools/import_building.py: { key: { url, w, d, ox, oy, scale } }
interface BuildingDef { url: string; w: number; d: number; ox: number; oy: number; scale: number; }
const FRONT = 6;
// canal railing image: anchor = foot of the first post (px), period = post to post, scale for ~1.1 m tall
const RAIL = { w: 1598, h: 1182, ox: 86, oy: 457, scale: 0.136, period: 1425 * 0.136 / (T / 2) };                    // the storefront line along the street

// Overworld protagonist: one sprite sheet per authored direction (cut by tools/slice_sheet.py so each
// direction's outfit stays consistent). Five are authored; SW, W and NW mirror SE, E and NE.
const OW_FRAMES = ['idle', 'walk1', 'walk2', 'walk3', 'walk4'] as const;
const OW_DIRS = ['s', 'se', 'e', 'ne', 'n'] as const;
type OwDir = typeof OW_DIRS[number];
// screen-angle octant (0 = east, clockwise) → authored direction + mirror
const OCTANTS: { d: OwDir; flip: boolean }[] = [
  { d: 'e', flip: false }, { d: 'se', flip: false }, { d: 's', flip: false }, { d: 'se', flip: true },
  { d: 'e', flip: true }, { d: 'ne', flip: true }, { d: 'n', flip: false }, { d: 'ne', flip: false },
];
// if a direction hasn't been drawn yet, use the nearest one that has
const FALLBACK: Record<OwDir, OwDir[]> = { s: ['s', 'se'], se: ['se', 's'], e: ['e', 'se', 'ne'], ne: ['ne', 'n', 'e', 'se'], n: ['n', 'ne', 'se'] };

interface Building { x: number; y: number; w: number; d: number; obj: Phaser.GameObjects.GameObject & { setDepth(v: number): unknown }; }
interface Npc { obj: Phaser.GameObjects.Container; x: number; y: number; tx: number; ty: number; speed: number; img?: Phaser.GameObjects.Image; type?: string; walkT: number; dir: 'se' | 'ne'; }
const NPC_POSES = ['idle', 'walk1', 'walk2', 'walk3', 'walk4'] as const;
// a stationed NPC stands at a building (fraction `at` along its front) and greets with the `bow` pose
interface NpcDef { dirs: string[]; station?: { building: string; at: number; idle: string; greet: string[]; ambient?: string[] } }
interface Staff { x: number; y: number; img: Phaser.GameObjects.Image; idle: string; greet: string[]; ambient: string[]; amb: string; until: number; step: number; nextGreet: number; nextAmbient: number }

export const iso = (x: number, y: number, z = 0) => ({ x: (x - y) * T / 2, y: (x + y) * T / 4 - z * T / 2 });

export class StreetScene extends Phaser.Scene {
  private U = 1;
  private player!: Phaser.GameObjects.Container;
  private heroImg?: Phaser.GameObjects.Image;
  private pos = { x: 6, y: 8 };
  private flame!: Phaser.GameObjects.Container;
  private flamePos = { x: 24, y: 10.6 };
  // the shrine (placeholder torii): its Ofuda Workshop is the Learn activity
  private shrine!: Phaser.GameObjects.Container;
  private shrinePos = { x: 12, y: 10.4 };
  private shrineBtn: HTMLButtonElement | null = null;
  private inWorkshop = false;
  private blockers: Rect[] = [];
  private bridgeFronts: { b: { x0: number; x1: number }; img: Phaser.GameObjects.Image }[] = [];
  private buildings: Building[] = [];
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

  preload() {
    this.load.json('buildings', `art/world/buildings.json?v=${__BUILD__}`);
    this.load.json('props', `art/world/props.json?v=${__BUILD__}`);
    this.load.json('npcs', `art/npc/npcs.json?v=${__BUILD__}`);
    this.load.on('filecomplete-json-npcs', (_k: string, _t: string, data: Record<string, NpcDef>) => {
      for (const [k, b] of Object.entries(data)) {
        for (const d of b.dirs) for (const p of NPC_POSES) {
          const key = `${k}-${d}-${p}`; if (!this.textures.exists(key)) this.load.image(key, `art/npc/${key}.webp`);
        }
        // staff pose sheets live with the world art (cut by tools/slice_states.py)
        const st = b.station; if (!st) continue;
        for (const key of [st.idle, ...st.greet, ...(st.ambient ?? [])]) if (key.startsWith('staff-') && !this.textures.exists(key)) this.load.image(key, `art/world/${key}.webp`);
      }
    });
    this.load.on('filecomplete-json-props', (_k: string, _t: string, data: Record<string, { url: string }>) => {
      for (const [k, b] of Object.entries(data)) if (!this.textures.exists(k)) this.load.image(k, b.url);
    });
    this.load.on('filecomplete-json-buildings', (_k: string, _t: string, data: Record<string, BuildingDef>) => {
      for (const [k, b] of Object.entries(data)) if (!this.textures.exists(k)) this.load.image(k, b.url);
    });
    for (const t of ['bridge-red', 'bridge-red-front', 'lamp-post']) if (!this.textures.exists(t)) this.load.image(t, `art/world/${t}.webp`);
    for (const tree of this.treeKeys()) if (!this.textures.exists(tree)) this.load.image(tree, `art/world/${tree}.webp`); // only this season's art
    if (!this.textures.exists('rail-canal')) this.load.image('rail-canal', 'art/world/rail-canal.webp');
    for (const t of ['tex-paving', 'tex-water']) if (!this.textures.exists(t)) this.load.image(t, `art/world/${t}.webp`);
    if (!this.textures.exists('hero-idle')) this.load.image('hero-idle', 'art/hero/idle.webp');
    for (const d of OW_DIRS) for (const f of OW_FRAMES) if (!this.textures.exists(`ow-${d}-${f}`)) this.load.image(`ow-${d}-${f}`, `art/hero/ow-${d}-${f}.webp`);
    this.load.on('loaderror', () => { /* directions not drawn yet are simply absent */ });
    if (!this.textures.exists('abura-idle')) this.load.image('abura-idle', 'art/enemy/abura-idle.webp');
  }

  create() {
    this.U = Math.min(2, window.devicePixelRatio || 1);
    const ui = getUI();
    ui.mode('street');
    this.input.addPointer(3);
    this.cameras.main.setBackgroundColor('#0e0b12');
    ensureTextures(this);
    this.blockers = []; this.buildings = []; this.npcs = []; this.bridgeFronts = [];
    this.pos = { x: 6, y: 8 };

    this.buildGround();
    this.buildCanal();
    this.buildRow();
    this.buildProps();
    this.buildFurniture();
    this.buildTrees();

    // protagonist: placeholder uses the combat idle art until the overworld walk sprites arrive
    const shadow = this.add.ellipse(0, 0, 44, 16, 0x000000, 0.45);
    const kids: Phaser.GameObjects.GameObject[] = [shadow];
    this.dir = this.textures.exists('ow-s-idle') ? 's' : 'se';
    if (this.textures.exists(`ow-${this.dir}-idle`)) {
      this.heroImg = this.add.image(0, 2, `ow-${this.dir}-idle`).setOrigin(0.5, 0.994);
      this.heroImg.setScale(HERO_PX / (this.heroImg.height * 0.985));
      kids.push(this.heroImg);
    } else if (this.textures.exists('hero-idle')) {
      this.heroImg = this.add.image(0, 2, 'hero-idle').setOrigin(0.43, 0.99);
      this.heroImg.setScale(HERO_PX / this.heroImg.height);
      kids.push(this.heroImg);
    } else kids.push(this.add.rectangle(0, -HERO_PX / 2, 30, HERO_PX, 0xc0392b));
    this.player = this.add.container(0, 0, kids);

    // the strange flame (Abura-akago, small and far from his combat size)
    const glow = this.add.image(0, -40, 'soft').setTint(0xff6a1a).setBlendMode(Phaser.BlendModes.ADD).setScale(1.4).setAlpha(0.5);
    const body = this.textures.exists('abura-idle') ? this.add.image(0, 0, 'abura-idle').setOrigin(0.5, 0.95).setScale(90 / 1448) : this.add.circle(0, -20, 14, 0xff7a1a);
    this.flame = this.add.container(0, 0, [glow, body]);
    this.tweens.add({ targets: glow, alpha: 0.25, yoyo: true, repeat: -1, duration: 380 });

    // shrine marker: a small torii and lanterns (placeholder art)
    {
      const g = this.add.graphics();
      g.fillStyle(0xc8322a, 1).fillRect(-26, -78, 6, 78).fillRect(20, -78, 6, 78).fillRect(-34, -84, 68, 7).fillRect(-30, -70, 60, 5);
      g.fillStyle(0x1a1012, 1).fillRect(-36, -88, 72, 4);
      const lamp = this.add.image(0, -40, 'soft').setTint(0xffb050).setBlendMode(Phaser.BlendModes.ADD).setScale(1.2).setAlpha(0.35);
      const label = this.add.text(0, -102, '⛩ 神社', { fontFamily: 'serif', fontSize: '16px', color: '#ffe4b0', stroke: '#2a1408', strokeThickness: 4 }).setOrigin(0.5);
      this.shrine = this.add.container(0, 0, [lamp, g, label]);
      const q = iso(this.shrinePos.x, this.shrinePos.y);
      this.shrine.setPosition(q.x, q.y).setDepth(this.depthOf(this.shrinePos.x, this.shrinePos.y));
      this.tweens.add({ targets: lamp, alpha: 0.2, yoyo: true, repeat: -1, duration: 1400 });
      this.events.once('shutdown', () => { this.shrineBtn?.remove(); this.shrineBtn = null; });
    }

    // generic background NPCs (sheets cut by tools/slice_npc.py); capsules stand in until art exists
    const npcDefs = (this.cache.json.get('npcs') ?? {}) as Record<string, NpcDef>;
    const types = Object.keys(npcDefs).filter(k => this.textures.exists(`${k}-se-idle`) && !npcDefs[k].station);
    this.placeStaff(npcDefs);
    for (let i = 0; i < 10; i++) {
      const far = i >= 5, x = 4 + Math.random() * (MAP.w - 8), y = far ? 18 + Math.random() * 5 : 7 + Math.random() * 3.5;
      const type = types.length ? types[i % types.length] : undefined;
      let obj: Phaser.GameObjects.Container, img: Phaser.GameObjects.Image | undefined;
      if (type) {
        img = this.add.image(0, 2, `${type}-se-idle`).setOrigin(0.5, 0.994);
        img.setScale(HERO_PX * (0.94 + Math.random() * 0.1) / (img.height * 0.985));
        obj = this.add.container(0, 0, [this.add.ellipse(0, 0, 36, 13, 0x000000, 0.4), img]);
      } else {
        const col = [0x5a7bb0, 0x6a9a7a, 0xb08a5a, 0x8a6aa0][i % 4];
        obj = this.add.container(0, 0, [this.add.ellipse(0, 0, 30, 11, 0x000000, 0.4), this.add.rectangle(0, -40, 22, 78, col).setStrokeStyle(2, 0x111111), this.add.circle(0, -84, 10, 0xe8c9a8).setStrokeStyle(2, 0x111111)]);
      }
      this.npcs.push({ obj, x, y, tx: x, ty: y, speed: 0.8 + Math.random() * 0.6, img, type, walkT: Math.random() * 4, dir: 'se' });
    }

    const cam = this.cameras.main;
    const tl = iso(0, MAP.h), br = iso(MAP.w, 0), bot = iso(MAP.w, MAP.h);
    cam.setBounds(tl.x - 200, -600, br.x - tl.x + 400, bot.y + 800);
    cam.startFollow(this.player, true, 0.12, 0.12, 0, 40);
    this.joyG = this.add.graphics();
    this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    cam.ignore(this.joyG);
    this.uiCam.ignore(this.children.list.filter(o => o !== this.joyG));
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

    this.place();
    ui.banner(this.flameBackAt ? 'The street is quiet again.' : 'A strange flame flickers by the canal. No one else seems to notice it. Walk up to it.');
    (window as unknown as { yomichi: unknown }).yomichi = { street: this }; // test hook
  }

  // ----- world building -----
  private quad(g: Phaser.GameObjects.Graphics, pts: [number, number, number?][], color: number, alpha = 1) {
    g.fillStyle(color, alpha).beginPath();
    pts.forEach(([x, y, z], i) => { const p = iso(x, y, z ?? 0); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    g.closePath().fillPath();
  }

  private groundKeys: string[] = [];
  /**
   * Ground from top-down textures (ChatGPT): canvas patterns drawn through the iso transform, so the
   * paving lines up exactly with the 2:1 grid. Rendered once into 1024 px chunks (a single texture
   * this size would be too big for a phone GPU).
   */
  private buildGround() {
    const pave = this.textures.exists('tex-paving') ? this.textures.get('tex-paving').getSourceImage() as HTMLImageElement : null;
    const water = this.textures.exists('tex-water') ? this.textures.get('tex-water').getSourceImage() as HTMLImageElement : null;
    const X0 = -4, X1 = MAP.w + 4, Y0 = -4, Y1 = MAP.h + 4;
    const minX = iso(X0, Y1).x, maxX = iso(X1, Y0).x, minY = iso(X0, Y0).y, maxY = iso(X1, Y1).y + 40;
    const CH = 1024;
    this.groundKeys.forEach(k => this.textures.remove(k)); this.groundKeys = [];
    for (let cy = minY; cy < maxY; cy += CH) for (let cx = minX; cx < maxX; cx += CH) {
      const key = `ground-${Math.round(cx)}-${Math.round(cy)}`;
      const tex = this.textures.createCanvas(key, CH, CH); if (!tex) continue;
      this.groundKeys.push(key);
      const ctx = tex.getContext();
      ctx.fillStyle = '#1a1620'; ctx.fillRect(0, 0, CH, CH);
      // world squares → chunk pixels: the same projection as iso(), shifted to this chunk
      const world = (z: number) => ctx.setTransform(T / 2, T / 4, -T / 2, T / 4, -cx, -cy + z * T / 2);
      const poly = (pts: [number, number][]) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); };
      const fillPattern = (img: HTMLImageElement | null, squares: number, color: string) => {
        if (!img) { ctx.fillStyle = color; ctx.fill(); return; }
        const pat = ctx.createPattern(img, 'repeat')!; const k = squares / img.width;
        pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
        ctx.fillStyle = pat; ctx.fill();
      };
      // canal water sits below street level
      world(0.9); poly([[X0, CANAL.y0], [X1, CANAL.y0], [X1, CANAL.y1], [X0, CANAL.y1]]); fillPattern(water, 8, '#14203a');
      // paving on both banks (6 squares per texture repeat ≈ 2-square-long slabs)
      world(0);
      poly([[X0, Y0], [X1, Y0], [X1, CANAL.y0], [X0, CANAL.y0]]); fillPattern(pave, 6, '#3a3440');
      poly([[X0, CANAL.y1], [X1, CANAL.y1], [X1, Y1], [X0, Y1]]); fillPattern(pave, 6, '#3a3440');
      // night: pull the paving down toward the scene's dusk palette
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#b0a0c0'; ctx.fillRect(0, 0, CH, CH);
      ctx.globalCompositeOperation = 'source-over';
      tex.refresh();
      this.add.image(cx, cy, key).setOrigin(0).setDepth(-1000);
    }
  }

  private buildCanal() {
    const g = this.add.graphics().setDepth(-999);
    const X0 = -4, X1 = MAP.w + 4;
    // the visible inner wall is the north bank's (its face points toward the camera)
    this.quad(g, [[X0, CANAL.y0, 0], [X1, CANAL.y0, 0], [X1, CANAL.y0, -0.9], [X0, CANAL.y0, -0.9]], 0x4a4250);
    // shimmer strips
    for (let i = 0; i < 40; i++) {
      const x = X0 + Math.random() * (X1 - X0), y = CANAL.y0 + 0.4 + Math.random() * 3.2;
      this.quad(g, [[x, y, -0.9], [x + 0.8 + Math.random(), y, -0.9], [x + 0.8, y + 0.08, -0.9], [x, y + 0.08, -0.9]], [0xff9a4a, 0xd84a8a, 0x6a8aff][i % 3], 0.35);
    }
    let cx = 0;
    for (const b of BRIDGES) {
      const wx = cx === 0 ? -10 : cx;   // water from the previous bridge (or the map edge) to this one
      this.blockers.push({ x: wx, y: CANAL.y0, w: b.x0 - wx, h: CANAL.y1 - CANAL.y0 });
      cx = b.x1;
      if (this.textures.exists('bridge-red')) {
        // painted bridge (sheared to 2:1 by the asset step), anchored at the near-end front post's foot
        const a = iso(b.x1, CANAL.y1 + 1.5);
        this.add.image(a.x, a.y, 'bridge-red').setOrigin(312 / 1329, 856 / 984).setScale(0.2386).setDepth(-990);
        // front railing as its own layer, in front of anyone on the deck (they're always west of it)
        if (this.textures.exists('bridge-red-front'))
          this.bridgeFronts.push({ b, img: this.add.image(a.x, a.y, 'bridge-red-front').setOrigin(312 / 1329, 856 / 984).setScale(0.2386).setDepth(this.depthOf(b.x0, CANAL.y0 - 1)) });
        this.blockers.push({ x: b.x0 - 0.2, y: CANAL.y0, w: 0.25, h: CANAL.y1 - CANAL.y0 }, { x: b.x1 - 0.05, y: CANAL.y0, w: 0.25, h: CANAL.y1 - CANAL.y0 });
        continue;
      }
      // red bridge deck + rails
      const deck = this.add.graphics();
      this.quad(deck, [[b.x0, CANAL.y0 - 0.3, 0.15], [b.x1, CANAL.y0 - 0.3, 0.15], [b.x1, CANAL.y1 + 0.3, 0.15], [b.x0, CANAL.y1 + 0.3, 0.15]], 0x6a3a34);
      this.quad(deck, [[b.x0, CANAL.y1 + 0.3, 0.15], [b.x1, CANAL.y1 + 0.3, 0.15], [b.x1, CANAL.y1 + 0.3, -0.9], [b.x0, CANAL.y1 + 0.3, -0.9]], 0x3a2224);
      deck.setDepth(this.depthOf(b.x0, CANAL.y0 - 1));
      for (const rx of [b.x0, b.x1 - 0.2]) this.rail(rx, CANAL.y0 - 0.3, rx, CANAL.y1 + 0.3, 0xb8302a, 0.25);
      this.blockers.push({ x: b.x0 - 0.2, y: CANAL.y0, w: 0.25, h: CANAL.y1 - CANAL.y0 }, { x: b.x1 - 0.05, y: CANAL.y0, w: 0.25, h: CANAL.y1 - CANAL.y0 });
    }
    this.blockers.push({ x: cx, y: CANAL.y0, w: MAP.w - cx + 10, h: CANAL.y1 - CANAL.y0 });
    // dark railings along the north bank, broken at the bridges
    // the painted railing stops short of the bridge's red end posts; collision runs right up to the deck
    let rx = -4;
    for (const b of BRIDGES) { this.railRun(rx < 0 ? rx : rx + RAIL_GAP.east, b.x0 - RAIL_GAP.west); this.bankEdge(rx, b.x0); rx = b.x1; }
    this.railRun(rx + RAIL_GAP.east, MAP.w + 4); this.bankEdge(rx, MAP.w + 4);
  }

  /**
   * Painted canal railing (ChatGPT art, mirrored and sheared to the canal's 2:1 direction by the asset
   * step): repeated end post to end post along the north bank; the last piece is cropped to fit.
   */
  /** Keep walkers a step back from the canal railing so feet and shadow don't pass through it. */
  private bankEdge(x0: number, x1: number) { this.blockers.push({ x: x0, y: CANAL.y0 - 0.4, w: x1 - x0, h: 0.4 }); }

  private railRun(x0: number, x1: number) {
    const R = RAIL, y = CANAL.y0 - 0.05;
    for (const t of ['bridge-red', 'bridge-red-front', 'lamp-post']) if (!this.textures.exists(t)) this.load.image(t, `art/world/${t}.webp`);
    for (const tree of this.treeKeys()) if (!this.textures.exists(tree)) this.load.image(tree, `art/world/${tree}.webp`); // only this season's art
    if (!this.textures.exists('rail-canal')) { this.rail(x0, y, x1, y, 0x2a2430, 1); return; }
    for (let x = x0; x < x1 - 0.3; x += R.period) {
      const p = iso(x, y), len = Math.min(R.period, x1 - x);
      const img = this.add.image(p.x, p.y, 'rail-canal').setOrigin(R.ox / R.w, R.oy / R.h).setScale(R.scale);
      if (len < R.period) img.setCrop(0, 0, R.ox + len * (T / 2) / R.scale, R.h);
      img.setDepth(this.depthOf(x + len, y + 0.2));
    }
  }

  /** A railing from (x0,y0) to (x1,y1): posts plus a top bar, split into short depth-sorted segments. */
  private rail(x0: number, y0: number, x1: number, y1: number, color: number, step: number) {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const a = { x: x0 + (x1 - x0) * i / n, y: y0 + (y1 - y0) * i / n }, b = { x: x0 + (x1 - x0) * (i + 1) / n, y: y0 + (y1 - y0) * (i + 1) / n };
      const g = this.add.graphics();
      const pa = iso(a.x, a.y), pt = iso(a.x, a.y, 1.1), pb = iso(b.x, b.y, 1.1), pb2 = iso(b.x, b.y, 0.95), pa2 = iso(a.x, a.y, 0.95);
      g.lineStyle(4, color, 1).lineBetween(pa.x, pa.y, pt.x, pt.y);
      g.fillStyle(color, 1).beginPath().moveTo(pt.x, pt.y).lineTo(pb.x, pb.y).lineTo(pb2.x, pb2.y).lineTo(pa2.x, pa2.y).closePath().fillPath();
      g.setDepth(this.depthOf(Math.max(a.x, b.x), Math.max(a.y, b.y)));
    }
  }

  private buildRow() {
    // storefront row facing the street, fronts aligned on y = FRONT, with alley gaps between buildings
    const defs = Object.entries((this.cache.json.get('buildings') ?? {}) as Record<string, BuildingDef>).filter(([k]) => this.textures.exists(k));
    let x = 0, i = 0;
    while (defs.length && x < MAP.w && i < defs.length) {
      const [key, b] = defs[i++ % defs.length];
      const y = FRONT - b.d, c = iso(x + b.w, FRONT);
      const img = this.add.image(c.x, c.y, key).setOrigin(b.ox, b.oy).setScale(b.scale);
      this.buildings.push({ x, y, w: b.w, d: b.d, obj: img });
      this.buildingBase(x, b.w);
      this.blockers.push({ x, y: -10, w: b.w, h: FRONT + 10 });
      const p = iso(x + b.w * 0.5, FRONT + 1.2); // warm light pool in front of the shop
      this.add.image(p.x, p.y, 'soft').setTint(0xffa040).setBlendMode(Phaser.BlendModes.ADD).setScale(3.2, 1.6).setAlpha(0.35).setDepth(-998);
      x += b.w + 1.6;
    }
    // the dark block behind the row closes off the far end of the alleys
    const g = this.add.graphics().setDepth(-997);
    this.quad(g, [[-4, -4], [MAP.w + 4, -4], [MAP.w + 4, -1], [-4, -1]], 0x1a161e);
    this.blockers.push({ x: -10, y: -10, w: MAP.w + 20, h: 9 });
  }

  private buildProps() {
    for (let x = 3; x < MAP.w; x += 6) {
      if (BRIDGES.some(b => x > b.x0 - 1 && x < b.x1 + 1)) continue;
      const y = 11.2, b = iso(x, y), t = iso(x, y, 3.2);
      if (this.textures.exists('lamp-post')) {
        this.shadowAt(x, y, 0.3, 0.3, 0.4);
        const img = this.add.image(b.x, b.y, 'lamp-post').setOrigin(0.5, 0.985).setDepth(this.depthOf(x, y));
        img.setScale(150 / img.height);
        const head = { x: b.x, y: b.y - 150 * 0.8 };
        this.add.image(head.x, head.y, 'soft').setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6).setAlpha(0.55).setDepth(500000);
        const pool = iso(x, y + 0.3);
        this.add.image(pool.x, pool.y, 'soft').setTint(0xffa040).setBlendMode(Phaser.BlendModes.ADD).setScale(2.6, 1.3).setAlpha(0.35).setDepth(-998);
        this.blockers.push({ x: x - 0.25, y: y - 0.25, w: 0.5, h: 0.5 });
        continue;
      }
      const post = this.add.graphics();
      post.lineStyle(6, 0x1e1a22, 1).lineBetween(b.x, b.y, t.x, t.y);
      post.fillStyle(0xffd27a, 1).fillRect(t.x - 9, t.y - 16, 18, 18).lineStyle(2, 0x1e1a22, 1).strokeRect(t.x - 9, t.y - 16, 18, 18);
      post.setDepth(this.depthOf(x, y));
      this.add.image(t.x, t.y - 6, 'soft').setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD).setScale(1.3).setAlpha(0.6).setDepth(500000);
      const pool = iso(x, y + 0.3);
      this.add.image(pool.x, pool.y, 'soft').setTint(0xffa040).setBlendMode(Phaser.BlendModes.ADD).setScale(2.2, 1.1).setAlpha(0.3).setDepth(-998);
      this.blockers.push({ x: x - 0.2, y: y - 0.2, w: 0.4, h: 0.4 });
    }
  }

  private walkT = 0;
  private dir: OwDir = 's';
  private setHeroFrame(f: string) {
    const key = `ow-${this.dir}-${f}`;
    if (this.heroImg && this.textures.exists(key) && this.heroImg.texture.key !== key) {
      this.heroImg.setTexture(key);
      // each direction's canvas is cropped to the figure, so scaling by canvas height keeps him the same size
      this.heroImg.setScale(HERO_PX / (this.heroImg.height * 0.985));
    }
  }

  /** Street furniture from the props sheet (cut by the asset step): image, height on screen, footprint. */
  private buildFurniture() {
    const defs = (this.cache.json.get('props') ?? {}) as Record<string, { h: number; r: number; ox: number; oy: number }>;
    const place: [string, number, number, boolean?][] = [
      ['prop-vending', 8.3, 6.5], ['prop-bicycle', 20.4, 6.8], ['prop-bicycle', 42.5, 6.7, true], ['prop-bins', 53.2, 6.5],
      ['prop-plant', 63.2, 6.5], ['prop-menuboard', 64.6, 7.0], ['prop-pole', 30.4, 6.4], ['prop-pole', 83.0, 6.4],
      ['prop-bench', 6, 10.6], ['prop-bench', 25.5, 10.6], ['prop-bench', 47.5, 10.6], ['prop-bench', 67, 10.6],
    ];
    for (const [key, x, y, flip] of place) {
      const d = defs[key]; if (!d || !this.textures.exists(key)) continue;
      const p = iso(x, y);
      const img = this.add.image(p.x, p.y, key).setOrigin(d.ox, d.oy).setDepth(this.depthOf(x, y)).setFlipX(!!flip);
      img.setScale(d.h / img.height);
      this.shadowAt(x, y, d.r, d.r * 0.7, key === 'prop-pole' ? 0.3 : 0.45);
      this.blockers.push({ x: x - d.r, y: y - d.r * 0.6, w: d.r * 2, h: d.r * 1.2 });
    }
  }

  private staff: Staff[] = [];
  /** Shop staff stand at their shop instead of wandering. */
  private placeStaff(defs: Record<string, NpcDef>) {
    this.staff = [];
    for (const d of Object.values(defs)) {
      const st = d.station;
      if (!st || !this.textures.exists(st.idle)) continue;
      const b = this.buildings.find(b => b.obj instanceof Phaser.GameObjects.Image && b.obj.texture.key === st.building);
      if (!b) continue;
      const x = b.x + b.w * st.at, y = FRONT + 0.7, p = iso(x, y);
      this.shadowAt(x, y, 0.35, 0.3, 0.4);
      const img = this.add.image(p.x, p.y + 2, st.idle).setOrigin(0.5, 0.994).setDepth(this.depthOf(x, y));
      img.setScale(HERO_PX * 0.95 / (img.height * 0.985));
      this.staff.push({ x, y, img, idle: st.idle, greet: st.greet.filter(k => this.textures.exists(k)), ambient: (st.ambient ?? []).filter(k => this.textures.exists(k)), amb: '', until: 0, step: -1, nextGreet: 0, nextAmbient: this.time.now + 4000 + Math.random() * 6000 });
      this.blockers.push({ x: x - 0.25, y: y - 0.2, w: 0.5, h: 0.4 });
    }
  }

  /**
   * いらっしゃいませ: when the protagonist comes close, staff play their greeting (a bow, then a welcoming
   * gesture), then wait before greeting again. Otherwise they now and then do their ambient pose.
   */
  private updateStaff(now: number) {
    for (const s of this.staff) {
      const near = Math.hypot(this.pos.x - s.x, this.pos.y - s.y) < 2.8;
      if (near && s.greet.length && now > s.nextGreet && s.step < 0) { s.step = 0; s.until = now + 1100; s.nextGreet = now + 9000; }
      if (s.step >= 0 && now > s.until) { s.step++; s.until = now + 1300; if (s.step >= s.greet.length) s.step = -1; }
      let key = s.step >= 0 ? s.greet[s.step] : s.idle;
      if (s.step < 0 && s.ambient.length && now > s.nextAmbient) {
        if (!s.amb) s.amb = s.ambient[Math.floor(Math.random() * s.ambient.length)];  // pick one of their habits
        key = s.amb;
        if (now > s.nextAmbient + 2500) { s.nextAmbient = now + 6000 + Math.random() * 8000; s.amb = ''; }
      }
      if (this.textures.exists(key) && s.img.texture.key !== key) s.img.setTexture(key);
    }
  }

  /** This season's art for the street trees (from the Japanese calendar). */
  private treeKeys() { return [`tree-street-${streetTreeState()}`]; }

  /**
   * Small, slim street trees like the real ones on Dōtonbori: only a little taller than the lantern posts,
   * standing in tree pits along both banks of the canal walk.
   */
  private buildTrees() {
    const key = this.treeKeys()[0];
    if (!this.textures.exists(key)) return;
    const spots: [number, number][] = [];
    for (let x = 6; x < MAP.w - 2; x += 12) spots.push([x, 11.0]);          // north bank, between lanterns
    for (let x = 4; x < MAP.w - 2; x += 8) spots.push([x, 17.3]);           // south bank walk
    for (const [x, y] of spots) {
      if (BRIDGES.some(b => x > b.x0 - 1.5 && x < b.x1 + 1.5)) continue; // keep bridge ends clear
      const p = iso(x, y);
      this.treePit(x, y, 0.5);
      this.shadowAt(x, y, 0.6, 0.6, 0.3);
      const img = this.add.image(p.x, p.y, key).setOrigin(0.5, 0.99).setDepth(this.depthOf(x, y)).setFlipX(((x * 3) | 0) % 2 === 0);
      img.setScale(165 / img.height);                                   // lantern posts are 150
      this.blockers.push({ x: x - 0.25, y: y - 0.25, w: 0.5, h: 0.5 });
    }
  }

  /** Soft contact shadow on the paving: an iso ellipse that grounds an object where it meets the floor. */
  private shadowAt(x: number, y: number, rx: number, ry: number, alpha = 0.4) {
    const p = iso(x, y);
    this.add.ellipse(p.x, p.y, (rx + ry) * T / 2, (rx + ry) * T / 4, 0x000000, alpha).setDepth(-996);
    this.add.ellipse(p.x, p.y, (rx + ry) * T / 3.2, (rx + ry) * T / 6.4, 0x000000, alpha * 0.8).setDepth(-996);
  }

  /** A city tree pit: stone curb, iron tree grate (樹木保護板) with slots, the trunk going down through the middle. */
  private treePit(x: number, y: number, r: number) {
    const g = this.add.graphics().setDepth(-997);
    const sq = (k: number, c: number, a = 1) => this.quad(g, [[x - r * k, y - r * k], [x + r * k, y - r * k], [x + r * k, y + r * k], [x - r * k, y + r * k]], c, a);
    sq(1, 0x6a6268); sq(0.86, 0x2c2729);
    g.lineStyle(1.5, 0x4a4347, 1);
    for (let i = -3; i <= 3; i++) {   // the grate's slots, in two directions
      if (Math.abs(i) < 1) continue;
      const k = i / 4 * r * 0.86, a = iso(x + k, y - r * 0.8), b = iso(x + k, y + r * 0.8), c = iso(x - r * 0.8, y + k), d = iso(x + r * 0.8, y + k);
      g.lineBetween(a.x, a.y, b.x, b.y); g.lineBetween(c.x, c.y, d.x, d.y);
    }
    sq(0.22, 0x120e10);               // the opening around the trunk
  }

  /** Darkening where buildings meet the street (ambient occlusion), fading outward from the storefront line. */
  private buildingBase(x: number, w: number) {
    const g = this.add.graphics().setDepth(-997);
    for (let i = 0; i < 4; i++) this.quad(g, [[x - 0.2, FRONT + i * 0.18], [x + w + 0.2, FRONT + i * 0.18], [x + w + 0.2, FRONT + (i + 1) * 0.18], [x - 0.2, FRONT + (i + 1) * 0.18]], 0x000000, 0.28 - i * 0.065);
  }

  private depthOf(x: number, y: number) { return (x + y) * 100; }

  // ----- per frame -----
  private place() {
    const p = iso(this.pos.x, this.pos.y);
    this.player.setPosition(p.x, p.y).setDepth(this.depthOf(this.pos.x, this.pos.y));
    // a bridge's front railing covers the player only while they're on its deck
    for (const f of this.bridgeFronts) {
      const on = this.pos.x > f.b.x0 - 0.3 && this.pos.x < f.b.x1 + 0.3 && this.pos.y > CANAL.y0 - 0.8 && this.pos.y < CANAL.y1 + 0.8;
      f.img.setDepth(on ? this.depthOf(this.pos.x, this.pos.y) + 1 : this.depthOf(f.b.x0, CANAL.y0 - 1));
    }
    // a building's depth is taken at its footprint point nearest the player, so the player is drawn
    // in front when standing in front of either visible face and behind it otherwise
    for (const b of this.buildings) {
      // in front of the storefront, the building sits at the far end of its front edge, so anyone standing
      // on the street before it (player, staff, props) draws over it; beside or behind it, use the
      // footprint point nearest the player
      if (this.pos.y >= b.y + b.d) { b.obj.setDepth(this.depthOf(b.x, b.y + b.d) - 1); continue; }
      const cx = Phaser.Math.Clamp(this.pos.x, b.x, b.x + b.w), cy = Phaser.Math.Clamp(this.pos.y, b.y, b.y + b.d);
      b.obj.setDepth(this.depthOf(cx, cy) - 1);
    }
    const f = iso(this.flamePos.x, this.flamePos.y);
    this.flame.setPosition(f.x, f.y).setDepth(this.depthOf(this.flamePos.x, this.flamePos.y));
    for (const n of this.npcs) { const q = iso(n.x, n.y); n.obj.setPosition(q.x, q.y).setDepth(this.depthOf(n.x, n.y)); }
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height;
    // the protagonist should be about 1/8 of the screen height
    this.cameras.main.setZoom(Math.min(H / 8, W / 5) / HERO_PX);
    this.uiCam.setSize(W, H);
  }

  private blocked(x: number, y: number, r: number) {
    if (x < r || x > MAP.w - r || y > MAP.h - r) return true;
    const box = { x: x - r, y: y - r, w: r * 2, h: r * 2 };
    return this.blockers.some(b => overlaps(box, b));
  }

  private move(sx: number, sy: number) {
    // screen-space step → world step (inverse of iso())
    const dx = (sx / (T / 2) + sy / (T / 4)) / 2, dy = (sy / (T / 4) - sx / (T / 2)) / 2;
    if (!this.blocked(this.pos.x + dx, this.pos.y, PLAYER_R)) this.pos.x += dx;
    if (!this.blocked(this.pos.x, this.pos.y + dy, PLAYER_R)) this.pos.y += dy;
    if (Math.hypot(sx, sy) > 0.01) {
      const oct = ((Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) % 8) + 8) % 8;
      const o = OCTANTS[oct], d = FALLBACK[o.d].find(k => this.textures.exists(`ow-${k}-idle`)) ?? 'se';
      this.dir = d; this.heroImg?.setFlipX(o.flip);
    }
  }

  update(now: number, dms: number) {
    const dt = Math.min(0.05, dms / 1000);
    const mag = Math.min(1, this.joyVec.length());
    if (mag > 0.12 && !this.starting) {
      const v = this.joyVec.clone().normalize().scale(SPEED * dt * Math.min(1, (mag - 0.12) / 0.6 + 0.35));
      this.move(v.x, v.y);
      this.walkT += dt * (6 + 5 * mag);  // frames per second scale with stick tilt
      this.setHeroFrame(`walk${1 + (Math.floor(this.walkT) % 4)}`);
    } else { this.walkT = 0; this.setHeroFrame('idle'); }

    const active = now >= this.flameBackAt;
    this.flame.setVisible(active);
    this.flamePos.x = 24 + Math.sin(now / 1400) * 0.6; this.flamePos.y = 10.6 + Math.cos(now / 1800) * 0.3;
    if (active && this.flameBackAt && !this.announced) { this.announced = true; getUI().banner('The flame is back by the canal.'); }
    if (active && !this.starting && Math.hypot(this.pos.x - this.flamePos.x, this.pos.y - this.flamePos.y) < 1.6) this.startEncounter();

    for (const n of this.npcs) { // ordinary people walk on, unaware
      const d = Math.hypot(n.tx - n.x, n.ty - n.y);
      if (d < 0.1) { if (n.img && n.type) n.img.setTexture(`${n.type}-${this.textures.exists(`${n.type}-${n.dir}-idle`) ? n.dir : 'se'}-idle`); n.tx = Phaser.Math.Clamp(n.x + (Math.random() - 0.5) * 10, 1, MAP.w - 1); n.ty = n.y < CANAL.y0 ? 6 + Math.random() * 5 : 17 + Math.random() * 6; continue; }
      const step = Math.min(d, n.speed * dt);
      const nx = n.x + (n.tx - n.x) / d * step, ny = n.y + (n.ty - n.y) / d * step;
      if (!this.blocked(nx, ny, 0.25)) {
        // face the way they walk: toward the camera (se) or away (ne), mirrored when heading left
        const sx = (nx - n.x) - (ny - n.y), sy = (nx - n.x) + (ny - n.y);
        n.x = nx; n.y = ny; n.walkT += dt * 6;
        if (n.img && n.type) {
          n.dir = sy >= 0 ? 'se' : 'ne';
          const d = this.textures.exists(`${n.type}-${n.dir}-idle`) ? n.dir : 'se';
          const key = `${n.type}-${d}-${NPC_POSES[1 + (Math.floor(n.walkT) % 4)]}`;
          if (n.img.texture.key !== key) n.img.setTexture(key);
          n.img.setFlipX(sx < 0);
        }
      } else { n.tx = n.x; n.ty = n.y; }
    }
    this.place();
    this.updateStaff(now);
    this.updateShrine();

    this.joyG.clear();
    if (this.joyId >= 0) {
      const max = 70 * this.U;
      this.joyG.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.joyBase.x, this.joyBase.y, max)
        .fillStyle(0xffffff, 0.55).fillCircle(this.joyBase.x + this.joyVec.x * max, this.joyBase.y + this.joyVec.y * max, 26 * this.U);
    }
  }

  /** Near the shrine, a button offers the Ofuda Workshop. */
  private updateShrine() {
    const near = !this.starting && !this.inWorkshop && Math.hypot(this.pos.x - this.shrinePos.x, this.pos.y - this.shrinePos.y) < 2.2;
    if (near && !this.shrineBtn) {
      const b = document.createElement('button');
      b.className = 'shrine-btn mg-panel'; b.innerHTML = '⛩ Enter the shrine · <span lang="ja">言霊工房</span> Ofuda Workshop';
      b.addEventListener('click', () => void this.enterWorkshop());
      document.body.appendChild(b); this.shrineBtn = b;
    } else if (!near && this.shrineBtn) { this.shrineBtn.remove(); this.shrineBtn = null; }
  }
  private async enterWorkshop() {
    this.inWorkshop = true; this.shrineBtn?.remove(); this.shrineBtn = null;
    this.joyId = -1; this.joyVec.set(0, 0);
    this.input.enabled = false;
    const { ofudaWorkshop } = await import('../learn/workshop');
    const { addOfuda } = await import('../learn/ofuda');
    const { recordWorkshop } = await import('../learning/session');
    const r = await ofudaWorkshop('dotonbori');
    recordWorkshop(r.evidence);
    if (!r.quit && r.made.length) addOfuda(r.made, 'dotonbori');
    this.input.enabled = true;
    this.inWorkshop = false;
  }

  private startEncounter() {
    this.starting = true;
    this.joyId = -1; this.joyVec.set(0, 0);
    getUI().banner(null);
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(this.flame.x, this.flame.y - 40, 450, 'Sine.easeInOut');
    cam.zoomTo(cam.zoom * 1.8, 650, 'Sine.easeIn');
    this.time.delayedCall(500, () => cam.flash(250, 255, 240, 220));
    this.time.delayedCall(720, () => this.scene.start('combat'));
  }
}

import * as Phaser from 'phaser';
import { paintedRoom } from '../world/paintedRooms';
import { ensureTextures } from '../world/fx';
import { settings } from '../core/settings';
import { challengerIn, wins } from '../world/challengers';
import { toWritten } from '../language/furigana';
import { lineOf } from '../world/shopTalk';
import { bossOf, foesIn, nextFoe } from '../content/yokai';
import { doorOnWall } from '../world/doors';
import { TOWN_STATION, type Route } from '../world/rail';
import { purseNow, setPurse } from '../world/purse';
import { phoneApp, phoneButton } from '../ui/railPanels';
import { keeperOf, townNow } from '../learn/ofuda';
import { hasTown, setTown, townHere } from '../core/where';
import type { TownState } from '../learn/town';
import { compassCard, travelMap } from '../ui/journey';
import { komaTag } from '../world/komaTag';
import { getUI } from '../ui/instance';
import { chime, say, stopVoice, unlockAudio } from '../audio/voice';
import { shopType, type ShopType, type ShopPoi } from '../world/interiors';

// A town built from real map data (tools/osm_town.py → public/towns/<id>.json), at true scale: one world unit is
// one metre, the protagonist is 1.75 m tall. 2:1 isometric like before. The town is far too big to build at once,
// so it is streamed in chunks around the player: ground, buildings, signs and lamps appear as you walk.
// Buildings are placeholder blocks (real footprints and heights) until the region kit art replaces them.

const T = 64;                         // screen px per metre along the diamond's width at zoom 1 (height T/2)
const HERO_M = 1.75, HERO_PX = HERO_M * T / 2;
const PLAYER_R = 0.3, SPEED = 7.0;    // metres per second at full tilt (an easy jog: the town is small now)
const CH = 24;                        // chunk size in metres
const VIEW_CHUNKS = 3;                // chunks kept around the player in each direction

interface TownFile {
  id: string; w: number; h: number; cell: Record<string, string>; grid: string[];
  buildings: { id: number; p: [number, number][]; h: number; k: string; n?: string; in?: number[]; shrine?: boolean }[];
  pois: { n: string; en?: string; k: string; x: number; y: number; door: [number, number]; shop?: string; amenity?: string; cuisine?: string }[];
  labels: { n: string; x: number; y: number }[];
  station?: [number, number, number, number];
  // towns laid out by their own tool (tools/shinsekai.py): where you may walk, which facade kit, and the things in the street
  /** a river across the front of the town: its two banks (y) and the bridge over it (x) */ river?: { y0: number; y1: number; bridge: [number, number] };
  play?: [number, number, number, number][]; kit?: string; objects?: [string, number, number, number, number][]; strings?: number[][]; lane?: [number, number, number, number]; tower?: [number, number]; spawn: [number, number]; flame: [number, number];
  shrine: { x: number; y: number; door: [number, number]; name: string; en: string; building: number } | null;
  canal?: { x0: number; x1: number; y460: number; slope: number; water: number; walk: number;
    grid?: { rw: number; rwS?: number; p1: number; p2: number; st: number; db: number; ew: number; cross: [number, number, string][]; stalls?: number[][]; lamps?: number[][]; furn?: number[][] } };
  bridges?: { n: string; x0: number; x1: number; style: 'stone' | 'wood' | 'road' }[];
  stairs?: { x0: number; x1: number; bank: number; top: 'west' | 'east' }[];
}
/** River levels: the river walk is 3.5 m below the street, the water a little lower. */
const PROM_Z = -3.5, LOWER_STEP = 0.5, WATER_Z = -4.5, DECK_T = 1.0;
const C = { out: 0, ground: 1, road: 2, walk: 3, water: 4, promenade: 5, bridge: 6, building: 7, green: 8, arcade: 9, stairs: 10 };
const WALKABLE = new Set([C.ground, C.road, C.walk, C.promenade, C.bridge, C.green, C.arcade, C.stairs]);
const RIVER = new Set([C.promenade, C.stairs, C.water]);
// night palette for the placeholder ground
const GROUND: Record<number, number> = { 0: 0x0e0b12, 1: 0x34303a, 2: 0x26242c, 3: 0x46404c, 4: 0x13203a, 5: 0x4a4250, 6: 0x6a3a34, 7: 0x3a3540, 8: 0x22382a, 9: 0x54463e };

/** Facade kits available (art/facade/kit-<name>.webp + .json), best first. */
/** Street objects of a kit's 'obj' row: name -> place in the row. `hide`: what the spirit calls it, and how high he glows. */
type Obj = { i: number; hide?: string; lift?: number };
const OBJ_NAKASU: Record<string, Obj> = { yatai: { i: 0, hide: 'food stall', lift: 1.6 }, yatai2: { i: 1, hide: 'food stall', lift: 1.6 }, willow: { i: 3, hide: 'willow tree', lift: 2.6 }, float: { i: 4, hide: 'festival float', lift: 3 }, lamp: { i: 6, hide: 'street lamp', lift: 4 }, scooter: { i: 7, hide: 'delivery scooter', lift: 0.8 } };
const OBJ_SHIN: Record<string, Obj> = { lamp: { i: 0, hide: 'street lamp', lift: 4 }, capsule: { i: 1, hide: 'capsule machine', lift: 1.4 }, bike: { i: 2, hide: 'delivery bike', lift: 0.8 }, planter: { i: 3, hide: 'flower bench', lift: 0.8 }, shogi: { i: 4, hide: 'shogi table', lift: 0.8 }, cat: { i: 5, hide: 'lucky cat', lift: 2 }, gate: { i: 6 }, cart: { i: 7, hide: 'food cart', lift: 1.4 } };
/** Shops with someone outside calling to the street, and what they call (content/shopTalk.json). */
const CALLS: Record<string, string> = { '串カツ 天馬': 'DO1', 'ラーメン 浪花屋': 'DO4' };
/** Kits that belong to one town only. */
const TOWN_KIT: Record<string, string> = { shin: 'shinsekai', fuk: 'nakasu' };
const KITS = ['shin', 'fuk', 'neon', 'trendy', 'arcade', 'avenue', 'test', 'boats', 'stalls', 'furniture', 'cars', 'entrances', 'konbini'];
/** Hanging signs stay above this height (metres), clear of doors and of people walking by. */
const SIGN_LOW = 2.9;
/** Which facade kit a spot uses: Amerikamura (west of Midōsuji, north of the canal) is the trendy kit, the rest neon. */
const KIT_ZONES: Record<string, { kit: string; x: number; y: number; r: number; maxX?: number }[]> = {
  dotonbori: [{ kit: 'trendy', x: 455, y: 200, r: 270, maxX: 668 }],
};
// one signature colour per region (Hades-style spot colour): smoke, rim light, motes, abyss glow
const MOODS: Record<string, { accent: number }> = {
  hokkaido: { accent: 0x7ad8ff },   // ice blue
  tohoku: { accent: 0x4dff8a },     // Tartarus green
  kanto: { accent: 0x2ee6e6 },      // electric cyan
  chubu: { accent: 0xa070ff },      // Fuji twilight violet
  kansai: { accent: 0xff2448 },     // neon crimson
  chugoku: { accent: 0xffb020 },    // shrine gold
  shikoku: { accent: 0x20d0b0 },    // pilgrim-sea turquoise
  kyushu: { accent: 0xff6a18 },     // volcanic ember
};
const MOOD_OF: Record<string, string> = { dotonbori: 'kansai', shinsekai: 'kansai', nakasu: 'kansai' };
type UV = { u0: number; v0: number; u1: number; v1: number };

const OW_FRAMES = ['idle', 'walk1', 'walk2', 'walk3', 'walk4'] as const;
const OW_DIRS = ['s', 'se', 'e', 'ne', 'n'] as const;
type OwDir = typeof OW_DIRS[number];
const OCTANTS: { d: OwDir; flip: boolean }[] = [
  { d: 'e', flip: false }, { d: 'se', flip: false }, { d: 's', flip: false }, { d: 'se', flip: true },
  { d: 'e', flip: true }, { d: 'ne', flip: true }, { d: 'n', flip: false }, { d: 'ne', flip: false },
];
const FALLBACK: Record<OwDir, OwDir[]> = { s: ['s', 'se'], se: ['se', 's'], e: ['e', 'se', 'ne'], ne: ['ne', 'n', 'e', 'se'], n: ['n', 'ne', 'se'] };
const NPC_POSES = ['idle', 'walk1', 'walk2', 'walk3', 'walk4'] as const;

export const iso = (x: number, y: number, z = 0) => ({ x: (x - y) * T / 2, y: (x + y) * T / 4 - z * T / 2 });
const depthOf = (x: number, y: number) => (x + y) * 100;
const hash = (n: number) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };

type Block = Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;
interface Bld { i: number; p: [number, number][]; h: number; k: string; n?: string; cx: number; cy: number; g?: Block; cut?: Block; isCut?: boolean; signs?: Phaser.GameObjects.GameObject[]; minX: number; maxX: number; minY: number; maxY: number; shrine?: boolean; box?: Phaser.Geom.Rectangle; inView?: boolean }
interface Chunk { key: string; ground: Phaser.GameObjects.Graphics; extra: Phaser.GameObjects.GameObject[]; box: Phaser.Geom.Rectangle }
interface Npc { obj: Phaser.GameObjects.Container; x: number; y: number; tx: number; ty: number; speed: number; img?: Phaser.GameObjects.Image; type?: string; walkT: number; dir: 'se' | 'ne' }

/** Where the player was, so a return from combat puts them back on the same street. */
/** Where the spirit is hiding (kept while you're in shops and menus; a new place after each fight). */
interface Hideout { town: string; x: number; y: number; what: string; low: boolean; lift: number }
let hideout: Hideout | null = null;
let lastPos: { town: string; x: number; y: number } | null = null;
/** Coming back out of a shop: stand on the street at its door. */
/** Come up at the station next time, not where you last stood. */
export function forgetPos() { lastPos = null; }
export function setReturnPos(x: number, y: number, town = townHere()) { lastPos = { town, x, y }; }
interface Door { poi: ShopPoi; type: ShopType; x: number; y: number; dx: number; dy: number; frontage: number; bi?: number }
const DOOR_COLOR: Record<ShopType, number> = { konbini: 0xbfe8ff, noodle: 0xd83a2a, teishoku: 0x2a4a8a, izakaya: 0xe86a2a, boutique: 0xe8d8b0, sweets: 0x7aa86a };

const shopKey = (p: ShopPoi) => `${p.n}|${Math.round(p.x)}|${Math.round(p.y)}`;
export class TownScene extends Phaser.Scene {
  private town = townHere();
  private U = 1;
  private grid!: Uint8Array; private W = 0; private H = 0;
  private tf!: TownFile;
  private blds: Bld[] = []; private bChunks = new Map<string, number[]>();
  private chunks = new Map<string, Chunk>();
  private player!: Phaser.GameObjects.Container; private heroImg?: Phaser.GameObjects.Image; private ghost?: Phaser.GameObjects.Image;
  private pos = { x: 0, y: 0 };
  private flame!: Phaser.GameObjects.Container; private flamePos = { x: 0, y: 0 }; private flameHome = { x: 0, y: 0 };
  private shrineDoor = { x: -999, y: -999 };
  private doors: Door[] = []; private dChunks = new Map<string, Door[]>(); private doorArmed = true;
  private npcs: Npc[] = [];
  private joyId = -1; private joyBase = new Phaser.Math.Vector2(); private joyVec = new Phaser.Math.Vector2();
  private joyG!: Phaser.GameObjects.Graphics; private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private sense?: HTMLDivElement; private senseBtn?: HTMLButtonElement; private senseGlow?: Phaser.GameObjects.Image; private senseText = ''; private starting = false; private flameBackAt = 0; private announced = false; private inWorkshop = false;
  private walkT = 0; private dir: OwDir = 's';
  private placeLabel?: HTMLDivElement; private lastPlace = '';

  constructor() { super('street'); }

  /** Shops you are standing at and have been greeted by: they greet again only once you've walked away and come back. */
  private greeted = new Set<string>(); private leftShop: { key: string; until: number } | null = null;
  private sensei?: { im: Phaser.GameObjects.Image; x: number; y: number; said: boolean };
  init(data: { town?: string; returning?: boolean; won?: boolean; fromShop?: boolean; shop?: ShopPoi }) {
    if (data.town) setTown(data.town); this.town = townHere();
    this.starting = false; this.announced = false;
    this.greeted.clear(); this.leftShop = data.shop ? { key: shopKey(data.shop), until: 0 } : null;
    this.flameBackAt = data.returning ? this.time.now + 15000 : 0;
  }

  preload() {
    this.load.json(`town-${this.town}`, `towns/${this.town}.json?v=${__BUILD__}`);
    this.load.json('npcs', `art/npc/npcs.json?v=${__BUILD__}`);
    this.load.json('buildings', `art/world/buildings.json?v=${__BUILD__}`);
    this.load.on('filecomplete-json-npcs', (_k: string, _t: string, data: Record<string, { dirs: string[]; station?: unknown }>) => {
      for (const [k, b] of Object.entries(data)) if (!b.station) for (const d of b.dirs) for (const p of NPC_POSES) {
        const key = `${k}-${d}-${p}`; if (!this.textures.exists(key)) this.load.image(key, `art/npc/${key}.webp`);
      }
    });
    if (!this.textures.exists(`station-${this.town}`)) this.load.image(`station-${this.town}`, `art/world/station-${this.town}.webp`);
    if (this.town === 'shinsekai') for (const k of ['tower', 'tower-back', 'gate-shinsekai']) if (!this.textures.exists(k)) this.load.image(k, `art/world/${k}.webp`);
    if (!this.textures.exists('shrine-workshop')) this.load.image('shrine-workshop', 'art/world/shrine-workshop.webp');
    if (!this.textures.exists('lamp-post')) this.load.image('lamp-post', 'art/world/lamp-post.webp');
    { const K = keeperOf(this.town); if (!this.textures.exists(K.img)) this.load.image(K.img, K.img); }
    for (const k of ['staff-chef-idle', 'staff-chef-greet', 'staff-chef-welcome', 'staff-clerk-idle', 'staff-clerk-bow', 'staff-clerk-invite']) if (!this.textures.exists(k)) this.load.image(k, `art/world/${k}.webp`);
    if (this.town === 'nakasu' && !this.textures.exists('gate-nakasu')) this.load.image('gate-nakasu', 'art/world/gate-nakasu.webp');
    for (const t of ['tex-paving', 'tex-water', 'tex-cobble', 'tex-granite', 'tex-planks', 'tex-bankwall', 'tex-bridgeside', 'tex-water2', 'tex-road', 'tex-slabs', 'tex-arcadefloor', 'tex-earth', 'tex-grass2']) if (!this.textures.exists(t)) this.load.image(t, `art/world/${t}.webp?v=${__BUILD__}`);
    for (const k of KITS) if ((!TOWN_KIT[k] || TOWN_KIT[k] === this.town) && !this.textures.exists(`kit-${k}`)) { this.load.image(`kit-${k}`, `art/facade/kit-${k}.webp?v=${__BUILD__}`); this.load.json(`kit-${k}`, `art/facade/kit-${k}.json?v=${__BUILD__}`); }
    for (const d of OW_DIRS) for (const f of OW_FRAMES) if (!this.textures.exists(`ow-${d}-${f}`)) this.load.image(`ow-${d}-${f}`, `art/hero/ow-${d}-${f}.webp`);
    for (const f of [...foesIn(this.town), bossOf(this.town)]) if (f && !this.textures.exists(`${f.art}-idle`)) this.load.image(`${f.art}-idle`, `art/enemy/${f.art}-idle.webp`);
    this.load.on('loaderror', () => { /* missing art falls back to placeholders */ });
  }

  /** Ground textures as power-of-two canvases so they can repeat across the street (paving, water, asphalt). */
  private groundTextures() {
    const pot = (src: string, key: string) => {
      if (this.textures.exists(key) || !this.textures.exists(src)) return;
      const img = this.textures.get(src).getSourceImage() as HTMLImageElement, c = document.createElement('canvas'); c.width = c.height = 512;
      c.getContext('2d')!.drawImage(img, 0, 0, 512, 512); this.textures.addCanvas(key, c)?.setWrap(Phaser.Textures.WrapMode.REPEAT);
    };
    pot('tex-paving', 'g-pave'); pot('tex-water', 'g-water');
    // painted canal textures (concept-board style)
    pot('tex-cobble', 'p-cobble'); pot('tex-granite', 'p-granite'); pot('tex-planks', 'p-planks'); pot('tex-bankwall', 'p-bankwall'); pot('tex-bridgeside', 'p-bridgeside'); pot('tex-water2', 'p-water');
    pot('tex-road', 'p-road'); pot('tex-slabs', 'p-slabs'); pot('tex-arcadefloor', 'p-arcade'); pot('tex-earth', 'p-earth'); pot('tex-grass2', 'p-grass');
    if (!this.textures.exists('g-grass')) {
      // night grass: dark green with painted blade strokes, seamless
      const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!;
      x.fillStyle = '#24402f'; x.fillRect(0, 0, 512, 512);
      let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 2600; i++) {
        const px = rnd() * 512, py = rnd() * 512, l = 5 + rnd() * 9, g = 90 + rnd() * 80 | 0;
        x.strokeStyle = `rgba(${g * 0.45 | 0},${g},${g * 0.6 | 0},${0.35 + rnd() * 0.4})`; x.lineWidth = 1 + rnd();
        for (const [ox, oy] of [[0, 0], [512, 0], [0, 512], [-512, 0], [0, -512]]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + (rnd() - 0.5) * 3, py + oy - l); x.stroke(); }
      }
      this.textures.addCanvas('g-grass', c)?.setWrap(Phaser.Textures.WrapMode.REPEAT);
    }
    if (!this.textures.exists('g-asphalt')) {
      // asphalt: dark speckled grain with a few hairline cracks, seamless
      const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!;
      x.fillStyle = '#5a5662'; x.fillRect(0, 0, 512, 512);
      let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 9000; i++) { const v = 70 + rnd() * 60 | 0; x.fillStyle = `rgba(${v},${v - 4},${v + 8},${0.25 + rnd() * 0.3})`; const px = rnd() * 512, py = rnd() * 512, sz = 1 + rnd() * 2.5; for (const [ox, oy] of [[0, 0], [512, 0], [0, 512], [-512, 0], [0, -512]]) x.fillRect(px + ox, py + oy, sz, sz); }
      x.strokeStyle = 'rgba(20,16,26,0.35)'; x.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) { let px = rnd() * 512, py = rnd() * 512; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (rnd() - 0.5) * 40; py += (rnd() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
      this.textures.addCanvas('g-asphalt', c)?.setWrap(Phaser.Textures.WrapMode.REPEAT);
    }
  }
  create() {
    this.groundTextures();
    this.U = Math.min(2, window.devicePixelRatio || 1);
    getUI().mode('street');
    this.input.addPointer(3);
    this.cameras.main.setBackgroundColor('#0e0b12');
    ensureTextures(this);
    this.chunks.clear(); this.npcs = []; this.doorArmed = false;   // step away from a door before it opens again
    this.loadTown();
    this.buildCanal();

    const back = lastPos && lastPos.town === this.town ? lastPos : null;
    this.pos = back ? { x: back.x, y: back.y } : this.tf.station ? { x: this.tf.station[2] + 3.2, y: (this.tf.station[1] + this.tf.station[3]) / 2 } : { x: this.tf.spawn[0], y: this.tf.spawn[1] };   // you come out of the station

    // protagonist
    const kids: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 0, HERO_PX * 0.5, HERO_PX * 0.18, 0x000000, 0.45)];
    this.dir = this.textures.exists('ow-s-idle') ? 's' : 'se';
    if (this.textures.exists(`ow-${this.dir}-idle`)) {
      this.heroImg = this.add.image(0, 1, `ow-${this.dir}-idle`).setOrigin(0.5, 0.994);
      this.heroImg.setScale(HERO_PX / (this.heroImg.height * 0.985)); kids.push(this.heroImg);
    } else kids.push(this.add.rectangle(0, -HERO_PX / 2, HERO_PX * 0.3, HERO_PX, 0xc0392b));
    this.player = this.add.container(0, 0, kids);
    // a faint silhouette drawn over everything, so the hero shows through any building in front of him
    if (this.heroImg) this.ghost = this.add.image(0, 0, this.heroImg.texture.key).setOrigin(0.5, 0.994).setScale(this.heroImg.scaleX).setTint(0xbfe0ff).setTintMode(Phaser.TintModes.FILL).setAlpha(0).setDepth(9e8);

    // the strange flame (Abura-akago)
    this.flameHome = { x: this.tf.flame[0], y: this.tf.flame[1] }; this.flamePos = { ...this.flameHome };
    const glow = this.add.image(0, -HERO_PX * 0.4, 'soft').setTint(0xff6a1a).setBlendMode(Phaser.BlendModes.ADD).setScale(HERO_PX / 70).setAlpha(0.5);
    const body = this.textures.exists('abura-idle') ? this.add.image(0, 0, 'abura-idle').setOrigin(0.5, 0.95).setScale(HERO_PX * 0.9 / 1448) : this.add.circle(0, -10, 8, 0xff7a1a);
    this.flame = this.add.container(0, 0, [glow, body]); this.flameBody = body as Phaser.GameObjects.Image;
    this.tweens.add({ targets: glow, alpha: 0.25, yoyo: true, repeat: -1, duration: 380 });
    this.flame.setVisible(false);                                       // unseen until you draw it out of its hiding place
    this.senseGlow = this.add.image(0, 0, 'soft').setTint(0xff7a2a).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);

    // passers-by: spawned around the player on walkable ground, replaced as they fall far behind
    const npcDefs = (this.cache.json.get('npcs') ?? {}) as Record<string, { station?: unknown }>;
    const types = Object.keys(npcDefs).filter(k => this.textures.exists(`${k}-se-idle`) && !npcDefs[k].station);
    for (let i = 0; i < 28; i++) {
      const type = types.length ? types[i % types.length] : undefined;
      let obj: Phaser.GameObjects.Container, img: Phaser.GameObjects.Image | undefined;
      if (type) {
        img = this.add.image(0, 1, `${type}-se-idle`).setOrigin(0.5, 0.994);
        img.setScale(HERO_PX * (0.9 + Math.random() * 0.14) / (img.height * 0.985));
        obj = this.add.container(0, 0, [this.add.ellipse(0, 0, HERO_PX * 0.42, HERO_PX * 0.15, 0x000000, 0.4), img]);
      } else obj = this.add.container(0, 0, [this.add.rectangle(0, -HERO_PX / 2, HERO_PX * 0.28, HERO_PX * 0.95, [0x5a7bb0, 0x6a9a7a, 0xb08a5a][i % 3])]);
      const n: Npc = { obj, x: 0, y: 0, tx: 0, ty: 0, speed: 1 + Math.random() * 0.5, img, type, walkT: Math.random() * 4, dir: 'se' };
      this.respawnNpc(n, true); this.npcs.push(n);
    }

    const cam = this.cameras.main;
    const a = iso(0, this.H), b = iso(this.W, 0), c = iso(this.W, this.H);
    cam.setBounds(a.x, iso(0, 0).y - 2000, b.x - a.x, c.y + 2200);
    cam.startFollow(this.player, true, 0.12, 0.12, 0, HERO_PX * 0.4);
    this.applyGrade();
    this.joyG = this.add.graphics();
    this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    // the shrine keeper waits outside the shrine and calls you in to practise
    const K = keeperOf(this.town);
    if (this.tf.shrine && this.textures.exists(K.img)) {
      const sp0 = (this.tf.shrine as { path?: number[] }).path, kx = sp0 ? sp0[0] - 1.0 : this.tf.shrine!.door[0] - 2.4, ky = sp0 ? sp0[3] + 1.0 : this.tf.shrine!.door[1] + 0.6, q = iso(kx, ky);   // beside the gate, on the pavement
      const im = this.add.image(q.x, q.y, K.img).setOrigin(0.5, 0.985).setDepth(depthOf(kx, ky));
      im.setScale(HERO_PX * 1.0 / im.height); this.sensei = { im, x: kx, y: ky, said: false };
    }
    // shops where someone plays Warlords have a shogi piece over the door
    for (const d of this.doors) { const ch = challengerIn(this.town, d.poi.n); if (ch) { const p = d.poi.painted, q = p ? iso(d.x + d.dy * 2.6, d.y - d.dx * 2.6, 3.1) : iso(d.x + d.dx * 0.9, d.y + d.dy * 0.9, 2.75); komaTag(this, q.x, q.y, HERO_PX * 0.62, !!wins()[ch.id]).setDepth(8.9e8); } }
    this.input.on('pointerdown', () => unlockAudio());
    const unlockOnce = () => unlockAudio(); window.addEventListener('touchstart', unlockOnce, { passive: true }); window.addEventListener('pointerdown', unlockOnce);
    this.events.once('shutdown', () => { window.removeEventListener('touchstart', unlockOnce); window.removeEventListener('pointerdown', unlockOnce); });
    cam.ignore(this.joyG);
    this.uiCam.ignore(this.children.list.filter(o => o !== this.joyG));
    this.events.on('addedtoscene', (o: Phaser.GameObjects.GameObject) => { if (o !== this.joyG) this.uiCam.ignore(o); });
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.layout, this); this.placeLabel?.remove(); this.placeLabel = undefined; });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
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

    this.placeLabel = document.createElement('div'); this.placeLabel.className = 'place-label'; document.body.appendChild(this.placeLabel);
    this.stream(true);
    this.place();
    this.makeStation(); this.makeSense();
    getUI().banner(this.flameBackAt ? 'The street is quiet again.' : !this.wantsSpirit() ? 'The town glows gold. All is calm.' : this.prog!.phase === 'boss' ? 'The great spirit of this town is out. Follow the compass.' : 'A spirit is hiding in something nearby. Follow the compass.');
    (window as unknown as { yomichi: unknown }).yomichi = { street: this };
    if (!hasTown() && !location.search.includes('test')) void this.openMap(true);      // a new game: begin wherever you like
  }

  // ---------- the town file ----------
  private loadTown() {
    const d = this.cache.json.get(`town-${this.town}`) as TownFile;
    this.tf = d; this.W = d.w; this.H = d.h;
    const g = new Uint8Array(d.w * d.h);
    d.grid.forEach((row, y) => {
      let x = 0;
      for (const m of row.matchAll(/([A-Z])(\d*)/g)) { const v = m[1].charCodeAt(0) - 65, n = m[2] ? +m[2] : 1; g.fill(v, y * d.w + x, y * d.w + x + n); x += n; }
    });
    this.grid = g;
    this.blds = d.buildings.map((b, i) => {
      const xs = b.p.map(p => p[0]), ys = b.p.map(p => p[1]);
      return { i, p: b.p, h: b.shrine ? b.h : Math.max(3.4, Math.round(b.h / 2 / 3.4) * 3.4), k: b.k,   // half the mapped height, in whole floors: Dōtonbori is low and close
         n: b.n, shrine: b.shrine, cx: xs.reduce((a, v) => a + v, 0) / xs.length, cy: ys.reduce((a, v) => a + v, 0) / ys.length, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    });
    this.bChunks.clear();
    for (const b of this.blds) { const k = `${Math.floor(b.cx / CH)},${Math.floor(b.cy / CH)}`; (this.bChunks.get(k) ?? this.bChunks.set(k, []).get(k)!).push(b.i); }
    if (d.shrine) this.shrineDoor = { x: d.shrine.door[0], y: d.shrine.door[1] };
    // shops you can walk into: the door is the walkable spot in front of the place, facing its building
    const home = new Map<number, number>();
    d.buildings.forEach((b, i) => (b.in ?? []).forEach(j => home.set(j, i)));
    this.doors = []; this.dChunks.clear();
    d.pois.forEach((p, j) => {
      const type = shopType(p as ShopPoi); if (!type) return;
      if (d.canal?.grid && !(p as { play?: boolean }).play) return;   // in the small Dōtonbori only the chosen street-level shops open
      const [x, y] = p.door, L = Math.hypot(p.x - x, p.y - y) || 1, b = home.has(j) ? this.blds[home.get(j)!] : null;
      const frontage = b ? Math.max(5, Math.min(16, Math.max(b.maxX - b.minX, b.maxY - b.minY))) : 8;
      const w = b && !(p as ShopPoi).painted ? doorOnWall(b.p, [x, y], type === 'konbini' ? 1.8 : 1.2) : { x, y, dx: (p.x - x) / L, dy: (p.y - y) / L };
      const door: Door = { poi: p as ShopPoi, type, ...w, frontage, bi: home.get(j) };
      this.doors.push(door);
      const k = `${Math.floor(w.x / CH)},${Math.floor(w.y / CH)}`; (this.dChunks.get(k) ?? this.dChunks.set(k, []).get(k)!).push(door);
    });
  }
  // ---------- canal set pieces: bridge decks, tourist boats, river-walk furniture ----------
  private bridgeObjs: { b: NonNullable<TownFile['bridges']>[number]; c: Phaser.GameObjects.Container; south: number }[] = [];
  private boats: { c: Phaser.GameObjects.Container; x: number; y: number; dir: number; speed: number; kind: number; painted: boolean }[] = [];
  /** Traffic on the grid's car roads: each car runs along a lane (an x-road beside the river, or a y-road across it). */
  private cars: { c: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image; ax: 'x' | 'y'; t: number; dir: number; speed: number; v: number; lo: number; hi: number; at: (t: number) => [number, number] }[] = [];
  /** A small painted car (ink outline, flat shaded faces) facing along +x/−x/+y/−y, drawn round its own centre. */
  private drawCar(g: Phaser.GameObjects.Graphics, ax: 'x' | 'y', dir: number, col: number) {
    const L = 4.3, W = 1.75, along = (a: number, b: number) => (ax === 'x' ? [a, b] : [b, a]) as [number, number];
    const shade = (c: number, k: number) => { const r = Math.min(255, ((c >> 16) & 255) * k) | 0, gg = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, (c & 255) * k) | 0; return (r << 16) | (gg << 8) | b; };
    const box = (a0: number, a1: number, b0: number, b1: number, z0: number, z1: number, c: number) => {
      const [x0, y0] = along(a0, b0), [x1, y1] = along(a1, b1), X0 = Math.min(x0, x1), X1 = Math.max(x0, x1), Y0 = Math.min(y0, y1), Y1 = Math.max(y0, y1);
      this.quad(g, [[X1, Y0, z0], [X1, Y1, z0], [X1, Y1, z1], [X1, Y0, z1]], shade(c, 0.78));   // east face
      this.quad(g, [[X0, Y1, z0], [X1, Y1, z0], [X1, Y1, z1], [X0, Y1, z1]], shade(c, 0.62));   // south face
      this.quad(g, [[X0, Y0, z1], [X1, Y0, z1], [X1, Y1, z1], [X0, Y1, z1]], shade(c, 1.08));   // roof
      const ink = (pts: number[][]) => { g.lineStyle(1.2, 0x16121a, 0.9).beginPath(); pts.forEach(([x, y, z], i) => { const q = iso(x, y, z); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }); g.strokePath(); };
      ink([[X0, Y1, z1], [X1, Y1, z1], [X1, Y0, z1], [X0, Y0, z1], [X0, Y1, z1]]); ink([[X0, Y1, z0], [X1, Y1, z0], [X1, Y0, z0]]); ink([[X1, Y1, z0], [X1, Y1, z1]]);
    };
    // wheels peeking under the body
    g.fillStyle(0x141016, 1);
    for (const a of [-L * 0.32, L * 0.32]) for (const b of [-W / 2, W / 2]) { const [x, y] = along(a, b), q = iso(x, y, 0.28); g.fillEllipse(q.x, q.y, 9, 7); }
    box(-L / 2, L / 2, -W / 2, W / 2, 0.22, 0.85, col);
    const cab0 = dir > 0 ? -L * 0.32 : -L * 0.12, cab1 = dir > 0 ? L * 0.12 : L * 0.32;
    box(cab0, cab1, -W * 0.44, W * 0.44, 0.85, 1.4, shade(col, 0.95));
    // windows on the cabin's visible sides, lights on the front (warm) or the back (red) where the camera sees them
    const glass = 0x3a4656;
    if (ax === 'x') { this.quad(g, [[cab0 + 0.15, W * 0.44, 0.92], [cab1 - 0.15, W * 0.44, 0.92], [cab1 - 0.15, W * 0.44, 1.32], [cab0 + 0.15, W * 0.44, 1.32]], glass, 0.95); }
    else { this.quad(g, [[W * 0.44, cab0 + 0.15, 0.92], [W * 0.44, cab1 - 0.15, 0.92], [W * 0.44, cab1 - 0.15, 1.32], [W * 0.44, cab0 + 0.15, 1.32]], glass, 0.95); }
    const endA = L / 2, lights = dir > 0 ? 0xffe6a8 : 0xd23a2a;   // the camera sees the +x / +y end: the front if heading that way
    for (const b of [-W * 0.32, W * 0.32]) { const [x, y] = along(endA, b), q = iso(x, y, 0.62); g.fillStyle(lights, 1).fillCircle(q.x, q.y, 2.6); }
  }
  private buildTraffic() {
    for (const c of this.cars) c.c.destroy(); this.cars = [];
    const cn = this.tf.canal, gd = cn?.grid; if (!cn || !gd) return;
    const OUT = cn.water + cn.walk, GX0 = cn.x0 - gd.ew, GX1 = cn.x1 + gd.ew, reach = gd.db + 60;
    const cols = [0xd8d2c8, 0xd8d2c8, 0x9c9ca4, 0x2c2a32, 0x2c2a32, 0x8a3a32, 0x3a4a6a, 0xc8a040];
    const rnd = (k: number) => hash(k * 131 + 7);
    const lane = (ax: 'x' | 'y', lo: number, hi: number, dir: number, at: (t: number) => [number, number], n: number, seed: number) => {
      for (let i = 0; i < n; i++) {
        // painted cars when the kit is there: mostly taxis (navy JPN-style, black 個人), then kei cars and vans.
        // The drawings head down-left (front) or up-right (back); mirroring gives the other two directions
        const fr = this.kitList('cars', 'car'), bk = this.kitList('cars', 'back');
        let g: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;
        if (fr.length >= 4 && bk.length >= 4) {
          const type = [0, 0, 0, 1, 1, 2, 3][Math.floor(rnd(seed + i) * 7)], back = (ax === 'y' && dir < 0) || (ax === 'x' && dir < 0);
          const tex = this.textures.get('kit-cars'), key = `${back ? 'carb' : 'car'}-${type}`, r = (back ? bk : fr)[type];
          if (!tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); }
          const im = this.add.image(0, 0, 'kit-cars', key).setOrigin(0.5, 0.72).setFlipX(ax === 'x').setTint(0xe0d6d4);
          // the drawings lean off the 2:1 grid (the back views by ~10°): turn them onto the street
          im.setScale(6.0 * T / 2 / im.width).setRotation(Phaser.Math.DegToRad((back ? 10 : 1.5) * (ax === 'x' ? -1 : 1))); g = im;
        } else { const gg = this.add.graphics(); this.drawCar(gg, ax, dir, cols[Math.floor(rnd(seed + i) * cols.length)]); g = gg; }
        const v = 6 + rnd(seed + i + 50) * 3;
        this.cars.push({ c: g, ax, t: lo + (hi - lo) * ((i + rnd(seed + i + 99) * 0.5) / n), dir, speed: v, v, lo, hi, at });
      }
    };
    void OUT;
    // the parallel streets: eastbound keeps to the north side of the road (Japan drives on the left)
    let seed = 1;
    for (const sg of [-1, 1]) for (const p0 of [gd.p1, gd.p2]) {
      const dc = p0 + gd.st / 2;
      const cuts = gd.cross.filter(c => c[2] === 'arcade' && false).map(c => [c[0] - c[1] / 2 - 1, c[0] + c[1] / 2 + 1]).sort((a, b) => a[0] - b[0]);
      const spans: [number, number][] = []; let from = GX0;
      for (const [a, b] of cuts) { spans.push([from, a]); from = b; } spans.push([from, GX1]);
      for (const [lo, hi] of spans) for (const dir of [1, -1]) { const off = dir > 0 ? -1.25 : 1.25; lane('x', lo, hi, dir, t => [t, this.canalY(t) + sg * dc + off], Math.max(1, Math.round((hi - lo) / 220)), seed += 10); }
    }
    // the end roads and the two big road bridges' streets run across the river: southbound keeps east
    for (const [cx, w, kind] of gd.cross) {
      if (kind !== 'end' && kind !== 'road') continue;
      const lo = this.canalY(cx) - reach, hi = this.canalY(cx) + reach, off = Math.min(3, (w - 4) / 4);
      for (const dir of [1, -1]) lane('y', lo, hi, dir, t => [cx + (dir > 0 ? off : -off), t], kind === 'end' ? 3 : 4, seed += 10);
    }
  }
  private moveTraffic(dt: number) {
    for (const car of this.cars) {
      const [x, y] = car.at(car.t);
      // slow for anyone in the lane ahead (you, or the car in front)
      let block = false;
      const ahead = (px: number, py: number, room: number) => { const da = (car.ax === 'x' ? px - x : py - y) * car.dir, dl = Math.abs(car.ax === 'x' ? py - y : px - x); return da > 0 && da < room && dl < 1.4; };
      if (ahead(this.pos.x, this.pos.y, 5) && this.playerZ() > -0.5) block = true;
      if (!block) for (const o of this.cars) if (o !== car && o.ax === car.ax && o.dir === car.dir) { const [ox, oy] = o.at(o.t); if (ahead(ox, oy, 6.5)) { block = true; break; } }
      car.speed += ((block ? 0 : car.v) - car.speed) * Math.min(1, dt * (block ? 6 : 1.5));
      car.t += car.dir * car.speed * dt;
      if (car.t > car.hi) car.t = car.lo; if (car.t < car.lo) car.t = car.hi;
      const [nx, ny] = car.at(car.t), br = this.bridgeAt(nx, ny), z = br ? this.deckZ(br, nx, ny) : 0;
      const q = iso(nx, ny, z);
      let dep = depthOf(nx, ny);
      if (br) { const o = this.bridgeObjs.find(o => o.b === br); if (o) dep = Math.max(dep, o.c.depth + 1); }
      car.c.setPosition(q.x, q.y).setDepth(dep).setAlpha(Math.min(1, (car.t - car.lo) / 6, (car.hi - car.t) / 6));   // fade at a dead end instead of popping
    }
  }
  private buildCanal() {
    this.bridgeObjs = []; this.boats = [];
    this.buildTraffic();
    const cn = this.tf.canal; if (!cn) return;
    const OUT = cn.water + cn.walk;
    if (!this.textures.exists('g-stone')) {
      // pale granite slabs in a staggered bond (bridge decks), seamless
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
      let r = 3; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
        const v = 150 + rnd() * 30 | 0, ox = (row % 2) * 64; x.fillStyle = `rgb(${v},${v - 6},${v - 14})`; x.fillRect(col * 128 + ox, row * 64, 128, 64);
        x.strokeStyle = 'rgba(40,34,40,0.55)'; x.lineWidth = 2; x.strokeRect(col * 128 + ox, row * 64, 128, 64);
      }
      for (let i = 0; i < 1500; i++) { const v = rnd() * 60 | 0; x.fillStyle = `rgba(${90 + v},${86 + v},${84 + v},0.35)`; x.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5); }
      this.textures.addCanvas('g-stone', c)?.setWrap(Phaser.Textures.WrapMode.REPEAT);
    }
    if (!this.textures.exists('g-wood')) {
      // weathered deck planks, seamless
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
      let r = 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 8; i++) { const v = 90 + rnd() * 30 | 0; x.fillStyle = `rgb(${v},${v * 0.72 | 0},${v * 0.52 | 0})`; x.fillRect(0, i * 32, 256, 32); x.fillStyle = 'rgba(20,12,8,0.6)'; x.fillRect(0, i * 32, 256, 2); }
      for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(40,24,14,${0.15 + rnd() * 0.2})`; x.fillRect(rnd() * 256, rnd() * 256, 10 + rnd() * 40, 1); }
      this.textures.addCanvas('g-wood', c)?.setWrap(Phaser.Textures.WrapMode.REPEAT);
    }
    for (const b of this.tf.bridges ?? []) {
      const c = this.add.container(0, 0);
      const m = (b.x0 + b.x1) / 2, cy = this.canalY(m);
      const look = b.style === 'wood' ? { tex: this.textures.exists('p-planks') ? 'p-planks' : 'g-wood', tile: 3, tint: 0xe8d8c8, side: 0x5a3e2c, rail: 0x6b4a32 } : b.style === 'road' ? { tex: this.textures.exists('p-slabs') ? 'p-slabs' : 'g-asphalt', tile: 4, tint: 0xd0c4bc, side: 0x4a4450, rail: 0x6a6470 } : { tex: this.textures.exists('p-granite') ? 'p-granite' : 'g-stone', tile: 4, tint: 0xe0d8d4, side: 0x6a6068, rail: 0x9a9098 };
      // the deck in strips across the canal, following the arch and the oval plan
      const N = 24, ys: number[] = [], V: number[] = [], I: number[] = [];
      for (let i = 0; i <= N; i++) ys.push(cy - OUT - 0.5 + (2 * OUT + 1) * i / N);
      const edge = (y: number, side: number) => m + side * this.bridgeHalf(b, Math.abs(y - cy));
      const zAt = (y: number) => this.deckZ(b, m, y);
      ys.forEach((y, i) => {
        for (const side of [-1, 1]) { const x = edge(y, side), q = iso(x, y, zAt(y)); V.push(q.x, q.y, x / look.tile, y / look.tile); }
        if (i) { const k = (i - 1) * 2; I.push(k, k + 1, k + 3, 0, k, k + 3, k + 2, 0); }
      });
      const deck = this.add.mesh2d(0, 0, look.tex, V, I, true).setTint(look.tint);
      const g = this.add.graphics(), r = this.add.graphics(); const FV: number[] = [], FI: number[] = [], RV: number[] = [], RI: number[] = [];
      for (let i = 1; i < ys.length; i++) {
        const ya = ys[i - 1], yb = ys[i], za = zAt(ya), zb = zAt(yb);
        // the east edge shows its thickness (the fascia); the soffit underneath shows from the river walk
        const xa = edge(ya, 1), xb = edge(yb, 1);
        if (b.style !== 'wood' && this.textures.exists('p-bridgeside')) {
          const n0 = FV.length / 4;
          for (const [px, py, pz, u, v] of [[xa, ya, za, ya / 3, 0], [xb, yb, zb, yb / 3, 0], [xb, yb, zb - DECK_T, yb / 3, 0.4], [xa, ya, za - DECK_T, ya / 3, 0.4]]) { const q = iso(px, py, pz); FV.push(q.x, q.y, u, v); }
          FI.push(n0, n0 + 1, n0 + 2, 0, n0, n0 + 2, n0 + 3, 0);
        } else this.quad(g, [[xa, ya, za], [xb, yb, zb], [xb, yb, zb - DECK_T], [xa, ya, za - DECK_T]], look.side);
        // railings on both edges, following the arch
        for (const side of [-1, 1]) {
          const pa = edge(ya, side), pb = edge(yb, side);
          const dm = Math.abs((ya + yb) / 2 - cy), bank = (ya + yb) / 2 > cy ? 1 : -1;
          const joins = (this.tf.stairs ?? []).some(t => t.bank === bank && (side > 0 ? Math.abs(t.x0 - b.x1) < 1.6 : Math.abs(t.x1 - b.x0) < 1.6));
          if (joins && dm > OUT - 3.8 && dm < OUT + 0.6) continue;   // an opening in the parapet onto the stairs
          if (b.style !== 'wood') {
            const hh = b.style === 'road' ? 0.8 : 1.0;
            if (this.textures.exists('p-bridgeside')) {
              const n0 = RV.length / 4;
              for (const [px, py, pz, u, v] of [[pa, ya, za + hh, ya / 3, 0.02], [pb, yb, zb + hh, yb / 3, 0.02], [pb, yb, zb, yb / 3, 0.3], [pa, ya, za, ya / 3, 0.3]]) { const q = iso(px, py, pz); RV.push(q.x, q.y, u, v); }
              RI.push(n0, n0 + 1, n0 + 2, 0, n0, n0 + 2, n0 + 3, 0);
            } else this.quad(r, [[pa, ya, za], [pb, yb, zb], [pb, yb, zb + hh], [pa, ya, za + hh]], look.rail, 0.95);
          }
          else { const p0 = iso(pa, ya, za), p1 = iso(pa, ya, za + 1.1); r.lineStyle(3, 0x4a3020, 1).lineBetween(p0.x, p0.y, p1.x, p1.y); }
          const t0 = iso(pa, ya, za + (b.style === 'road' ? 1.1 : 1.0)), t1 = iso(pb, yb, zb + (b.style === 'road' ? 1.1 : 1.0));
          r.lineStyle(b.style === 'wood' ? 4 : 2.5, b.style === 'wood' ? look.rail : 0x2a2024, 1).lineBetween(t0.x, t0.y, t1.x, t1.y);
          if (b.style === 'wood') { const m0 = iso(pa, ya, za + 0.55), m1 = iso(pb, yb, zb + 0.55); r.lineStyle(2.5, look.rail, 1).lineBetween(m0.x, m0.y, m1.x, m1.y); }
        }
      }
      // lamps at the four corners of the stone and wooden bridges
      if (b.style !== 'road') for (const y of [ys[0], ys[N]]) for (const side of [-1, 1]) {
        const x = edge(y, side), p0 = iso(x, y, 1.0), p1 = iso(x, y, 3.0);
        r.lineStyle(3, 0x2a2228, 1).lineBetween(p0.x, p0.y, p1.x, p1.y); r.fillStyle(0xffd08a, 1).fillCircle(p1.x, p1.y - 4, 5);
      }
      const fascia = FV.length ? [this.add.mesh2d(0, 0, 'p-bridgeside', FV, FI, true).setTint(0xd8ccc8)] : [];
      const rails = RV.length ? [this.add.mesh2d(0, 0, 'p-bridgeside', RV, RI, true).setTint(0xc8bcb8)] : [];
      // the flights behind the deck (north bank) show through it faintly, so you can always see where the stairs are
      c.add([g, ...fascia, deck, ...rails, r]);
      const yS = (_x: number) => cy + OUT + 0.5;
      this.bridgeObjs.push({ b, c, south: depthOf((b.x0 + b.x1) / 2, yS((b.x0 + b.x1) / 2)) });
    }
    // tourist boats (とんぼりリバークルーズ) going up and down the canal
    // two versions of the boat, bow east and bow west (a mirrored iso sprite would point the wrong way)
    for (const [key, west] of [['tour-boat', false], ['tour-boat-w', true]] as const) {
      if (this.textures.exists(key)) continue;
      const g = this.make.graphics({ x: 0, y: 0 }, false), L = 12, Wd = 3.2;
      const P = (x: number, y: number, z: number) => { const q = iso(west ? L - x : x, y, z); return { x: q.x + 420, y: q.y + 160 }; };
      const poly = (pts: [number, number, number][], col: number, a = 1) => { g.fillStyle(col, a).beginPath(); pts.forEach(([x, y, z], i) => { const q = P(x, y, z); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }); g.closePath().fillPath(); };
      poly([[0, Wd, 0], [L, Wd, 0], [L + 1.2, Wd / 2, 0.3], [L, 0, 0], [L, 0, 0.9], [L + 1.2, Wd / 2, 1.1], [L, Wd, 0.9], [0, Wd, 0.9]], 0x2a3a6a);
      if (west) poly([[0, 0, 0], [0, Wd, 0], [0, Wd, 0.9], [0, 0, 0.9]], 0x22305a);
      poly([[0, 0, 0.9], [L, 0, 0.9], [L + 1.2, Wd / 2, 1.1], [L, Wd, 0.9], [0, Wd, 0.9]], 0xd8d0c8);
      for (let i = 0; i < 6; i++) { const x = 1 + i * 1.8; poly([[x, Wd - 0.3, 0.9], [x + 1.2, Wd - 0.3, 0.9], [x + 1.2, Wd - 0.3, 2.1], [x, Wd - 0.3, 2.1]], 0xffd890, 0.85); }
      poly([[0.4, -0.1, 2.3], [L - 0.4, -0.1, 2.3], [L - 0.4, Wd + 0.1, 2.3], [0.4, Wd + 0.1, 2.3]], 0x1e2a4a);
      poly([[0.4, Wd + 0.1, 2.3], [L - 0.4, Wd + 0.1, 2.3], [L - 0.4, Wd + 0.1, 2.05], [0.4, Wd + 0.1, 2.05]], 0xc83a3a);
      g.generateTexture(key, 900, 420); g.destroy();
    }
    for (let i = 0; i < 2; i++) {
      const painted = this.textures.exists('kit-boats') && this.kitList('boats', 'boat').length >= 4;
      let img: Phaser.GameObjects.Image;
      if (painted) {
        const tex = this.textures.get('kit-boats'), TW = tex.source[0].width, TH = tex.source[0].height;
        this.kitList('boats', 'boat').forEach((r, k) => { if (!tex.has(`boat-${k}`)) tex.add(`boat-${k}`, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); });
        img = this.add.image(0, 0, 'kit-boats', `boat-${i * 2}`).setOrigin(0.5, 0.62);
        img.setScale((12 + 3.5) * T / 2 / img.width);   // a 12 m × 3.5 m boat spans this much of the screen
      } else img = this.add.image(0, 0, 'tour-boat').setOrigin(420 / 900, 160 / 420);
      const c = this.add.container(0, 0, [img]);
      this.boats.push({ c, x: cn.x0 + 80 + i * 400, y: 0, dir: i ? -1 : 1, speed: 1.6 + i * 0.3, kind: i, painted });
    }
  }
  /** Stair treads (granite, one per metre at its height) and their risers, as meshes: for a chunk, or for given flights. */
  private stairMesh(flights?: { x0: number; x1: number; bank: number }[], cx0 = 0, cy0 = 0): Phaser.GameObjects.GameObject[] {
    const tex = this.textures.exists('p-granite') ? 'p-granite' : '__WHITE';
    const TV: number[] = [], TI: number[] = [], SV: number[] = [], SI: number[] = [];
    const add = (V: number[], I: number[], pts: number[][]) => { const n0 = V.length / 4; for (const [px, py, pz, u, v] of pts) { const q = iso(px, py, pz); V.push(q.x, q.y, u, v); } I.push(n0, n0 + 1, n0 + 2, 0, n0, n0 + 2, n0 + 3, 0); };
    const cells: [number, number][] = [];
    if (flights) { const cn = this.tf.canal!, R = cn.water + cn.walk + 2; for (const t of flights) for (let x = Math.floor(t.x0) - 1; x <= Math.ceil(t.x1) + 1; x++) { const c = this.canalY(x + 0.5); for (let y = Math.floor(c - R); y <= Math.ceil(c + R); y++) if (Math.sign(y + 0.5 - c) === t.bank && this.cellAt(x, y) === C.stairs) cells.push([x, y]); } }
    else for (let y = cy0; y < cy0 + CH; y++) for (let x = cx0; x < cx0 + CH; x++) if (this.cellAt(x, y) === C.stairs) cells.push([x, y]);
    for (const [x, y] of cells) {
      const z = this.stairZ(x + 0.5, y + 0.5), zE = this.cellAt(x + 1, y) === C.stairs ? this.stairZ(x + 1.5, y + 0.5) : z, zW = this.cellAt(x - 1, y) === C.stairs ? this.stairZ(x - 0.5, y + 0.5) : z;
      add(TV, TI, [[x, y, z, x / 3, y / 3], [x + 1, y, z, (x + 1) / 3, y / 3], [x + 1, y + 1, z, (x + 1) / 3, (y + 1) / 3], [x, y + 1, z, x / 3, (y + 1) / 3]]);
      if (zE < z) add(SV, SI, [[x + 1, y, z, y / 3, 0], [x + 1, y + 1, z, (y + 1) / 3, 0], [x + 1, y + 1, zE, (y + 1) / 3, (z - zE) / 3], [x + 1, y, zE, y / 3, (z - zE) / 3]]);
      // the camera sees the south face of the flight's outer edge too
      if (this.cellAt(x, y + 1) === C.promenade && z > PROM_Z + 0.05) add(SV, SI, [[x, y + 1, z, x / 3, 0], [x + 1, y + 1, z, (x + 1) / 3, 0], [x + 1, y + 1, PROM_Z, (x + 1) / 3, (z - PROM_Z) / 3], [x, y + 1, PROM_Z, x / 3, (z - PROM_Z) / 3]]);
      void zW;
    }
    // steel flights like the real ones: grey treads, a ribbed metal side panel, handrails along the open side
    const out: Phaser.GameObjects.GameObject[] = [];
    // flights beside the wooden bridges are timber (planked treads, heavy wooden handrails), the rest steel
    const woodAt = (x: number) => { const bs = this.tf.bridges ?? []; if (!bs.length) return false; const b = bs.reduce((p, q) => Math.abs((q.x0 + q.x1) / 2 - x) < Math.abs((p.x0 + p.x1) / 2 - x) ? q : p); return b.style === 'wood'; };
    const wood = cells.length > 0 && woodAt(cells[0][0]) && this.textures.exists('p-planks');
    if (SI.length) out.push(this.add.mesh2d(0, 0, wood ? 'p-planks' : tex, SV, SI, true).setTint(wood ? 0x8a6a50 : 0x9a9ca4));
    if (TI.length) out.push(this.add.mesh2d(0, 0, wood ? 'p-planks' : tex, TV, TI, true).setTint(wood ? 0xe0c08a : 0xb4b4ba));
    const rg = this.add.graphics(); out.push(rg);
    const cn = this.tf.canal;
    for (const [x, y] of cells) {
      if (woodAt(x) !== wood) continue;
      const z = this.stairZ(x + 0.5, y + 0.5), inward = cn && y + 0.5 > this.canalY(x + 0.5) ? -1 : 1, ye = inward > 0 ? y + 1 : y;
      if (this.cellAt(x, y + inward) !== C.promenade) continue;   // only the side open to the river walk
      // ribs on the side panel the camera sees (north-bank flights)
      if (!wood && inward > 0 && z > PROM_Z + 0.05) for (let k = 0; k < 4; k++) { const a = iso(x + k * 0.25, ye, z), b = iso(x + k * 0.25, ye, PROM_Z); rg.lineStyle(1, 0x5a5c64, 0.7).lineBetween(a.x, a.y, b.x, b.y); }
      const zN = this.cellAt(x + 1, y) === C.stairs ? this.stairZ(x + 1.5, y + 0.5) : z;
      const a = iso(x, ye, z + 0.95), b = iso(x + 1, ye, zN + 0.95), p0 = iso(x, ye, z), p1 = iso(x, ye, z + 0.95);
      rg.lineStyle(wood ? 3.5 : 2, wood ? 0x5a4030 : 0x3a3c44, 1).lineBetween(p0.x, p0.y, p1.x, p1.y);
      rg.lineStyle(wood ? 5 : 2.5, wood ? 0x8a6a4c : 0x8a8478, 1).lineBetween(a.x, a.y, b.x, b.y);
      const m0 = iso(x, ye, z + 0.5), m1 = iso(x + 1, ye, zN + 0.5); rg.lineStyle(1, 0x6a6c74, 0.9).lineBetween(m0.x, m0.y, m1.x, m1.y);
    }
    return out;
  }
  private placeCanal() {
    const dt = Math.min(0.05, this.game.loop.delta / 1000), cn = this.tf.canal; if (!cn) return;
    const pd = depthOf(this.pos.x, this.pos.y);
    for (const o of this.bridgeObjs) {
      const onDeck = this.level === 'street' && this.bridgeAt(this.pos.x, this.pos.y) === o.b;
      const under = this.level === 'river' && this.pos.x >= o.b.x0 - 1.5 && this.pos.x <= o.b.x1 + 1.5;
      const behind = !onDeck && this.pos.y < this.canalY(this.pos.x) && this.pos.x > o.b.x0 - 10 && this.pos.x < o.b.x1 + 10 && [0, 1.5, -1.5].some(e => this.cellAt(this.pos.x + e, this.pos.y) === C.stairs || this.cellAt(this.pos.x, this.pos.y + e) === C.stairs);
      o.c.setDepth(onDeck ? pd - 1 : under ? 9.3e8 : o.south).setAlpha(under ? 0.3 : behind ? 0.45 : 1);
    }
    for (const bt of this.boats) {
      bt.x += bt.dir * bt.speed * dt;
      if (bt.x > cn.x1 - 30) bt.dir = -1; else if (bt.x < cn.x0 + 30) bt.dir = 1;
      bt.y = this.canalY(bt.x) + (bt.dir > 0 ? 3.0 : -4.5);   // two lanes: room to pass each other
      const im = bt.c.list[0] as Phaser.GameObjects.Image;
      if (bt.painted) {
        const q = iso(bt.x, bt.y + 1.6, WATER_Z);
        let dep = depthOf(bt.x + 6, bt.y + 1.6);
        for (const o of this.bridgeObjs) { const m = (o.b.x0 + o.b.x1) / 2, hw = (o.b.x1 - o.b.x0) * 0.75; if (Math.abs(bt.x - m) < hw + 9) dep = Math.min(dep, o.c.depth - 300); }
        bt.c.setPosition(q.x, q.y).setDepth(dep);
        // the white boat's sheet has its two views the other way round (its wheelhouse and headlights are the bow)
        const fr = bt.kind * 2 + ((bt.dir > 0) !== (bt.kind === 1) ? 0 : 1);
        // the painted hulls lean a little steeper than the 2:1 iso axis (measured: 30.3°, 32.5°, 33.3°, 30.0° vs 26.6°)
        im.setFrame(`boat-${fr}`).setRotation(Phaser.Math.DegToRad([-3.7, -5.9, -6.7, -8.0][fr]));
      } else {
        const q = iso(bt.x - 6, bt.y - 1.6, WATER_Z);
        bt.c.setPosition(q.x, q.y).setDepth(depthOf(bt.x + 6, bt.y + 1.6));
        im.setTexture(bt.dir > 0 ? 'tour-boat' : 'tour-boat-w');
      }
    }
  }
  // ---------- the canal: two levels (street and river walk), bridges over, stairs between ----------
  private level: 'street' | 'river' = 'street';
  private canalY(x: number) { const c = this.tf.canal!; return c.y460 + (x - 460) * c.slope; }
  /** The bridge whose deck covers (x, y), if any. */
  bridgeAt(x: number, y: number) {
    const c = this.tf.canal; if (!c || x < c.x0 || x > c.x1) return null;
    const d = Math.abs(y - this.canalY(x)); if (d > c.water + c.walk + 0.6) return null;
    return (this.tf.bridges ?? []).find(b => { const m = (b.x0 + b.x1) / 2, hw = this.bridgeHalf(b, d); return x >= m - hw && x <= m + hw; }) ?? null;
  }
  /** Half the deck width at distance d from the canal's centre line: footbridges swell in the middle (an oval plan). */
  private bridgeHalf(b: { x0: number; x1: number; style: string }, d: number) {
    const c = this.tf.canal!, hw = (b.x1 - b.x0) / 2;
    const t = Phaser.Math.Clamp(d / (c.water + c.walk * 0.4), 0, 1);   // the oval swell is over the water only: at the banks the deck is its true width, so the stairs meet it
    return hw * (1 + (b.style === 'road' ? 0.18 : 0.45) * (1 - t * t));   // road bridges swell less (they are already wide)
  }
  /** Deck height: footbridges rise from each bank to a long flat middle. */
  deckZ(b: { style: string }, x: number, y: number) {
    const c = this.tf.canal!, OUT = c.water + c.walk, d = Math.abs(y - this.canalY(x));
    const H = b.style === 'wood' ? 1.1 : b.style === 'road' ? 0.5 : 0.8, rise = OUT * 0.38;
    return H * Phaser.Math.Clamp((OUT - d) / rise, 0, 1);
  }
  /** Height of a stair cell: 0 at the top (beside the bridge), river-walk level at the bottom. */
  private stairZ(x: number, y: number) {
    const c = this.tf.canal; if (!c) return 0;
    const bank = y > this.canalY(x) ? 1 : -1;
    const s = (this.tf.stairs ?? []).find(t => t.bank === bank && x >= t.x0 - 0.5 && x <= t.x1 + 0.5);
    if (!s) return PROM_Z;
    const f = Phaser.Math.Clamp((x - s.x0) / (s.x1 - s.x0), 0, 1);
    return PROM_Z * (s.top === 'west' ? f : 1 - f);
  }
  /** Ground height of a cell, ignoring bridges. */
  /** The river walk has two tiers: the upper walk along the bank wall (where the stairs land) and a lower terrace by the water. */
  private promZ(x: number, y: number) { const c = this.tf.canal; if (!c) return PROM_Z; return Math.abs(y - this.canalY(x)) > c.water + Math.min(3, c.walk * 0.5) ? PROM_Z : PROM_Z - LOWER_STEP; }   // a 3 m boardwalk by the water, the wide upper walk behind it
  private cellZ(v: number, x: number, y: number) { return v === C.water ? WATER_Z : v === C.promenade ? this.promZ(x, y) : v === C.stairs ? this.stairZ(x, y) : 0; }
  /** Where the player may step: on the street you can cross bridges but not drop to the river; on the river walk you stay down there. */
  /** The playable part of Dōtonbori: the river walk (both levels, both banks) from just west of Ebisubashi to just past
   *  Tazaemonbashi, the pavement along the top of the river wall, and one side street (Ebisubashi-suji) north to the
   *  first cross street. Everything else is scenery you can see but not walk into. */
  static readonly AREA = { x0: 705, x1: 995, sides: [[752, 768]] as [number, number][] };   // Ebisubashi-suji, north and south
  private inPlayArea(x: number, y: number) {
    if (this.tf.play) return this.tf.play.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
    const cn = this.tf.canal, gd = cn?.grid; if (!cn || !gd) return true;
    const d = y - this.canalY(x), ad = Math.abs(d), A = TownScene.AREA;
    if (x >= A.x0 && x <= A.x1 && ad <= cn.water + cn.walk + (d > 0 ? gd.rwS ?? gd.rw : gd.rw)) return true;
    const sp = (this.tf.shrine as { path?: number[] } | null)?.path; if (sp && x >= sp[0] && x <= sp[2] && y >= sp[1] && y <= sp[3] + 0.5) return true;   // the path in through the torii
    return A.sides.some(([a, b]) => x >= a && x <= b && ad <= (d > 0 && this.tf.station ? gd.p2 + 1 : gd.p1));      // south as far as the station
  }
  private playerWalkable(x: number, y: number) {
    const v = this.cellAt(x, y);
    const px = this.pos.x, py = this.pos.y, onStairs = this.cellAt(px, py) === C.stairs, RAIL = 0.5;   // beside the top tread the pavement is open; from the second tread down a railing runs along the edge
    if (v === C.stairs) return Math.abs(this.stairZ(x, y) - this.playerZ()) < 0.8 && (onStairs || this.level === 'river' || !!this.bridgeAt(px, py) || this.stairZ(x, y) > -RAIL);
    if (onStairs && !RIVER.has(v) && !this.bridgeAt(x, y) && this.stairZ(px, py) < -RAIL) return false;
    const cn = this.tf.canal, gd = cn?.grid;
    if ((gd || this.tf.play) && (!this.inPlayArea(x, y) || this.inStation(x, y))) return false;
    if (this.level === 'street') { if (this.bridgeAt(x, y)) return true; return WALKABLE.has(v) && !RIVER.has(v); }
    return v === C.promenade;
  }
  private playerBlocked(x: number, y: number, r: number) { return !(this.playerWalkable(x - r, y - r) && this.playerWalkable(x + r, y - r) && this.playerWalkable(x - r, y + r) && this.playerWalkable(x + r, y + r)); }
  /** Take a step, unless it is blocked or would leave you somewhere you couldn't step out of again. */
  private step(x: number, y: number): boolean {
    if (this.playerBlocked(x, y, PLAYER_R)) return false;
    const ox = this.pos.x, oy = this.pos.y, ol = this.level, was = this.playerBlocked(ox, oy, PLAYER_R);
    this.pos.x = x; this.pos.y = y; this.updateLevel();
    if (!was && (this.playerBlocked(x, y, PLAYER_R) || this.playerBlocked(ox, oy, PLAYER_R))) { this.pos.x = ox; this.pos.y = oy; this.level = ol; return false; }
    return true;
  }
  private updateLevel() {
    const v = this.cellAt(this.pos.x, this.pos.y);
    if (this.level === 'street' && this.bridgeAt(this.pos.x, this.pos.y)) return;   // on a deck you stay on the deck
    if (v === C.stairs) this.level = this.stairZ(this.pos.x, this.pos.y) > PROM_Z / 2 ? 'street' : 'river';
    else if (v === C.promenade || v === C.water) { if (!(this.level === 'street' && this.bridgeAt(this.pos.x, this.pos.y))) this.level = 'river'; }
    else this.level = 'street';
  }
  /** Towns on a clean street grid: the shrine picture stands square on its lot. */
  private get gridded() { return !!(this.tf.canal?.grid || this.tf.play); }
  cellAt(x: number, y: number) { const xi = x | 0, yi = y | 0; return xi < 0 || yi < 0 || xi >= this.W || yi >= this.H ? C.out : this.grid[yi * this.W + xi]; }
  private walkable(x: number, y: number) { return WALKABLE.has(this.cellAt(x, y)); }
  private blocked(x: number, y: number, r: number) { return !(this.walkable(x - r, y - r) && this.walkable(x + r, y - r) && this.walkable(x - r, y + r) && this.walkable(x + r, y + r)); }

  // ---------- streaming ----------
  private lastChunk = '';
  private stream(force = false) {
    const cx = Math.floor(this.pos.x / CH), cy = Math.floor(this.pos.y / CH), here = `${cx},${cy}`;
    if (!force && here === this.lastChunk) return;
    this.lastChunk = here;
    const want = new Set<string>();
    for (let dy = -VIEW_CHUNKS; dy <= VIEW_CHUNKS; dy++) for (let dx = -VIEW_CHUNKS; dx <= VIEW_CHUNKS; dx++) {
      // the view is a diamond in world space: skip the far corners that are off screen anyway
      if (Math.abs(dx - dy) > VIEW_CHUNKS + 1) continue;
      const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x * CH >= this.W || y * CH >= this.H) continue;
      want.add(`${x},${y}`);
    }
    for (const [k, ch] of this.chunks) if (!want.has(k)) { ch.ground.destroy(); this.tweens.killTweensOf(ch.extra); ch.extra.forEach(o => o.destroy()); for (const i of this.bChunks.get(k) ?? []) this.dropBuilding(this.blds[i]); this.chunks.delete(k); }
    for (const k of want) if (!this.chunks.has(k)) this.buildChunk(k);
  }

  private buildChunk(key: string) {
    const [cx, cy] = key.split(',').map(Number), x0 = cx * CH, y0 = cy * CH;
    const base = -100000 + (cx + cy) * 8;
    const g = this.add.graphics().setDepth(base + 3);
    const extra: Phaser.GameObjects.GameObject[] = [];
    // ground: runs of equal cells along each row. Paving, asphalt and water are textured meshes that repeat in
    // world metres (so the pattern lines up across chunks); everything else stays a flat fill under the buildings.
    const LOOK: Record<number, { tex: string; tile: number; tint: number }> = {
      // one street surface everywhere (roads, pavements, open ground): no patchwork of dirt and paving
      [C.walk]: { tex: 'p-slabs', tile: 4, tint: 0xd0c4bc }, [C.arcade]: { tex: 'p-slabs', tile: 4, tint: 0xd0c4bc },
      [C.promenade]: { tex: 'p-cobble', tile: 3, tint: 0xd0c4bc }, [C.bridge]: { tex: 'p-slabs', tile: 4, tint: 0xd0c4bc },
      [C.road]: { tex: 'p-road', tile: 6, tint: 0xc4b8b4 },   // car streets are asphalt again (the plan's roads) [C.ground]: { tex: 'p-slabs', tile: 4, tint: 0xd0c4bc },
      [C.water]: { tex: 'p-water', tile: 15, tint: 0xffffff }, [C.green]: { tex: 'p-grass', tile: 5, tint: 0xe0d8d0 },
      // footprint cells that peek out round a building (rounding, pulled-back walls) are pavement too, never a flat grey fill
      [C.building]: { tex: 'p-slabs', tile: 4, tint: 0xd0c4bc }, [100 + C.promenade]: { tex: 'p-planks', tile: 2.5, tint: 0xd8c8b8 }, [C.out]: { tex: 'p-slabs', tile: 4, tint: 0xd0c4bc },
    };
    if (this.tf.kit === 'shin') for (const k of [C.walk, C.building, C.out]) LOOK[k] = { tex: 'p-granite', tile: 3, tint: 0xe6d8c8 };      // pale square paving, unlike Dōtonbori's slabs
    if (this.tf.kit === 'fuk') for (const k of [C.walk, C.building, C.out, C.bridge]) LOOK[k] = { tex: 'p-granite', tile: 3, tint: 0xb4a09a };      // worn dark river stone
    const meshes: Record<number, { V: number[]; I: number[] }> = {};
    for (let y = y0; y < Math.min(this.H, y0 + CH); y++) {
      let x = x0;
      while (x < Math.min(this.W, x0 + CH)) {
        const v = this.grid[y * this.W + x]; let e = x + 1;
        const low0 = v === C.promenade && this.promZ(x + 0.5, y + 0.5) < PROM_Z - 0.01;
        while (e < Math.min(this.W, x0 + CH) && this.grid[y * this.W + e] === v && (v !== C.promenade || (this.promZ(e + 0.5, y + 0.5) < PROM_Z - 0.01) === low0)) e++;
        // the river walk's lower terrace by the water is a timber boardwalk, planks running with the river
        const lower = v === C.promenade && this.promZ(x + 0.5, y + 0.5) < PROM_Z - 0.01, mk = lower ? 100 + v : v;
        const z = v === C.water ? WATER_Z : v === C.promenade ? this.promZ(x + 0.5, y + 0.5) : 0, L = LOOK[mk];
        if (v === C.stairs) { x = e; continue; }
        if (L && this.textures.exists(L.tex)) {
          const m = meshes[mk] ??= { V: [], I: [] }, n = m.V.length / 4, x1 = x - 0.03, x2 = e + 0.03, ya = y - 0.03, yb = y + 1.03;
          for (const [px, py] of [[x1, ya], [x2, ya], [x2, yb], [x1, yb]]) { const p = iso(px, py, z); if (lower) m.V.push(p.x, p.y, py / L.tile, px / L.tile); else m.V.push(p.x, p.y, px / L.tile, py / L.tile); }   // boardwalk planks run across the walk
          m.I.push(n, n + 1, n + 2, 0, n, n + 2, n + 3, 0);
        } else this.quad(g, [[x - 0.03, y - 0.03, z], [e + 0.03, y - 0.03, z], [e + 0.03, y + 1.03, z], [x - 0.03, y + 1.03, z]], GROUND[v] ?? 0x333333);
        x = e;
      }
    }
    for (const [k, m] of Object.entries(meshes)) {
      const L = LOOK[+k], mesh = this.add.mesh2d(0, 0, L.tex, m.V, m.I, true).setDepth(base + (+k === C.water ? 0 : +k === C.promenade || +k === 100 + C.promenade ? 1 : 3)).setTint(L.tint);
      extra.push(mesh);
      if (+k === C.water) {
        // flowing water: a second, offset copy of the surface fades in and out, so the ripples seem to move
        const V2 = m.V.slice(); for (let i = 2; i < V2.length; i += 4) { V2[i] += 0.37; V2[i + 1] += 0.21; }
        const over = this.add.mesh2d(0, 0, L.tex, V2, m.I, true).setDepth(base + 0.5).setTint(0x9ab8e8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.12);
        this.tweens.add({ targets: over, alpha: { from: 0.04, to: 0.22 }, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        extra.push(over);
      }
    }
    // paving joints on walkways and the arcade (every 2 m), and lane marks on wide roads
    g.lineStyle(1, 0x000000, 0.18);
    for (let y = y0; y < y0 + CH; y += 2) for (let x = x0; x < x0 + CH; x += 2) {
      const v = this.cellAt(x, y);
      if (false && (v === C.walk || v === C.arcade || v === C.promenade)) {
        const z = v === C.promenade ? PROM_Z : 0, a = iso(x, y, z), b = iso(x + 2, y, z), c = iso(x, y + 2, z);
        g.lineBetween(a.x, a.y, b.x, b.y); g.lineBetween(a.x, a.y, c.x, c.y);
      }
    }
    // bank walls where the street drops to the river walk and the water (stone, with a coping line on top)
    const walls = this.add.graphics().setDepth(base + 2); extra.push(walls);
    const WV: number[] = [], WI: number[] = [], painted = this.textures.exists('p-bankwall');
    const wallQuad = (ax: number, ay: number, bx: number, by: number, zt: number, zb: number, along0: number, along1: number, col: number) => {
      if (!painted) { this.quad(walls, [[ax, ay, zt], [bx, by, zt], [bx, by, zb], [ax, ay, zb]], col); return; }
      const n0 = WV.length / 4;
      for (const [px, py, pz, u] of [[ax, ay, zt, along0], [bx, by, zt, along1], [bx, by, zb, along1], [ax, ay, zb, along0]]) { const q = iso(px, py, pz); WV.push(q.x, q.y, u / 3, -pz / 3); }
      WI.push(n0, n0 + 1, n0 + 2, 0, n0, n0 + 2, n0 + 3, 0);
    };
    for (let y = y0; y < y0 + CH; y++) for (let x = x0; x < x0 + CH; x++) {
      const v = this.cellAt(x, y), n = this.cellAt(x, y - 1), w = this.cellAt(x - 1, y);
      const zv = this.cellZ(v, x + 0.5, y + 0.5), zn = this.cellZ(n, x + 0.5, y - 0.5), zw = this.cellZ(w, x - 0.5, y + 0.5);
      // a building standing right at the bank still needs the bank wall under it, down to the river walk
      if (zv < zn - 0.05 && (n !== C.building || RIVER.has(v))) {
        wallQuad(x, y, x + 1, y, zn, zv, x, x + 1, v === C.stairs || n === C.stairs ? 0x4a4248 : 0x3a3440);
        const a = iso(x, y, zn), b = iso(x + 1, y, zn); walls.lineStyle(1.5, 0x1e1418, 1).lineBetween(a.x, a.y, b.x, b.y);
      }
      if (zv < zw - 0.05 && (w !== C.building || RIVER.has(v))) wallQuad(x, y, x, y + 1, zw, zv, y, y + 1, 0x2e2934);
    }
    if (WV.length) extra.push(this.add.mesh2d(0, 0, 'p-bankwall', WV, WI, true).setDepth(base + 1.9).setTint(0xc8bcb8));
    // stairs: each metre its own tread at its height, with the riser facing the camera
    for (const o of this.stairMesh(undefined, x0, y0)) { (o as Phaser.GameObjects.Mesh2D).setDepth(base + 2.2); extra.push(o); }
    // railings: along the water's edge on the river walk, and along the top of the bank on the street
    {
      const rl = this.add.graphics().setDepth(base + 2.4); extra.push(rl);
      const post = (x: number, y: number, z: number, h: number) => { const a = iso(x, y, z), b = iso(x, y, z + h); rl.lineStyle(2, 0x2a2228, 1).lineBetween(a.x, a.y, b.x, b.y); };
      for (let y = y0; y < y0 + CH; y++) for (let x = x0; x < x0 + CH; x++) {
        const v = this.cellAt(x, y);
        for (const dy of [-1, 1]) {
          const nb = this.cellAt(x, y + dy), ey = dy === 1 ? y + 1 : y;
          let z = NaN;
          if (v === C.promenade && nb === C.water) z = this.promZ(x + 0.5, y + 0.5);
          else if (!RIVER.has(v) && v !== C.building && nb === C.promenade && !this.bridgeAt(x + 0.5, ey)) z = 0;
          else if (!RIVER.has(v) && v !== C.building && nb === C.stairs && !this.bridgeAt(x + 0.5, ey) && this.stairZ(x + 0.5, y + dy + 0.5) < -0.5) z = 0;   // and beside the stairs, below the top tread
          if (isNaN(z)) continue;
          if (z === 0 && dy === 1) {   // the bank in front of you: an iron railing standing on the edge, over the paving and over whoever is behind it
            const r = this.add.graphics().setDepth(depthOf(x + 0.5, ey) + 0.2); extra.push(r);
            for (const [h, wd, col] of [[1.05, 4, 0x1e181e], [1.09, 1.4, 0xa89a94], [0.6, 2, 0x2a2228], [0.18, 2, 0x2a2228]] as const) { const p = iso(x, ey, h), q = iso(x + 1, ey, h); r.lineStyle(wd, col, 1).lineBetween(p.x, p.y, q.x, q.y); }
            for (const [dx, wd] of [[0, x % 2 ? 1.5 : 4], [0.5, 1.5]] as const) { const p = iso(x + dx, ey, 0), q = iso(x + dx, ey, 1.05); r.lineStyle(wd, 0x2a2228, 1).lineBetween(p.x, p.y, q.x, q.y); }
            continue;
          }
          const a = iso(x, ey, z + 1.0), b = iso(x + 1, ey, z + 1.0);
          rl.lineStyle(2.5, 0x1e181e, 1).lineBetween(a.x, a.y, b.x, b.y);
          rl.lineStyle(1, 0x8a7e88, 0.9).lineBetween(a.x, a.y - 1, b.x, b.y - 1);
          if (x % 2 === 0) post(x, ey, z, 1.0);
        }
        // the end roads' pavement where the canal stops under it: a railing across the end so nobody falls in
        for (const dx of [-1, 1]) {
          const nb = this.cellAt(x + dx, y), ex = dx === 1 ? x + 1 : x;
          if (RIVER.has(v) || v === C.building || (nb !== C.promenade && nb !== C.water)) continue;
          const a = iso(ex, y, 1.0), b = iso(ex, y + 1, 1.0);
          rl.lineStyle(2.5, 0x1e181e, 1).lineBetween(a.x, a.y, b.x, b.y);
          rl.lineStyle(1, 0x8a7e88, 0.9).lineBetween(a.x, a.y - 1, b.x, b.y - 1);
          if (y % 2 === 0) post(ex, y, 0, 1.0);
        }
      }
    }
    // bridge railings: a stone parapet along every bridge edge that faces the water, with lamp posts now and then
    {
      const rail = this.add.graphics().setDepth(-99000); extra.push(rail);
      for (let y = y0; y < y0 + CH; y++) for (let x = x0; x < x0 + CH; x++) {
        if (this.cellAt(x, y) !== C.bridge) continue;
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          const edge = (cx: number, cy: number) => this.cellAt(cx, cy) === C.bridge && [C.water, C.promenade].includes(this.cellAt(cx + dx, cy + dy));
          if (!edge(x, y)) continue;
          // how long is the straight run of this edge? (along x for north/south edges, along y for east/west)
          const sx = dy !== 0 ? 1 : 0, sy = dx !== 0 ? 1 : 0; let run = 1;
          for (let k = 1; k < 4 && edge(x + sx * k, y + sy * k); k++) run++;
          for (let k = 1; k < 4 && edge(x - sx * k, y - sy * k); k++) run++;
          if (run < 4) continue;
          const ax = dx === 1 ? x + 1 : x, ay = dy === 1 ? y + 1 : y, bx = dy !== 0 ? ax + 1 : ax, by = dx !== 0 ? ay + 1 : ay;
          this.quad(rail, [[ax, ay, 0], [bx, by, 0], [bx, by, 0.9], [ax, ay, 0.9]], 0x6a5e64, 1);
          const t0 = iso(ax, ay, 0.9), t1 = iso(bx, by, 0.9); rail.lineStyle(2, 0x9a8c90, 1).lineBetween(t0.x, t0.y, t1.x, t1.y);
        }
      }
    }
    // lanterns along the river walk
    if (this.textures.exists('lamp-post')) for (let y = y0; y < y0 + CH; y += 3) for (let x = x0; x < x0 + CH; x += 3) {
      if (this.cellAt(x, y) !== C.promenade || (hash(x * 7919 + y) > 0.12)) continue;
      if ((this.tf.bridges ?? []).some(b => x > b.x0 - 4 && x < b.x1 + 4)) continue;   // nothing under a bridge (it showed through the deck)
      const p = iso(x + 0.5, y + 0.5, PROM_Z);
      const img = this.add.image(p.x, p.y, 'lamp-post').setOrigin(0.5, 0.985).setDepth(depthOf(x + 0.5, y + 0.5));
      img.setScale(HERO_PX * 1.9 / img.height);
      const glow = this.add.image(p.x, p.y - HERO_PX * 1.6, 'soft').setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD).setScale(HERO_PX / 60).setAlpha(0.5).setDepth(depthOf(x + 0.5, y + 0.5) + 1);   // its own depth: a bridge in front hides it
      extra.push(img, glow);
    }
    // covered shopping streets: a faint glass roof with steel ribs overhead, lanterns and banners hanging, gates at the ends
    if (this.cache.json.get('kit-arcade')) {
      const glass = this.add.graphics().setDepth(9.2e8); extra.push(glass);
      const canopy = this.kitList('arcade', 'canopy'), hang = this.kitList('arcade', 'hang'), tex = this.textures.get('kit-arcade');
      const frame = (kind: string, k: number, r: UV) => { const key = `${kind}-${k}`; if (!tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); } return key; };
      for (let y = y0; y < Math.min(this.H, y0 + CH); y++) {
        let x = x0;
        while (x < Math.min(this.W, x0 + CH)) {
          if (this.grid[y * this.W + x] !== C.arcade) { x++; continue; }
          let e = x + 1; while (e < Math.min(this.W, x0 + CH) && this.grid[y * this.W + e] === C.arcade) e++;
          if (!this.tf.canal?.grid) { this.quad(glass, [[x, y, 7], [e, y, 7], [e, y + 1, 7], [x, y + 1, 7]], 0xd8ecff, 0.06); if (y % 3 === 0) { const a = iso(x, y, 7), b = iso(e, y, 7); glass.lineStyle(1.5, 0xe8e4f0, 0.22).lineBetween(a.x, a.y, b.x, b.y); } }
          x = e;
        }
      }
      // (hanging decorations and entrance gates are off until they hang from a visible roof frame / span the street)
      void canopy; void hang; void frame;
    }
    // the Shinsaibashi-suji arcade on the grid: an arched glass roof on steel ribs between the shopfronts, red lanterns
    // hanging under it and warm pools of light on the floor, so it reads as indoors-but-outdoors
    for (const [cx, w, kind] of this.tf.canal?.grid?.cross ?? []) {
      if (kind !== 'arcade' || cx + w / 2 < x0 || cx - w / 2 > x0 + CH) continue;
      const xa = cx - w / 2, xb = cx + w / 2, arch = (t: number) => 6.2 + 1.0 * Math.sin(Math.PI * t);   // t across the street 0..1
      for (let ys = Math.floor(y0 / 3) * 3; ys < y0 + CH; ys += 3) {
        // the roof starts level with the first shopfronts (not out over the riverside pavement)
        const dR = Math.abs(ys + 1.5 - this.canalY(cx)), gdR = this.tf.canal!.grid!;
        const dNear = Math.min(Math.abs(ys - this.canalY(cx)), Math.abs(ys + 3 - this.canalY(cx)));
        if (dNear < this.tf.canal!.water + this.tf.canal!.walk + (ys > this.canalY(cx) ? gdR.rwS ?? gdR.rw : gdR.rw) - 0.01 || dR < 0) continue;
        if (this.cellAt(cx, ys) === C.road || this.cellAt(cx, ys + 3) === C.road || this.cellAt(cx, ys + 1.5) === C.road) continue;   // open over a crossing street
        if (![0, -5, 5].some(o => this.cellAt(cx - w / 2 + 1, ys + 1.5 + o) === C.arcade || this.cellAt(cx, ys + 1.5 + o) === C.arcade)) continue;
        const seg = this.add.graphics().setDepth(depthOf(xb, ys + 3) + 1); extra.push(seg);
        const rec = { g: seg, xa, xb, ys }; this.arcRoof.add(rec); seg.once('destroy', () => this.arcRoof.delete(rec));
        // glass between this rib and the next
        for (let k = 0; k < 6; k++) {
          const t0 = k / 6, t1 = (k + 1) / 6, xA = xa + w * t0, xB = xa + w * t1;
          this.quad(seg, [[xA, ys, arch(t0)], [xB, ys, arch(t1)], [xB, ys + 3, arch(t1)], [xA, ys + 3, arch(t0)]], k % 2 ? 0xc8c0b4 : 0xbcb4a8, 0.62);   // frosted panels: it reads as indoors
        }
        // the rib (a steel arch across the street), the eaves along both shopfronts, and a post every other rib
        seg.lineStyle(2, 0x2a2430, 0.85).beginPath();
        for (let k = 0; k <= 12; k++) { const q = iso(xa + w * k / 12, ys, arch(k / 12)); if (k) seg.lineTo(q.x, q.y); else seg.moveTo(q.x, q.y); }
        seg.strokePath();
        for (const xe of [xa, xb]) { const a = iso(xe, ys, 6.2), b = iso(xe, ys + 3, 6.2); seg.lineStyle(2.5, 0x2a2430, 0.9).lineBetween(a.x, a.y, b.x, b.y); }
        const ridge0 = iso(cx, ys, 7.2), ridge1 = iso(cx, ys + 3, 7.2); seg.lineStyle(1.5, 0x3a3440, 0.7).lineBetween(ridge0.x, ridge0.y, ridge1.x, ridge1.y);
        if (ys % 6 === 0) for (const xe of [xa + 0.3, xb - 0.3]) { const a = iso(xe, ys, 0), b = iso(xe, ys, 6.2); seg.lineStyle(2, 0x2a2430, 0.8).lineBetween(a.x, a.y, b.x, b.y); }
      }
    }
    // yatai and stands along the arcade: a counter under a striped or noren awning, a lit sign, things for sale
    const STALL = [
      { sign: 'たこ焼き', a: 0xc8382c, b: 0xf0e6d6, goods: 0xd89a4a, look: 0 }, { sign: '焼きそば', a: 0x2a4a7a, b: 0xf0e6d6, goods: 0x8a5a2a, look: 1 },
      { sign: 'クレープ', a: 0xd86a8a, b: 0xf6eee6, goods: 0xf0d8a8, look: 2 }, { sign: 'お土産', a: 0x3a6a4a, b: 0xe8dcc4, goods: 0xc8a050, look: 1 },
      { sign: 'からあげ', a: 0xd8902a, b: 0xf0e6d6, goods: 0xc87a3a, look: 0 }, { sign: 'わたあめ', a: 0x7a5aa8, b: 0xf6eef6, goods: 0xf6c8e0, look: 2 },
      { sign: 'かき氷', a: 0x3a7ab8, b: 0xeef4f8, goods: 0xd8ecf8, look: 0 }, { sign: '焼き鳥', a: 0x5a2a22, b: 0xe8d8c0, goods: 0x8a4a2a, look: 1 },
      { sign: 'ラムネ', a: 0x2a8a8a, b: 0xe8f4f0, goods: 0x8ad8e8, look: 2 }, { sign: '金魚すくい', a: 0xc84a3a, b: 0xf0e8dc, goods: 0x4a8ac8, look: 0 },
      { sign: 'お面', a: 0x8a6a2a, b: 0xf0e4c8, goods: 0xe8d8c0, look: 1 }, { sign: 'みたらし団子', a: 0x6a4a2a, b: 0xf0e0c4, goods: 0xb87a3a, look: 1 },
      { sign: 'たい焼き', a: 0x2a5a3a, b: 0xf0e6d6, goods: 0xc8883a, look: 0 }, { sign: 'フルーツ飴', a: 0xd83a5a, b: 0xf8eef0, goods: 0xe84a4a, look: 2 },
      { sign: '扇子', a: 0x3a3a6a, b: 0xe8e0d0, goods: 0xd8c8a8, look: 1 }, { sign: '豚まん', a: 0xc8a050, b: 0xf6eee0, goods: 0xf0e8d8, look: 0 },
    ];
    STALL.push(
      { sign: 'たこ焼き', a: 0xb8302a, b: 0xf0e6d6, goods: 0xc88a3a, look: 1 }, { sign: 'お好み焼き', a: 0x8a3a22, b: 0xf0e2c8, goods: 0x9a6a3a, look: 0 },
      { sign: '串カツ', a: 0x2a2a3a, b: 0xe8dcc4, goods: 0xc8903a, look: 1 }, { sign: '牛串', a: 0x6a1e1e, b: 0xf0e0c8, goods: 0x8a3a2a, look: 0 },
      { sign: '海老串', a: 0xd85a2a, b: 0xf6ece0, goods: 0xe8803a, look: 0 }, { sign: 'お好み焼き', a: 0x3a5a3a, b: 0xf0e6d6, goods: 0x9a6a3a, look: 1 },
      { sign: '串カツ', a: 0x8a2a2a, b: 0xf0e6d6, goods: 0xc8903a, look: 0 }, { sign: 'たこ焼き', a: 0xd8902a, b: 0xf6eee0, goods: 0xc88a3a, look: 0 });
    // most stands sell Dōtonbori food (takoyaki, okonomiyaki, kushikatsu, skewers); sweets and souvenirs now and then
    const pickStall = (k: number) => STALL[(hash(k * 7919 + 13) < 0.72 ? 16 + (k % 8) : k % 16)];
    for (const [sx, sy, sd, sw, kind, face] of this.tf.canal?.grid?.stalls ?? []) {
      if (sx < x0 || sx >= x0 + CH || sy < y0 || sy >= y0 + CH) continue;
      const st = pickStall(Math.round(kind * 131 + sx * 7 + sy * 3));
      // painted stalls (concept-board style) when the kit is loaded: which drawing goes with which food
      const SPR: Record<string, number> = { 'たこ焼き': 0, 'お好み焼き': 1, '串カツ': 2, '牛串': 3, '海老串': 4, '焼き鳥': 5, 'からあげ': 4, '豚まん': 1, 'たい焼き': 6, 'クレープ': 6, 'わたあめ': 6, 'かき氷': 6, 'フルーツ飴': 6, 'ラムネ': 6, 'みたらし団子': 5, 'お土産': 7, 'お面': 7, '扇子': 7, '金魚すくい': 7 };
      const kitS = this.kitList('stalls', 'stall');
      if (kitS.length >= 8) {
        // west row faces east (the front drawing, mirrored); east row faces west, away from the camera (the back drawing, mirrored)
        // drawings made for each facing, so signs always read the right way round: counter facing +x (west row) uses the
        // 'right' sheet as drawn; facing −x (east row) uses 'left-back' if present, else the back view mirrored
        const backs = this.kitList('stalls', 'back'), rights = this.kitList('stalls', 'right'), lbacks = this.kitList('stalls', 'leftback');
        const set = face > 0 ? (rights.length >= 8 ? 'right' : 'stall') : 'stall';   // east side: the front drawing as painted, facing down the street toward you
        const flip = face > 0 && set === 'stall'; void backs; void lbacks;
        const k = SPR[st.sign] ?? 0, tex = this.textures.get('kit-stalls'), key = `st-${set}-${k}`, r = this.kitList('stalls', set)[k];
        if (!tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); }
        const c = iso(sx + sd / 2, sy + sw / 2, 0), img = this.add.image(c.x, c.y, 'kit-stalls', key).setOrigin(0.5, 0.86).setDepth(depthOf(sx + sd / 2, sy + sw / 2));
        img.setScale((sd + sw) * 0.85 * T / 2 / 495).setFlipX(flip).setTint(0xe8dcd8); extra.push(img);   // one scale for every sheet (their crops differ in width)
        const sp = iso(sx + sd / 2, sy + sw / 2, 3.6);
        extra.push(this.add.text(sp.x, sp.y, st.sign, { fontFamily: '"Noto Serif JP", "Hiragino Mincho ProN", serif', fontSize: '13px', color: '#fff4dc', backgroundColor: '#2a2026cc', padding: { x: 3, y: 1 } }).setOrigin(0.5, 1).setDepth(depthOf(sx + sd / 2, sy + sw / 2) + 1));
        continue;
      }
      const g = this.add.graphics().setDepth(depthOf(sx + sd, sy + sw) + 1); extra.push(g);
      const X0 = sx, X1 = sx + sd, Y0 = sy, Y1 = sy + sw, fx = face > 0 ? X1 : X0;   // the counter faces the middle of the arcade
      const box = (a0: number, a1: number, b0: number, b1: number, z0: number, z1: number, c: number, k = 1) => {
        this.quad(g, [[a1, b0, z0], [a1, b1, z0], [a1, b1, z1], [a1, b0, z1]], ((((c >> 16) & 255) * 0.8 * k) << 16) | ((((c >> 8) & 255) * 0.8 * k) << 8) | ((c & 255) * 0.8 * k));
        this.quad(g, [[a0, b1, z0], [a1, b1, z0], [a1, b1, z1], [a0, b1, z1]], ((((c >> 16) & 255) * 0.65 * k) << 16) | ((((c >> 8) & 255) * 0.65 * k) << 8) | ((c & 255) * 0.65 * k));
        this.quad(g, [[a0, b0, z1], [a1, b0, z1], [a1, b1, z1], [a0, b1, z1]], c);
      };
      box(X0, X1, Y0, Y1, 0, 1.0, 0x6a4a34);                                         // the wooden counter body
      const gx = face > 0 ? X1 - 0.5 : X0 + 0.05;
      box(gx, gx + 0.45, Y0 + 0.2, Y1 - 0.2, 1.0, 1.25, st.goods);                    // goods on the counter
      for (const px of [X0 + 0.1, X1 - 0.15]) for (const py of [Y0 + 0.1, Y1 - 0.15]) { const a = iso(px, py, 1.0), b = iso(px, py, 2.4); g.lineStyle(2, 0x2a2026, 1).lineBetween(a.x, a.y, b.x, b.y); }
      // three looks: a striped awning, a plain awning with a noren curtain hanging from it, or a big parasol over a cart
      const zHi = 2.6, zLo = 2.2, n = 6, back = face > 0 ? X0 - 0.1 : X1 + 0.1, front = face > 0 ? X1 + 0.5 : X0 - 0.5;
      if (st.look === 2) {
        const c = iso((X0 + X1) / 2, (Y0 + Y1) / 2, 2.7), r = Math.max(sw, sd) * 0.75 * T / 2;
        const pole = iso((X0 + X1) / 2, (Y0 + Y1) / 2, 1.0); g.lineStyle(2, 0x2a2026, 1).lineBetween(pole.x, pole.y, c.x, c.y);
        for (let i = 0; i < 8; i++) { const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2; g.fillStyle(i % 2 ? st.a : st.b, 1).fillTriangle(c.x, c.y - 10, c.x + Math.cos(a0) * r, c.y + Math.sin(a0) * r * 0.5, c.x + Math.cos(a1) * r, c.y + Math.sin(a1) * r * 0.5); }
      } else for (let i = 0; i < n; i++) {
        const ya = Y0 - 0.2 + (sw + 0.4) * i / n, yb = Y0 - 0.2 + (sw + 0.4) * (i + 1) / n;
        this.quad(g, [[back, ya, zHi], [front, ya, zLo], [front, yb, zLo], [back, yb, zHi]], st.look === 1 ? (i % 2 ? st.a : ((((st.a >> 16) & 255) * 0.85) << 16) | ((((st.a >> 8) & 255) * 0.85) << 8) | ((st.a & 255) * 0.85)) : i % 2 ? st.a : st.b);
        if (st.look === 1) this.quad(g, [[front, ya + 0.04, zLo], [front, yb - 0.04, zLo], [front, yb - 0.04, zLo - 0.55], [front, ya + 0.04, zLo - 0.55]], st.b, 0.95);   // noren strips
      }
      const ink = iso(face > 0 ? X1 + 0.5 : X0 - 0.5, Y1 + 0.2, zLo), ink2 = iso(face > 0 ? X1 + 0.5 : X0 - 0.5, Y0 - 0.2, zLo); g.lineStyle(1.5, 0x1e161c, 0.9).lineBetween(ink.x, ink.y, ink2.x, ink2.y);
      // the sign board above, and a paper lantern
      const sp = iso(fx, (Y0 + Y1) / 2, 3.1);
      const t = this.add.text(sp.x, sp.y, st.sign, { fontFamily: '"Noto Serif JP", "Hiragino Mincho ProN", serif', fontSize: '15px', color: '#fff4dc', backgroundColor: '#' + st.a.toString(16).padStart(6, '0'), padding: { x: 4, y: 2 } }).setOrigin(0.5, 1).setDepth(depthOf(sx + sd, sy + sw) + 2);
      extra.push(t);
      const lp = iso(fx, Y0 - 0.1, 2.0); g.fillStyle(0xd8402a, 1).fillEllipse(lp.x, lp.y, 10, 14); g.fillStyle(0xffd28a, 0.4).fillEllipse(lp.x, lp.y, 6, 9);
    }
    // four-globe street lights down the middle of the pedestrian streets, each with a round stone bench at its foot
    const furnKit = this.kitList('furniture', 'prop'), furnFrame = (k: number) => {
      const tex = this.textures.get('kit-furniture'), key = `furn-${k}`, r = furnKit[k];
      if (!tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); }
      return key;
    };
    // painted bikes, vending machines and menu boards along the pedestrian streets (mirrored on the west side to face the street)
    if (furnKit.length >= 5) for (const [fx, fy, k, side] of this.tf.canal?.grid?.furn ?? []) {
      if (fx < x0 || fx >= x0 + CH || fy < y0 || fy >= y0 + CH) continue;
      const p = iso(fx, fy, 0), img = this.add.image(p.x, p.y, 'kit-furniture', furnFrame(k)).setOrigin(0.5, 0.92).setDepth(depthOf(fx, fy));
      img.setScale([0, 0, 2.6, 1.2, 1.0][k] * T / img.width).setFlipX(side < 0).setTint(0xe8dcd8); extra.push(img);
    }
    for (const [lx, ly] of this.tf.canal?.grid?.lamps ?? []) {
      if (lx < x0 || lx >= x0 + CH || ly < y0 || ly >= y0 + CH) continue;
      if (furnKit.length >= 1) {
        const p = iso(lx, ly, 0), img = this.add.image(p.x, p.y, 'kit-furniture', furnFrame(0)).setOrigin(0.5, 0.9).setDepth(depthOf(lx + 0.9, ly + 0.9));
        img.setScale(2.3 * T / img.width).setTint(0xe8dcd8); extra.push(img); continue;
      }
      const g = this.add.graphics().setDepth(depthOf(lx + 0.9, ly + 0.9)); extra.push(g);
      const b0 = iso(lx, ly, 0), b1 = iso(lx, ly, 0.45), R = 0.95 * T / 2;
      g.fillStyle(0x8a8480, 1).fillEllipse(b0.x, b0.y, R * 2, R); g.fillStyle(0x6a6460, 1).fillRect(b0.x - R, b1.y, R * 2, b0.y - b1.y);
      g.fillStyle(0xb8b2aa, 1).fillEllipse(b1.x, b1.y, R * 2, R); g.lineStyle(1.2, 0x1e1a1c, 0.8).strokeEllipse(b1.x, b1.y, R * 2, R);
      g.fillStyle(0x5a5654, 1).fillEllipse(b1.x, b1.y, R * 0.7, R * 0.35);
      const top = iso(lx, ly, 4.6); g.lineStyle(4, 0x2e2826, 1).lineBetween(b1.x, b1.y, top.x, top.y);
      for (const [ox, oy] of [[0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) {
        const arm = iso(lx + ox, ly + oy, 4.15), gl = iso(lx + ox, ly + oy, 4.4);
        g.lineStyle(2, 0x2e2826, 1).lineBetween(top.x, top.y - 4, arm.x, arm.y);
        g.fillStyle(0xfff0d0, 0.25).fillCircle(gl.x, gl.y, 13); g.fillStyle(0xfff4e0, 1).fillCircle(gl.x, gl.y, 6.5); g.lineStyle(1, 0x5a5048, 0.9).strokeCircle(gl.x, gl.y, 6.5);
      }
      const cap = iso(lx, ly, 4.85); g.fillStyle(0xfff4e0, 1).fillCircle(cap.x, cap.y, 6); g.lineStyle(1, 0x5a5048, 0.9).strokeCircle(cap.x, cap.y, 6);
    }
    // Midōsuji: a line of ginkgo trees down each pavement (dressed for the real season), lamps, benches and flower beds
    const av = this.town === 'dotonbori' && !this.tf.canal?.grid ? this.kitList('avenue', 'prop') : [];   // (Midōsuji is the covered arcade now: stalls, not trees)
    if (av.length >= 10) {
      const mon = new Date().getMonth(), tree = mon === 11 || mon <= 1 ? 2 : mon >= 8 && mon <= 10 ? 0 : 1;   // winter lights / autumn gold / summer green
      const tex = this.textures.get('kit-avenue');
      const frame = (k: number) => { const key = `avprop-${k}`, r = av[k]; if (!tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); } return key; };
      for (let y = y0; y < y0 + CH; y++) for (let x = x0; x < x0 + CH; x++) {
        const v = this.cellAt(x, y); if (v !== C.walk) continue;
        const d = Math.abs(x - (673 - y * 0.02)); if (d < 10 || d > 15) continue;
        const slot = y % 8; let k = -1;
        if (slot === 0 && hash(x + y * 3) < 0.9) k = tree;
        else if (slot === 4 && hash(x * 5 + y) < 0.35) k = [4, 5, 9, 8, 4][Math.floor(hash(x + y * 11) * 5)];
        if (k < 0) continue;
        const prev = this.cellAt(x - 1, y); if (prev === C.walk) { const pd = Math.abs(x - 1 - (673 - y * 0.02)); if (pd >= 10 && pd <= 15) continue; }   // one per row
        const p = iso(x + 0.5, y + 0.5, 0), img = this.add.image(p.x, p.y, 'kit-avenue', frame(k)).setOrigin(0.5, 0.92).setDepth(depthOf(x + 0.5, y + 0.5));
        img.setScale([3.2, 3.2, 3.2, 2.0, 1.2, 1.8, 3, 3, 2.2, 2.4][k] * T / img.width).setTint(0xc8bcd8);
        if (k > 2) img.setFlipX(true);   // benches and flower beds lie along the avenue (it runs north–south), not across it
        extra.push(img);
      }
    }
    // river walk furniture: trees, big wooden sitting steps and flower pots, against the bank wall
    const cn = this.tf.canal;
    if (cn) {
      const OUT = cn.water + cn.walk, av = this.kitList('avenue', 'prop'), tex = this.textures.get('kit-avenue');
      const fr = (k: number) => { const key = `avprop-${k}`, r = av[k]; if (r && !tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); } return key; };
      const mon = new Date().getMonth(), tree = mon === 11 || mon <= 1 ? 2 : mon >= 8 && mon <= 10 ? 0 : 1;
      const wood = this.add.graphics(); extra.push(wood);
      for (let x = Math.max(x0, Math.ceil(cn.x0)); x < Math.min(x0 + CH, cn.x1); x++) {
        if (this.bridgeAt(x + 0.5, this.canalY(x)) || x % 6 !== 0) continue;
        for (const bank of [-1, 1]) {
          const yy = this.canalY(x + 0.5) + bank * (OUT - 1.1), y = Math.floor(yy);
          if (y < y0 || y >= y0 + CH || this.cellAt(x, y) !== C.promenade) continue;
          const kind = Math.floor(hash(x * 17 + bank * 5) * 4);   // tree, steps, pots, nothing
          if (kind === 0 && av.length >= 3) {
            const p = iso(x + 0.5, yy, PROM_Z), img = this.add.image(p.x, p.y, 'kit-avenue', fr(tree)).setOrigin(0.5, 0.92).setDepth(depthOf(x + 0.5, yy));
            img.setScale(2.6 * T / img.width).setTint(0xc8bcd8); extra.push(img);
          } else if (kind === 1 && false) {
            // two tiers of thick timber blocks to sit on
            const box = (bx: number, by: number, w: number, d: number, h: number, z0: number) => {
              this.quad(wood, [[bx, by + d, z0], [bx + w, by + d, z0], [bx + w, by + d, z0 + h], [bx, by + d, z0 + h]], 0x5a3e2a);
              this.quad(wood, [[bx + w, by, z0], [bx + w, by + d, z0], [bx + w, by + d, z0 + h], [bx + w, by, z0 + h]], 0x4a3222);
              this.quad(wood, [[bx, by, z0 + h], [bx + w, by, z0 + h], [bx + w, by + d, z0 + h], [bx, by + d, z0 + h]], 0x8a6448);
            };
            const by = bank > 0 ? yy - 0.2 : yy - 0.9;
            wood.setDepth(depthOf(x + 3, yy + 0.6));
            box(x, by, 3.2, 1.1, 0.45, PROM_Z); box(x, bank > 0 ? by + 0.55 : by, 3.2, 0.55, 0.45, PROM_Z + 0.45);
          } else if (kind === 2 && av.length >= 10) {
            const p = iso(x + 0.5, yy, PROM_Z), img = this.add.image(p.x, p.y, 'kit-avenue', fr(9)).setOrigin(0.5, 0.92).setDepth(depthOf(x + 0.5, yy));
            img.setScale(2.0 * T / img.width).setTint(0xc8bcd8); extra.push(img);
          }
        }
      }
    }
    // river reflections: neon, windows and lamps on the banks become shimmering vertical streaks on the water
    {
      const pal = [0xff4f7a, 0xffd34a, 0x4fd8ff, 0xff8a3a, 0xa07aff, 0xffb347, 0xfff0c8];
      for (let y = y0; y < y0 + CH; y += 2) for (let x = x0; x < x0 + CH; x += 2) {
        if (this.cellAt(x, y) !== C.water) continue;
        // something lit nearby: a building or a lamp-lit promenade within a few metres
        let near = 0;
        for (const [dx, dy] of [[0, -1], [-1, 0], [0, 1], [1, 0]]) for (let k = 1; k <= 6; k++) { const v = this.cellAt(x + dx * k, y + dy * k); if (v === C.building || v === C.promenade) { near = Math.max(near, 7 - k); break; } if (v !== C.water) break; }
        if (!near || hash(x * 733 + y * 97) > 0.45) continue;
        const c = pal[Math.floor(hash(x * 31 + y * 7) * pal.length)], p = iso(x + 0.5, y + 0.5, WATER_Z);
        const img = this.add.image(p.x, p.y, 'soft').setOrigin(0.5, 0.15).setTint(c).setBlendMode(Phaser.BlendModes.ADD).setDepth(-99980)
          .setScale(HERO_PX / 260 * (0.6 + hash(x + y) * 0.6), HERO_PX / 80 * (0.7 + hash(x * 3 + y) * 0.6)).setAlpha(0.2 + near * 0.04);
        // shimmer: the streak breathes and sways a little, each at its own pace
        this.tweens.add({ targets: img, alpha: { from: img.alpha * 0.45, to: img.alpha }, x: { from: p.x - 2, to: p.x + 2 }, duration: 900 + hash(x * 13 + y) * 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: hash(x + y * 5) * 1000 });
        extra.push(img);
      }
    }
    // road paint on the grid: zebra crossings at every junction, 止まれ + stop line where a side street meets a bigger one
    const gd = this.tf.canal?.grid;
    if (gd) {
      const cn = this.tf.canal!, OUT = cn.water + cn.walk, paint = this.add.graphics().setDepth(base + 3.4), TVt: number[] = [], TIt: number[] = [];
      extra.push(paint);
      const inChunk = (x: number, y: number) => x >= x0 && x < x0 + CH && y >= y0 && y < y0 + CH;
      const P = (x: number, d: number, sg: number) => [x, this.canalY(x) + sg * d] as [number, number];
      const zebraAcrossY = (cx: number, w: number, d0: number, d1: number, sg: number) => {   // stripes across a street that runs along y
        for (let x = cx - w / 2 + 0.3; x < cx + w / 2 - 0.3; x += 1.0) {
          const a = P(x, d0, sg), b2 = P(x + 0.5, d0, sg), c = P(x + 0.5, d1, sg), d = P(x, d1, sg);
          if (inChunk(a[0], a[1])) this.quad(paint, [[...a, 0], [...b2, 0], [...c, 0], [...d, 0]] as any, 0xe8e0d4, 0.85);
        }
      };
      const zebraAcrossX = (x0z: number, x1z: number, dc: number, w: number, sg: number) => {   // stripes across a street that runs along x
        for (let dd = dc - w / 2 + 0.3; dd < dc + w / 2 - 0.3; dd += 1.0) {
          const a = P(x0z, dd, sg), b2 = P(x1z, dd, sg), c = P(x1z, dd + 0.5, sg), d = P(x0z, dd + 0.5, sg);
          if (inChunk(a[0], a[1])) this.quad(paint, [[...a, 0], [...b2, 0], [...c, 0], [...d, 0]] as any, 0xe8e0d4, 0.85);
        }
      };
      const tomare = (cx: number, d: number, sg: number, dir: number, roadW: number) => {   // dir: +1 = travelling away from the river
        const [px, py] = P(cx, d, sg); if (!inChunk(px, py)) return;
        const fy = sg * dir, L = 3.4, W = Math.min(2.0, roadW * 0.45), rx = -fy, n0 = TVt.length / 4;
        const lx = cx + (fy > 0 ? 1 : -1) * roadW / 4;   // in the left-hand lane (Japan drives on the left: southbound keeps east)
        for (const [kf, kr, u, v] of [[1, -1, 0, 0], [1, 1, 1, 0], [-1, 1, 1, 1], [-1, -1, 0, 1]]) { const q = iso(lx + rx * W / 2 * kr, py + fy * L / 2 * kf); TVt.push(q.x, q.y, u, v); }
        TIt.push(n0, n0 + 1, n0 + 2, 0, n0, n0 + 2, n0 + 3, 0);
        const sl = py + fy * (L / 2 + 0.8); this.quad(paint, [[cx - roadW / 2, sl, 0], [cx + roadW / 2, sl, 0], [cx + roadW / 2, sl + 0.4, 0], [cx - roadW / 2, sl + 0.4, 0]] as any, 0xe8e0d4, 0.85);
      };
      if (!this.textures.exists('tomare')) {
        const c = document.createElement('canvas'); c.width = 128; c.height = 512; const q = c.getContext('2d')!;
        q.fillStyle = 'rgba(236,228,214,0.92)'; q.font = 'bold 150px "Noto Serif JP", "Hiragino Mincho ProN", serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
        ['止', 'ま', 'れ'].forEach((ch, i) => { q.save(); q.translate(64, 90 + i * 165); q.scale(0.8, 1.15); q.fillText(ch, 0, 0); q.restore(); });
        q.globalCompositeOperation = 'destination-out'; let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 260; i++) { q.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.6})`; q.fillRect(rnd() * 128, rnd() * 512, 2 + rnd() * 5, 1 + rnd() * 3); }
        this.textures.addCanvas('tomare', c);
      }
      for (const sg of [-1, 1]) {
        for (const [cx, w, kind] of gd.cross) {
          if (kind === 'lane') continue;
          if (kind === 'arcade') continue;   // indoors: no cars cross the arcade, so no crossings in it
          const roadW = kind === 'foot' || kind === 'arcade' || kind === 'ped' ? (w < 7 ? 5 : w - 3) : w - 4;
          const zebraAcrossY0 = zebraAcrossY; const zebraAcrossYk = kind === 'ped' ? (() => {}) as typeof zebraAcrossY : zebraAcrossY0;
          for (const p0 of [gd.p1, gd.p2]) {
            // crossings over the side street just outside the junction, and over the parallel street beside it
            zebraAcrossYk(cx, roadW, p0 - 3.4, p0 - 0.4, sg); zebraAcrossYk(cx, roadW, p0 + gd.st + 0.4, p0 + gd.st + 3.4, sg);
            const outer = kind === 'end' ? (cx < cn.x0 ? -1 : 1) : 0;   // past an end road there is no street to cross to
            if (outer !== -1) zebraAcrossX(cx - w / 2 - 3.4, cx - w / 2 - 0.4, p0 + gd.st / 2, gd.st - 3, sg);
            if (outer !== 1) zebraAcrossX(cx + w / 2 + 0.4, cx + w / 2 + 3.4, p0 + gd.st / 2, gd.st - 3, sg);
            // side streets (the footbridge streets) stop for the parallel streets
            // (stop line 1 m before the crossing, 止まれ another metre back: nothing overlaps)
            if (kind === 'foot') { if (p0 !== gd.p1) tomare(cx, p0 - 3.4 - 1.0 - 0.4 - 0.8 - 1.7, sg, 1, roadW); tomare(cx, p0 + gd.st + 3.4 + 1.0 + 0.4 + 0.8 + 1.7, sg, -1, roadW); }
          }
          // the end roads: a crossing where the riverside pavement meets them
          if (kind === 'end') zebraAcrossY(cx, w - 4, OUT + 0.4, OUT + gd.rw - 0.4, sg);
        }
      }
      if (TIt.length) extra.push(this.add.mesh2d(0, 0, 'tomare', TVt, TIt, true).setDepth(base + 3.4).setTint(0xf0e8dc));
    }
    // street props of the zone's kit (bikes, gacha machines, vending machines, racks…) on pavements beside buildings
    for (let y = y0; y < y0 + CH; y += 2) for (let x = x0; x < x0 + CH; x += 2) {
      const v = this.cellAt(x, y); if (v !== C.walk && v !== C.ground && v !== C.arcade) continue;
      const kit = v === C.arcade && this.cache.json.get('kit-arcade') ? 'arcade' : this.kitAt(x, y), props = this.kitList(kit, 'prop'); if (kit === 'avenue' || !props.length || hash(x * 3571 + y * 17) > 0.09) continue;
      // only against a wall the camera can see: the building is north (wall faces +y) or west (wall faces +x) of the cell
      const wallN = this.cellAt(x, y - 1) === C.building;
      if (this.doors.some(d => Math.hypot(d.x - x - 0.5, d.y - y - 0.5) < 4)) continue;   // nothing parked in front of a shop you can enter
      if (!wallN) continue;   // painted props face down-left: they only sit flat against walls running along x (a side wall would leave them sideways, half in the wall)
      if (this.cellAt(x, y + 1) === C.building || this.cellAt(x + 1, y) === C.building) continue;   // a narrow gap: no room
      const k = Math.floor(hash(x * 131 + y * 7) * props.length), r = props[k], key = `prop-${k}`, tex = this.textures.get(`kit-${kit}`);
      if (!tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); }
      // back to the wall: the prop sits half its depth out from the cell edge; the art faces down-left (+y), so a prop
      // against a west wall (facing +x, down-right) is mirrored
      const facesY = true, px = x + 0.5, py = y + 0.5;   // half a metre out from the wall
      const p = iso(px, py, 0), img = this.add.image(p.x, p.y, `kit-${kit}`, key).setOrigin(0.5, 0.9).setDepth(depthOf(px, py)).setFlipX(!facesY);
      const metres = (kit === 'neon' ? [1.4, 1.6, 1.4, 1.0, 2.0] : kit === 'arcade' ? [1.8, 1.2, 1.2, 0.9, 0.8] : [2.0, 1.4, 1.1, 1.1, 1.0, 1.5, 1.2, 1.7, 0.9, 1.6])[k] ?? 1.2;   // footprint width of each prop
      img.setScale(metres * T / img.width).setTint(0xc8bcd8);
      extra.push(img);
    }
    // doorways of the shops you can enter, drawn in the shop's wall: a lit doorway with noren hanging in it, or for a
    // konbini glass sliding doors (they open as you walk up) under a lit brand band; staff stand beside the door
    for (const dr of this.dChunks.get(key) ?? []) {
      if (dr.poi.painted) {      // its front already has its own door: just warm light spilling onto the street, so you see it is open
        const q = iso(dr.x - dr.dx * 0.6, dr.y - dr.dy * 0.6), gl = this.add.image(q.x, q.y, 'soft').setTint(0xffc878).setBlendMode(Phaser.BlendModes.ADD).setDepth(base + 4); gl.setScale(T * 3 / gl.width, T * 1.5 / gl.height).setAlpha(0.75);
        this.tweens.add({ targets: gl, alpha: 0.42, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); extra.push(gl, ...this.openSign(dr)); continue;
      }
      const g = this.add.graphics(); extra.push(g);
      const rec = { dr, g, open: 0, staff: undefined as Phaser.GameObjects.Image | undefined, sx: 0, sy: 0, step: -1, until: 0, bubble: undefined as Phaser.GameObjects.Text | undefined };
      this.doorArt.add(rec); g.once('destroy', () => { this.doorArt.delete(rec); rec.staff?.destroy(); rec.bubble?.destroy(); (rec as { gl?: Phaser.GameObjects.GameObject[] }).gl?.forEach(o => o.destroy()); });
      const ents = this.kitList('entrances', 'door');
      if (dr.type !== 'konbini' && ents.length >= 6) {
        // the painted entrance, laid into the plane of the wall (2.1 m wide, 2.55 m tall)
        const k = dr.type === 'izakaya' ? 1 : dr.type === 'sweets' ? 2 : dr.type === 'teishoku' ? 3 : dr.type === 'boutique' ? 5 : /うどん/.test(dr.poi.n) ? 4 : 0, r = ents[k];
        const wx = dr.x + dr.dx * 1.0, wy = dr.y + dr.dy * 1.0, ax = -dr.dy, ay = dr.dx, W = 1.05, Hh = 2.55, V: number[] = [];
        for (const [t, z, u, v] of [[-W, 0, r.u0, r.v1], [W, 0, r.u1, r.v1], [W, Hh, r.u1, r.v0], [-W, Hh, r.u0, r.v0]]) { const q = iso(wx + ax * t, wy + ay * t, z); V.push(q.x, q.y, u, v); }
        const m = this.add.mesh2d(0, 0, 'kit-entrances', V, [0, 1, 2, 0, 0, 2, 3, 0], true).setTint(0xe8dcd8);
        extra.push(m); (rec as { m?: Phaser.GameObjects.GameObject }).m = m;
      } else if (dr.type === 'konbini' && this.kitList('konbini', 'frame').length >= 3 && this.kitList('konbini', 'glass').length >= 1) {
        // painted konbini front (lit shop, coloured band, windows) 3.4 m wide, with painted glass panels sliding in the doorway
        const n = dr.poi.n + (dr.poi.brand ?? ''), k = /セブン|7-ELEVEN/i.test(n) ? 0 : /ローソン|LAWSON/i.test(n) ? 1 : 2, r = this.kitList('konbini', 'frame')[k];
        const wx = dr.x + dr.dx * 1.0, wy = dr.y + dr.dy * 1.0, ax = -dr.dy, ay = dr.dx, W = 1.7, Hh = 3.58, V: number[] = [];
        for (const [t, z, u, v] of [[-W, 0, r.u0, r.v1], [W, 0, r.u1, r.v1], [W, Hh, r.u1, r.v0], [-W, Hh, r.u0, r.v0]]) { const q = iso(wx + ax * t, wy + ay * t, z - 0.02 * 0); V.push(q.x, q.y, u, v); }
        const m = this.add.mesh2d(0, 0, 'kit-konbini', V, [0, 1, 2, 0, 0, 2, 3, 0], true).setTint(0xe8dcd8);
        extra.push(m); (rec as { m?: Phaser.GameObjects.GameObject }).m = m;
        this.drawKonbiniGlass(rec);
      } else this.drawDoor(rec);
      // only the places that really send someone out to call you in have staff at the door; the rest have a lit "open" sign
      const calls = CALLS[dr.poi.n]; if (!calls) { if (dr.type !== 'konbini') extra.push(...this.openSign(dr)); continue; }
      const chef = dr.type === 'noodle' || dr.type === 'teishoku' || dr.type === 'izakaya', idle = chef ? 'staff-chef-idle' : 'staff-clerk-idle';
      if (this.textures.exists(idle)) {
        const ax = -dr.dy, ay = dr.dx;   // along the wall
        rec.sx = dr.x + ax * 1.5 - dr.dx * 0.2; rec.sy = dr.y + ay * 1.5 - dr.dy * 0.2;
        const q = iso(rec.sx, rec.sy), im = this.add.image(q.x, q.y, idle).setOrigin(0.5, 0.994).setDepth(depthOf(rec.sx, rec.sy));
        im.setScale(HERO_PX * 0.95 / (im.height * 0.985)); rec.staff = im;
      }
    }
    this.streetThings(x0, y0, extra); this.riverThings(x0, y0, extra);
    // street-name signs
    for (const l of this.tf.labels) if (l.x >= x0 && l.x < x0 + CH && l.y >= y0 && l.y < y0 + CH) {
      const p = iso(l.x, l.y, 4.2);
      extra.push(this.add.text(p.x, p.y, l.n, { fontFamily: '"Noto Serif JP", serif', fontSize: `${Math.round(HERO_PX * 0.42)}px`, color: '#f6eedc', backgroundColor: '#1d3a5acc', padding: { x: 6, y: 3 } }).setOrigin(0.5, 1).setDepth(depthOf(l.x, l.y) + 50));
    }
    const c0 = iso(x0, y0 + CH), c1 = iso(x0 + CH, y0), top = iso(x0, y0, 60), bot = iso(x0 + CH, y0 + CH);
    this.chunks.set(key, { key, ground: g, extra, box: new Phaser.Geom.Rectangle(c0.x, top.y, c1.x - c0.x, bot.y - top.y) });
    for (const i of this.bChunks.get(key) ?? []) this.makeBuilding(this.blds[i]);
  }

  /** Lamps, carts, benches, lantern strings and the tower of a town laid out by its own tool. */
  private streetThings(x0: number, y0: number, extra: Phaser.GameObjects.GameObject[]) {
    const inC = (x: number, y: number) => x >= x0 && x < x0 + CH && y >= y0 && y < y0 + CH, kit = this.tf.kit, list = kit ? this.kitList(kit, 'obj') : [];
    for (const [k, x, y, w, flip] of this.tf.objects ?? []) {
      const o = this.objs()[k], r = o && list[o.i]; if (!r || !inC(x, y)) continue;
      const tex = this.textures.get(`kit-${kit}`), key = `obj-${o.i}`; if (!tex.has(key)) { const TW = tex.source[0].width, TH = tex.source[0].height; tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH); }
      const p = iso(x, y), im = this.add.image(p.x, p.y, `kit-${kit}`, key).setOrigin(0.5, k === 'gate' ? 0.98 : k === 'lamp' ? 0.97 : 0.86).setDepth(depthOf(x, y) + (k === 'gate' ? 0.6 : 0)).setFlipX(!!flip); im.setScale(w * T / (k === 'lamp' ? 1.2 : 2 ** 0.5) / im.width * (k === 'gate' ? 1.1 : 1)).setTint(0xf0e6e2); extra.push(im);
      if (k.startsWith('yatai')) { const gl = this.add.image(p.x, p.y - 1.1 * T / 2, 'soft').setTint(0xffa850).setBlendMode(Phaser.BlendModes.ADD).setScale(HERO_PX / 26).setAlpha(0.34).setDepth(depthOf(x, y) + 1); this.tweens.add({ targets: gl, alpha: 0.24, duration: 1500 + hash(x) * 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); extra.push(gl); }
      if (k === 'lamp' || k === 'cart') { const gl = this.add.image(p.x, p.y - (k === 'lamp' ? 4 : 1.6) * T / 2, 'soft').setTint(0xffc46a).setBlendMode(Phaser.BlendModes.ADD).setScale(HERO_PX / (k === 'lamp' ? 34 : 46)).setAlpha(0.32).setDepth(depthOf(x, y) + 1); extra.push(gl); }
    }
    // paper lanterns strung across the street, red and cream by turns, swaying a little
    for (const [xa, y, xb, yb = y, zb = 5.6] of this.tf.strings ?? []) {      // (a slanted street's lanterns end at another y)
      if (!inC(xa, y)) continue;
      const z = (t: number) => 5.6 + (zb - 5.6) * t - (zb < 5 ? 0.6 : 1.1) * 4 * t * (1 - t), at = (t: number) => iso(xa + (xb - xa) * t, y + (yb - y) * t, z(t)), g = this.add.graphics().setDepth(depthOf((xa + xb) / 2 + 6, (y + yb) / 2 + 6)); g.lineStyle(1.5, 0x1a1418, 0.9).beginPath();
      for (let i = 0; i <= 16; i++) { const p = at(i / 16); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); } g.strokePath();
      for (let i = 1; i < 10; i++) { const p = at(i / 10), red = i % 2, cy = p.y + 12; g.fillStyle(red ? 0xff6a4a : 0xffd890, 0.16).fillCircle(p.x, cy, 17); g.fillStyle(red ? 0xd8392c : 0xf6e2b8, 1).fillEllipse(p.x, cy, 15, 19); g.fillStyle(red ? 0xff8a5a : 0xfff6dc, 0.75).fillEllipse(p.x, cy, 8, 13); g.fillStyle(0x2a1c1a, 1).fillRect(p.x - 4, cy - 11, 8, 2.5).fillRect(p.x - 4, cy + 8.5, 8, 2.5); }
      this.tweens.add({ targets: g, y: 1.6, duration: 1700 + hash(y * 3 + xa) * 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); extra.push(g);
    }
    // the covered lane: a painted gate across its mouth, turned to face the main street, and an arched glass roof behind it
    const ln = this.tf.lane;
    if (ln) {
      const [xa, ya, xb, yb] = ln, w = yb - ya, arch = (t: number) => 5.1 + 1.25 * Math.sin(Math.PI * t), fuk = this.tf.kit === 'fuk', beam = fuk ? 0x3a2c30 : 0x1f5a55, rib = fuk ? 0x2c2230 : 0x24504c, glass = fuk ? [0x4a4458, 0x5c5068, 0x7a6478, 0xa88a86, 0xb8988a, 0x8a7080, 0x64566c, 0x4c465c] : [0x5f7f7c, 0x6f9490, 0x86aaa2, 0xb3c4ae, 0xc9c8a4, 0xa3b8a4, 0x7b9f98, 0x628480];
      for (let xs = Math.floor(x0 / 3) * 3; xs < x0 + CH; xs += 3) {
        if (xs < x0 || !(ya >= y0 && ya < y0 + CH) || xs + 3 <= xa || xs >= xb) continue;
        const l = Math.max(xa, xs), r = Math.min(xb - 0.25, xs + 3), g = this.add.graphics().setDepth(depthOf(r, yb) + 0.8), N = 8, c = 0xf6d9a0; extra.push(g);
        for (let k = 0; k < N; k++) { const t0 = k / N, t1 = (k + 1) / N; this.quad(g, [[l, ya + w * t0, arch(t0)], [r, ya + w * t0, arch(t0)], [r, ya + w * t1, arch(t1)], [l, ya + w * t1, arch(t1)]], glass[k], 0.94); }
        g.lineStyle(1.5, rib, 0.9); for (let k = 1; k < N; k++) { const a = iso(l, ya + w * k / N, arch(k / N)), b = iso(r, ya + w * k / N, arch(k / N)); g.lineBetween(a.x, a.y, b.x, b.y); }
        for (const x of [l, (l + r) / 2]) { g.lineStyle(x === l ? 4 : 1.5, beam, 1).beginPath(); for (let k = 0; k <= 14; k++) { const q = iso(x, ya + w * k / 14, arch(k / 14)); if (k) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); } g.strokePath(); }
        // the near eave: a teal beam with warm bulbs, on posts, with the lit lane showing under it
        this.quad(g, [[l, yb, 5.1], [r, yb, 5.1], [r, yb, 4.6], [l, yb, 4.6]], beam, 1); this.quad(g, [[l, yb, 4.6], [r, yb, 4.6], [r, yb, 3.4], [l, yb, 3.4]], c, 0.22);
        const p0 = iso(l, yb, 4.6), p1 = iso(l, yb, 3.4); g.lineStyle(4, beam, 1).lineBetween(p0.x, p0.y, p1.x, p1.y);
        for (let k = 0; k < 4; k++) { const q = iso(l + (r - l) * (k + 0.5) / 4, yb, 4.85); g.fillStyle(0xffd27a, 0.3).fillCircle(q.x, q.y, 6); g.fillStyle(0xfff0c0, 1).fillCircle(q.x, q.y, 2.6); }
        this.laneRoof.add(g); g.once('destroy', () => this.laneRoof.delete(g));
      }
      if (inC(xb, ya) && this.textures.exists(`gate-${this.town}`)) {
        const im = this.textures.get(`gate-${this.town}`).getSourceImage(), over = 0.45, W = w + over * 2, H = W * im.height / im.width;
        for (const [x, tint] of [[xb - 0.45, 0x4a4650], [xb - 0.3, 0x5a5660], [xb - 0.15, 0x6a666e], [xb, 0xf4ece6]]) {      // a few dark copies behind give it thickness
          const a = iso(x, yb + over, H), b = iso(x, ya - over, H), c = iso(x, ya - over), d = iso(x, yb + over);
          extra.push(this.add.mesh2d(0, 0, `gate-${this.town}`, [a.x, a.y, 0, 0, b.x, b.y, 1, 0, c.x, c.y, 1, 1, d.x, d.y, 0, 1], [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(depthOf(xb, ya) + 0.9 + x * 0.0001).setTint(tint));
        }
      }
    }
    const tw = this.tf.tower;
    if (tw && inC(tw[0], tw[1]) && this.textures.exists('tower')) {
      const p = iso(tw[0], tw[1]), back = this.add.image(p.x, p.y, 'tower-back').setOrigin(0.5021, 0.9664).setDepth(depthOf(tw[0] - 2.6, tw[1] - 2.6)), im = this.add.image(p.x, p.y, 'tower').setOrigin(0.5021, 0.9664).setDepth(depthOf(tw[0] + 0.5, tw[1] + 0.5));
      const glow = this.add.image(p.x, p.y - 1240, 'soft').setTint(0xffc878).setBlendMode(Phaser.BlendModes.ADD).setScale(5.2, 3).setAlpha(0.3).setDepth(im.depth + 1); this.tweens.add({ targets: glow, alpha: 0.18, duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.towerArt = im; im.once('destroy', () => { this.towerArt = undefined; }); extra.push(back, im, glow);
    }
  }
  private waterDepth(x0: number, y0: number) { return -100000 + (Math.floor(x0 / CH) + Math.floor(y0 / CH)) * 8; }
  private objs() { return this.tf.kit === 'fuk' ? OBJ_NAKASU : OBJ_SHIN; }
  /** The river in front of the town: its stone wall, the railing you lean on, the neon broken up in the water, and the bridge. */
  private riverThings(x0: number, y0: number, extra: Phaser.GameObjects.GameObject[]) {
    const rv = this.tf.river; if (!rv) return; const X1 = Math.min(this.W, x0 + CH), [b0, b1] = rv.bridge, here = (y: number) => y >= y0 && y < y0 + CH;
    const tex = (key: string, q: number[][], uv: number[], depth: number, tint: number) => { const V = q.flatMap(([x, y, z], i) => { const p = iso(x, y, z); return [p.x, p.y, uv[i * 2], uv[i * 2 + 1]]; }); const m = this.add.mesh2d(0, 0, key, V, [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(depth).setTint(tint); extra.push(m); return m; };
    const rail = (xa: number, xb: number, y: number) => {
      const g = this.add.graphics().setDepth(depthOf((xa + xb) / 2, y) + 0.4), L = (x: number, z: number, x2: number, z2: number, w: number, c: number) => { const a = iso(x, y, z), b = iso(x2, y, z2); g.lineStyle(w, c, 1).lineBetween(a.x, a.y, b.x, b.y); };
      this.quad(g, [[xa, y - 0.45, 0.22], [xb, y - 0.45, 0.22], [xb, y, 0.22], [xa, y, 0.22]], 0x6a5e64); this.quad(g, [[xa, y, 0.22], [xb, y, 0.22], [xb, y, 0], [xa, y, 0]], 0x403740);
      for (const [z, w] of [[1.12, 5], [0.68, 3]] as const) { L(xa, z, xb, z, w + 2, 0x140d12); L(xa, z, xb, z, w, 0x4a3a3e); if (z > 1) L(xa, z + 0.03, xb, z + 0.03, 1.4, 0x9a7a68); }
      for (let x = Math.ceil(xa / 2) * 2; x < xb; x += 2) { const big = x % 6 === 0; L(x, 0.2, x, big ? 1.34 : 1.12, big ? 13 : 5, 0x140d12); L(x, 0.24, x, big ? 1.3 : 1.12, big ? 10 : 3, big ? 0x6e6068 : 0x4a3a3e); if (big) L(x - 0.05, 0.3, x - 0.05, 1.26, 2, 0x9a8a8c); } extra.push(g);
    };
    if (here(rv.y0)) {
      for (let x = Math.floor(x0 / 4) * 4; x < X1; x += 4) { if (x < x0) continue; const e = Math.min(X1, x + 4); if (x >= b0 && x < b1) continue; const u = (x / 8) % 1; tex('p-bankwall', [[x, rv.y0, 0], [e, rv.y0, 0], [e, rv.y0, WATER_Z], [x, rv.y0, WATER_Z]], [u, 0, u + (e - x) / 8, 0, u + (e - x) / 8, 0.56, u, 0.56], this.waterDepth(x0, y0) + 0.8, 0x9a8e98); }
      for (const [a, b] of [[x0, Math.min(X1, b0)], [Math.max(x0, b1), X1]]) if (b > a) rail(a, b, rv.y0);
      // lamps, lanterns and neon on the water: broken strokes that shiver, brightest by the wall
      const cols = [0xffa02c, 0xffb840, 0xff4a24, 0xff3c8c, 0xff9a20, 0xe8305c];
      for (let i = 0; i < 2; i++) { const g = this.add.graphics().setDepth(this.waterDepth(x0, y0) + 17 + i * 0.1).setBlendMode(Phaser.BlendModes.ADD);
        for (let x = x0 + 0.6; x < X1; x += 2.7) { if (x > b0 - 2 && x < b1 + 3) continue; const h = hash(x * 7.3 + 1), c = cols[Math.floor(hash(x * 3.1) * cols.length)], p = iso(x + h, rv.y0, WATER_Z), len = Math.min(8 + 11 * h, x < b0 ? Math.max(0, b0 - 3.2 - x - h) : 99) * T / 2;
          for (let d = 14 + i * 9; d < len; d += 13 + hash(d + x) * 9) { const k = 1 - d / len, q = hash(d * 1.7 + x + i), w = (7 + 44 * q * q) * (0.5 + 0.7 * k); if (q < 0.12) continue; g.fillStyle(c, (0.16 + 0.6 * k) * (h > 0.3 ? 1 : 0.5)).fillEllipse(p.x + (hash(d + i * 5 + x) - 0.5) * (12 + 26 * (1 - k)), p.y + d, w, 2.6 + 3 * k * q); } }
        this.tweens.add({ targets: g, alpha: { from: i ? 1 : 0.45, to: i ? 0.4 : 1 }, x: i ? 2.5 : -2.5, duration: 1500 + i * 420, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); extra.push(g); }
      if (b0 >= x0 && b0 < x0 + CH) {      // the bridge: a stone side with three arches, and a low wall along each edge
        const y1 = rv.y1, side = this.add.graphics().setDepth(this.waterDepth(x0, y0) + 17.6), n = 3, span = (y1 - rv.y0) / n;
        for (let y = rv.y0; y < y1; y += 4) tex('p-bankwall', [[b1, Math.min(y1, y + 4), 0.1], [b1, y, 0.1], [b1, y, WATER_Z], [b1, Math.min(y1, y + 4), WATER_Z]], [0.5, 0, 0, 0, 0, 0.56, 0.5, 0.56], this.waterDepth(x0, y0) + 17.4, 0x857a88);
        for (let k = 0; k < n; k++) { const c = rv.y0 + span * (k + 0.5), w = span * 0.36, pts: Phaser.Math.Vector2[] = [], rim: Phaser.Math.Vector2[] = []; const V2 = (y: number, z: number) => { const p = iso(b1, y, z); return new Phaser.Math.Vector2(p.x, p.y); }; pts.push(V2(c + w, WATER_Z)); rim.push(V2(c + w + 0.4, WATER_Z)); for (let a = 0; a <= 14; a++) { const t = Math.PI * a / 14; pts.push(V2(c + w * Math.cos(t), WATER_Z + 3.4 * Math.sin(t))); rim.push(V2(c + (w + 0.4) * Math.cos(t), WATER_Z + 3.75 * Math.sin(t))); } pts.push(V2(c - w, WATER_Z)); rim.push(V2(c - w - 0.4, WATER_Z)); side.fillStyle(0xa39488, 0.75).fillPoints(rim, true).fillStyle(0x0d0a18, 1).fillPoints(pts, true); }
        extra.push(side);
        for (const [x, th] of [[b0, 0.45], [b1 - 0.45, 0.45]] as const) for (let y = rv.y0; y < y1; y += 2) { const g = this.add.graphics().setDepth(depthOf(x + th, y + 1) + (x === b0 ? -0.2 : 0.4)), y2 = Math.min(y1, y + 2);
          this.quad(g, [[x + th, y2, 0], [x + th, y, 0], [x + th, y, 0.95], [x + th, y2, 0.95]], 0x4f454c); this.quad(g, [[x, y, 0.95], [x + th, y, 0.95], [x + th, y2, 0.95], [x, y2, 0.95]], 0x74686a); this.quad(g, [[x, y2, 0], [x + th, y2, 0], [x + th, y2, 0.95], [x, y2, 0.95]], 0x5a4e55);
          if ((y - rv.y0) % 6 === 0) { this.quad(g, [[x + th, y + 0.7, 0], [x + th, y, 0], [x + th, y, 1.4], [x + th, y + 0.7, 1.4]], 0x64575a); this.quad(g, [[x, y, 1.4], [x + th, y, 1.4], [x + th, y + 0.7, 1.4], [x, y + 0.7, 1.4]], 0x8a7a78); } extra.push(g); }
      }
    }
    if (here(rv.y1)) for (const [a, b] of [[x0, Math.min(X1, b0)], [Math.max(x0, b1), X1]]) if (b > a) rail(a, b, rv.y1);
  }
  /** "Open": a lit box sign on the pavement by a door you can walk into, for shops with nobody calling you in. */
  private openSign(d: Door): Phaser.GameObjects.GameObject[] {
    const x = d.x - d.dy * 1.55 - d.dx * 0.35, y = d.y + d.dx * 1.55 - d.dy * 0.35, p = iso(x, y), H = HERO_PX * 0.92, W = H * 0.4, D = W * 0.55, c = this.add.container(p.x, p.y).setDepth(depthOf(x, y)), g = this.add.graphics();
    const face = (pts: number[][], col: number) => g.fillStyle(col, 1).fillPoints(pts.map(([a, b]) => new Phaser.Math.Vector2(a, b)), true);
    g.fillStyle(0x000000, 0.35).fillEllipse(0, 0, W * 1.7, W * 0.7);
    face([[-W / 2, -H - W * 0.1], [W / 2, -H + W * 0.1], [W / 2, -W * 0.02], [-W / 2, -W * 0.22]], 0x2a1c18); face([[W / 2, -H + W * 0.1], [W / 2 + D * 0.6, -H - D * 0.12], [W / 2 + D * 0.6, -D * 0.35], [W / 2, -W * 0.02]], 0x1a1210);
    face([[-W / 2, -H - W * 0.1], [W / 2, -H + W * 0.1], [W / 2 + D * 0.6, -H - D * 0.12], [-W / 2 + D * 0.6, -H - W * 0.42]], 0x4a3228);
    face([[-W * 0.42, -H * 0.93 - W * 0.05], [W * 0.42, -H * 0.93 + W * 0.13], [W * 0.42, -H * 0.13 + W * 0.05], [-W * 0.42, -H * 0.13 - W * 0.13]], 0xfff0c4);
    const t = this.add.text(0, -H * 0.53 + W * 0.02, '営\n業\n中', { fontFamily: '"Shippori Mincho","Noto Serif JP",serif', fontSize: `${Math.round(H * 0.245)}px`, fontStyle: '800', color: '#b3241c', align: 'center', lineSpacing: -H * 0.05, resolution: 3 }).setOrigin(0.5).setRotation(0.02);
    const gl = this.add.image(0, -H * 0.5, 'soft').setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD); gl.setScale(H * 2.1 / gl.width).setAlpha(0.55);
    this.tweens.add({ targets: gl, alpha: 0.28, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); c.add([gl, g, t]); return [c];
  }
  private flameBody?: Phaser.GameObjects.Image; private foe?: string;
  private laneRoof = new Set<Phaser.GameObjects.Graphics>();
  /** In the lane, or just behind it: the roof turns to a faint outline so you see yourself. */
  private fadeLane() { const l = this.tf.lane; if (!l || !this.laneRoof.size) return; const { x, y } = this.pos, inside = x > l[0] - 1 && x < l[2] + 0.6 && y > l[1] - 1 && y < l[3] + 1; for (const g of this.laneRoof) g.setAlpha(g.alpha + ((inside ? 0.1 : 1) - g.alpha) * 0.14); }
  private towerArt?: Phaser.GameObjects.Image;
  /** You're behind the tower: it lets you show through. */
  private fadeTower() { const t = this.towerArt, tw = this.tf.tower; if (!t || !tw) return; const dx = this.pos.x - tw[0], dy = this.pos.y - tw[1], behind = dx + dy < -5 && Math.abs(dx - dy) < 9 && dx + dy > -90; t.setAlpha(t.alpha + ((behind ? 0.42 : 1) - t.alpha) * 0.12); }

  private quad(g: Phaser.GameObjects.Graphics, pts: [number, number, number?][], color: number, alpha = 1) {
    g.fillStyle(color, alpha).beginPath();
    pts.forEach(([x, y, z], i) => { const p = iso(x, y, z ?? 0); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    g.closePath().fillPath();
  }

  /** A ground strip along a-b reaching d metres out along (nx, ny), colour fading from alpha a0 at the wall to 0. */
  private groundStrip(g: Phaser.GameObjects.Graphics, a: [number, number], b: [number, number], nx: number, ny: number, d: number, color: number, a0: number, z = 0) {
    const p0 = iso(a[0], a[1], z), p1 = iso(b[0], b[1], z), p2 = iso(b[0] + nx * d, b[1] + ny * d, z), p3 = iso(a[0] + nx * d, a[1] + ny * d, z);
    g.fillGradientStyle(color, color, color, color, a0, a0, 0, 0);
    g.fillTriangle(p0.x, p0.y, p1.x, p1.y, p2.x, p2.y);
    g.fillGradientStyle(color, color, color, color, a0, 0, 0, 0);
    g.fillTriangle(p0.x, p0.y, p2.x, p2.y, p3.x, p3.y);
  }
  /**
   * Ground effects of a building: ambient occlusion (a soft dark band where every wall meets the pavement) and,
   * for shops and restaurants, warm light spilling out of the shopfront onto the street.
   */
  private groundFx(b: Bld, faces: { a: [number, number]; b: [number, number] }[]): Phaser.GameObjects.GameObject[] {
    if (new URLSearchParams(location.search).get('gfx') !== '1') return [];   // the flat bands read as grey patches on the painted ground
    const ao = this.add.graphics(), spill = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    const shopish = b.k === 'shop' || b.k === 'food';
    for (const f of faces) {
      const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); if (L < 0.5) continue;
      const ex = (f.b[0] - f.a[0]) / L, ey = (f.b[1] - f.a[1]) / L; let nx = ey, ny = -ex; if (nx + ny < 0) { nx = -nx; ny = -ny; }
      this.groundStrip(ao, f.a, f.b, nx, ny, 1.3, 0x05030a, 0.5);
      if (shopish && L > 2.5) this.groundStrip(spill, f.a, f.b, nx, ny, 2.6, b.k === 'food' ? 0xff9a40 : 0xffd9a0, 0.22);
    }
    return [ao, spill];
  }
  /** A building block: its real footprint extruded to its height, walls facing the camera, lit windows, shop signs. */
  private makeBuilding(b: Bld) {
    if (b.g) return;
    const g = this.add.graphics();
    if (b.shrine && this.textures.exists('shrine-workshop')) {
      // the shared shrine art stands on this footprint (same in every town)
      const f = iso(b.maxX, b.maxY), img = this.add.image(f.x, f.y, 'shrine-workshop').setOrigin(this.gridded ? (b.maxX - b.minX) / (b.maxX - b.minX + b.maxY - b.minY) : 0.82, 0.98);   // its front corner over the footprint's front corner, so it stays on its lot
      img.setScale((iso(b.maxX, b.minY).x - iso(b.minX, b.maxY).x) / img.width * (this.gridded ? 0.95 : 1.15));
      // sort by its back corner, so people on the street in front of it are drawn over it
      img.setDepth(this.gridded ? depthOf(b.minX, b.minY) : depthOf(b.maxX, b.maxY) - 1); b.signs = [img]; b.g = g; return;
    }
    // setback (セットバック): tall buildings often step their top floors back from the street
    const W0 = b.maxX - b.minX, D0 = b.maxY - b.minY;
    const backFloors = b.h >= 14 && W0 >= 8 && D0 >= 8 && hash(b.i * 17 + 3) < 0.45 ? 1 + Math.floor(hash(b.i * 19 + 5) * 2.5) : 0;
    const H1 = backFloors ? Math.max(3.4, b.h - backFloors * 3.4) : b.h;
    const low: Bld = backFloors ? { ...b, h: H1 } : b;
    const faces = this.drawBlock(g, low, H1, true);
    const cg = this.add.graphics(); this.drawBlock(cg, b, Math.min(b.h, 3.4), false);
    // facade panels from the kit, wrapped onto the walls (one textured mesh per building)
    // panels get the same light as the blocks: walls turned away from the light are darker
    const shadeOf = (fs: { a: [number, number]; b: [number, number]; k: number }[], H: number) => { const s = this.add.graphics(); for (const f of fs) if (f.k < 0.86) this.quad(s, [[f.a[0], f.a[1], 0], [f.b[0], f.b[1], 0], [f.b[0], f.b[1], H], [f.a[0], f.a[1], H]], 0x0a0814, Math.min(0.5, (0.86 - f.k) * 1.4)); return s; };
    const fullM = this.wallMesh(low, H1, faces);
    const parts: Phaser.GameObjects.GameObject[] = [g];
    if (fullM) parts.unshift(...this.groundFx(b, faces));
    if (fullM) parts.push(fullM, shadeOf(faces as any, H1), this.rimOf(low, faces), ...this.roofTop(low), this.tenantSigns(low, faces, H1));
    if (backFloors && fullM) {
      // the upper block: the footprint pulled in toward its centre by ~1.5 m, standing on the lower roof
      const k = Math.max(0.55, 1 - 3 / Math.min(W0, D0));
      const P2 = b.p.map(([x, y]) => [b.cx + (x - b.cx) * k, b.cy + (y - b.cy) * k] as [number, number]);
      const xs = P2.map(p => p[0]), ys = P2.map(p => p[1]);
      const up: Bld = { ...b, p: P2, h: b.h - H1, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
      const ug = this.add.graphics(), uf = this.drawBlock(ug, up, up.h, true);
      const um = this.wallMesh(up, up.h, uf, false, Math.round(H1 / 3.4));
      const upper = this.add.container(0, -H1 * T / 2, [ug, ...(um ? [um, shadeOf(uf as any, up.h)] : []), this.rimOf(up, uf), ...this.roofTop(up)]);
      parts.push(upper);
    }
    const full: Block = fullM ? this.add.container(0, 0, parts) : g;
    const cutM = this.wallMesh(b, Math.min(b.h, 3.4), faces);
    // the cut-away stub gets a painted floor on top, not a flat grey lid
    const capH = Math.min(b.h, 3.4), capTex = this.textures.exists('p-slabs') ? 'p-slabs' : '__WHITE';
    const CV: number[] = []; b.p.forEach(([x, y]) => { const q = iso(x, y, capH); CV.push(q.x, q.y, x / 4, y / 4); });
    const tri = Phaser.Geom.Polygon.Earcut(b.p.flat()), CI: number[] = []; for (let i = 0; i < tri.length; i += 3) CI.push(tri[i], tri[i + 1], tri[i + 2], 0);
    const cap = CI.length ? [this.add.mesh2d(0, 0, capTex, CV, CI, true).setTint(0x8a7c74)] : [];
    const cut: Block = cutM ? this.add.container(0, 0, [...this.groundFx(b, faces), cg, cutM, shadeOf(faces as any, capH), ...cap]) : cg;
    cut.setVisible(false);
    b.cut = cut; b.isCut = false;
    full.setDepth(depthOf(b.cx, b.cy)); cut.setDepth(depthOf(b.cx, b.cy));
    { const l = iso(b.minX, b.maxY), r = iso(b.maxX, b.minY), t = iso(b.minX, b.minY, b.h + 6), d = iso(b.maxX, b.maxY); b.box = new Phaser.Geom.Rectangle(l.x - 40, t.y, r.x - l.x + 80, d.y - t.y + 20); b.inView = true; }
    b.g = full;
    const H = b.h, seed = b.i * 131;
    // vertical shop signs (kanji to read as you walk): the names of the places inside
    const inside = (this.tf.buildings[b.i].in ?? []).map(i => this.tf.pois[i]).filter(Boolean).slice(0, 2);
    const front = faces[faces.length - 1];
    b.signs = [];
    inside.forEach((p, j) => {
      if (!front || p.n.length > 12) return;
      const t = (j + 0.5) / (inside.length + 0.5), x = front.a[0] + (front.b[0] - front.a[0]) * t, y = front.a[1] + (front.b[1] - front.a[1]) * t;
      const col = ['#ff5a7a', '#ffd34a', '#5ad8ff', '#ff8a3a', '#9a7aff'][hash(seed + j) * 5 | 0];
      const txt = this.add.text(0, 0, [...p.n].join('\n'), { fontFamily: '"Noto Serif JP", serif', fontSize: `${Math.round(HERO_PX * 0.34)}px`, color: '#fff', backgroundColor: '#140e18', padding: { x: 4, y: 4 }, align: 'center', lineSpacing: -2 })
        .setOrigin(0.5, 0).setStroke(col, 3).setShadow(0, 0, col, 12, true, true);
      // it hangs on the wall between the top of the doors and the roof: a long name on a lower building is lettered
      // smaller, and where there is no room at all the name goes on a board over the door instead
      const tall = txt.height / (T / 2), room = H - 0.3 - SIGN_LOW, k = Math.min(1, room / tall);
      if (k < 0.72) { txt.destroy(); b.signs!.push(this.nameBoard(b, p as ShopPoi, H, col, front, t)); return; }
      const q = iso(x + 0.2, y + 0.2, Math.min(H - 0.3, Math.max(7, SIGN_LOW + tall * k)));
      txt.setPosition(q.x, q.y).setScale(k).setDepth(depthOf(b.cx, b.cy) + 1);
      b.signs!.push(txt);
    });
  }
  /** A lit name board laid flat on the wall of a low shop, over its door if it has one you can use. */
  private nameBoard(b: Bld, p: ShopPoi, H: number, col: string, front: { a: [number, number]; b: [number, number] }, t: number): Phaser.GameObjects.GameObject {
    const key = `board-${p.n}-${col}`, n = [...p.n].length, ch = 64, cw = n * ch + 40, cv = 92;
    if (!this.textures.exists(key)) {
      const c = document.createElement('canvas'); c.width = cw; c.height = cv; const g = c.getContext('2d')!;
      g.fillStyle = '#140e18'; g.fillRect(0, 0, cw, cv); g.strokeStyle = '#4a3228'; g.lineWidth = 6; g.strokeRect(3, 3, cw - 6, cv - 6);
      g.font = `700 ${ch - 8}px "Noto Serif JP", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = col; g.shadowBlur = 14; g.lineWidth = 5; g.strokeStyle = col;
      [...p.n].forEach((q, i) => { const x = 20 + ch * (i + 0.5); g.strokeText(q, x, cv / 2 + 2); g.fillStyle = '#fff'; g.fillText(q, x, cv / 2 + 2); });
      this.textures.addCanvas(key, c);
    }
    const d = this.doors.find(q => q.poi === p && !q.poi.painted), L = Math.hypot(front.b[0] - front.a[0], front.b[1] - front.a[1]) || 1;
    let ux = (front.b[0] - front.a[0]) / L, uy = (front.b[1] - front.a[1]) / L, cx = front.a[0] + ux * L * t, cy = front.a[1] + uy * L * t;
    if (d) { ux = -d.dy; uy = d.dx; cx = d.x + d.dx * 0.96; cy = d.y + d.dy * 0.96; }
    if (ux - uy < 0) { ux = -ux; uy = -uy; }                              // so the name reads left to right on screen
    const z1 = Math.min(H - 0.08, 3.5), h = Math.min(0.72, z1 - 2.6), w = Math.min(h * cw / cv, L - 0.6) / 2, V: number[] = [];
    for (const [s, z, u, v] of [[-w, z1 - h, 0, 1], [w, z1 - h, 1, 1], [w, z1, 1, 0], [-w, z1, 0, 0]]) { const q = iso(cx + ux * s, cy + uy * s, z); V.push(q.x, q.y, u, v); }
    return this.add.mesh2d(0, 0, key, V, [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(depthOf(b.cx, b.cy) + 1);
  }
  /**
   * Tenant signs (袖看板): on mixed-tenant buildings, a stack of lit sign boxes sticks out from one end of the street
   * front, one box per floor, each tenant its own colour (blank faces: the readable signs are the shop-name ones).
   */
  private tenantSigns(b: Bld, faces: { a: [number, number]; b: [number, number] }[], H: number) {
    const g = this.add.graphics(), seed = b.i * 389;
    if (!faces.length || H < 7 || hash(seed) > 0.55) return g;
    let f = faces[0]; for (const q of faces) if (Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) > Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])) f = q;
    const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); if (L < 4) return g;
    const ex = (f.b[0] - f.a[0]) / L, ey = (f.b[1] - f.a[1]) / L;
    let nx = ey, ny = -ex; if (nx + ny < 0) { nx = -nx; ny = -ny; }
    const t = hash(seed + 1) < 0.5 ? 0.6 : L - 0.6, bx = f.a[0] + ex * t, by = f.a[1] + ey * t;
    const pal = [0xff4f7a, 0xffd34a, 0x4fd8ff, 0xff8a3a, 0xa07aff, 0x7aff9a, 0xffffff, 0xff5ad0];
    for (let z = 3.4; z + 2.6 <= H; z += 3.4) {
      if (hash(seed + z * 7) < 0.2) continue;   // an empty floor (空室)
      const c = pal[Math.floor(hash(seed + z * 13) * pal.length)], z0 = z + 0.35, z1 = z + 3.05;
      const o0 = 0.02, o1 = 0.55;
      const A: [number, number, number][] = [[bx + nx * o0, by + ny * o0, z0], [bx + nx * o1, by + ny * o1, z0], [bx + nx * o1, by + ny * o1, z1], [bx + nx * o0, by + ny * o0, z1]];
      this.quad(g, A, 0x15101c, 1);                                   // the box
      const B: [number, number, number][] = [[bx + nx * (o0 + 0.08), by + ny * (o0 + 0.08), z0 + 0.12], [bx + nx * (o1 - 0.08), by + ny * (o1 - 0.08), z0 + 0.12], [bx + nx * (o1 - 0.08), by + ny * (o1 - 0.08), z1 - 0.12], [bx + nx * (o0 + 0.08), by + ny * (o0 + 0.08), z1 - 0.12]];
      this.quad(g, B, c, 0.85);                                       // the lit face
      // a soft glow on the wall behind it
      const p = iso(bx + nx * 0.2, by + ny * 0.2, (z0 + z1) / 2); g.fillStyle(c, 0.08).fillCircle(p.x, p.y, T * 0.5);
    }
    return g;
  }
  /** A building's kit: one that fronts a covered shopping street (arcade cells beside it) uses the arcade kit. */
  private kitForBld(b: Bld) {
    if (this.textures.exists('kit-arcade') && this.cache.json.get('kit-arcade')) {
      let n = 0;
      for (const [x, y] of b.p) for (const [dx, dy] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) if (this.cellAt(x + dx, y + dy) === C.arcade) n++;
      if (n >= 2) return 'arcade';
    }
    return this.kitAt(b.cx, b.cy);
  }
  private kitAt(x: number, y: number) {
    if (this.tf.kit) return this.tf.kit;
    // Midōsuji: the buildings on both sides of the boulevard (its centre line drifts west going south)
    if (this.town === 'dotonbori' && this.textures.exists('kit-avenue')) { const d = Math.abs(x - (673 - y * 0.02)); if (d > 12 && d < 42) return 'avenue'; }
    for (const z of KIT_ZONES[this.town] ?? []) if (Math.hypot(x - z.x, y - z.y) < z.r && (z.maxX === undefined || x < z.maxX) && this.textures.exists(`kit-${z.kit}`)) return z.kit;
    return KITS.find(k => !TOWN_KIT[k] && this.textures.exists(`kit-${k}`) && this.cache.json.get(`kit-${k}`)) ?? 'neon';
  }
  private kitList(kit: string, kind: string): UV[] {
    const raw = this.cache.json.get(`kit-${kit}`) as Record<string, UV | UV[]> | undefined; const v = raw?.[kind];
    return !v ? [] : Array.isArray(v) ? v : [v];
  }
  /** Rim light: the region's signature colour along roof edges and camera-facing corners, drawn over the art. */
  private rimOf(b: Bld, faces: { a: [number, number]; b: [number, number] }[]) {
    // only sprinkles: short dashes on roughly a tenth of the edges, so the colour catches here and there
    const g = this.add.graphics(), m = this.mood; if (!m) return g;
    const H = b.h, P = b.p, seed = b.i * 977, cover = 0.01;
    const dashes = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, salt: number) => {
      const L = Math.hypot(bx - ax, by - ay, bz - az); if (L < 0.5) return;
      for (let t = 0, k = 0; t < L; k++) {
        const len = 0.4 + hash(seed + salt + k * 3) * 1.4;
        if (hash(seed + salt * 7 + k * 11) < cover * 2.2) {
          const t1 = Math.min(L, t + len), f0 = t / L, f1 = t1 / L;
          const p0 = iso(ax + (bx - ax) * f0, ay + (by - ay) * f0, az + (bz - az) * f0), p1 = iso(ax + (bx - ax) * f1, ay + (by - ay) * f1, az + (bz - az) * f1);
          g.lineStyle(4, m.accent, 0.15).lineBetween(p0.x, p0.y, p1.x, p1.y);
          g.lineStyle(1.5, m.accent, 0.85).lineBetween(p0.x, p0.y, p1.x, p1.y);
        }
        t += len + 0.6 + hash(seed + salt + k * 5) * 3;
      }
    };
    P.forEach(([x, y], i) => { const [x2, y2] = P[(i + 1) % P.length]; dashes(x, y, H, x2, y2, H, i * 101); });
    faces.forEach((f, i) => { if (hash(seed + i * 41) < 0.35) dashes(f.a[0], f.a[1], 0, f.a[0], f.a[1], H, 5000 + i * 31); });
    return g;
  }
  /**
   * The roof: a kit roof texture laid over the footprint (one per building, by hash), plus rooftop clutter
   * (water tanks, AC units, billboards, stair huts, warning-light railings) on taller buildings. Full version only.
   */
  private roofTop(b: Bld): Phaser.GameObjects.GameObject[] {
    const name = this.tf.kit ?? KITS.find(k => !TOWN_KIT[k] && this.textures.exists(`kit-${k}`) && this.cache.json.get(`kit-${k}`));
    if (!name) return [];
    const raw = this.cache.json.get(`kit-${name}`) as Record<string, UV | UV[]>;
    const list = (k: string): UV[] => { const v = raw[k]; return !v ? [] : Array.isArray(v) ? v : [v]; };
    const roofs = list('roof'), props = list('rooftop'), out: Phaser.GameObjects.GameObject[] = [];
    const seed = b.i * 131, H = b.h, P = b.p;
    if (roofs.length && P.length >= 3) {
      // mostly plain concrete and tar like real Dōtonbori roofs; green coating, gravel and metal now and then
      const pick = hash(seed + 5), idx = TOWN_KIT[this.tf.kit ?? ''] ? (pick < 0.5 ? 0 : pick < 0.72 ? 1 : pick < 0.9 ? 2 : 4) : pick < 0.45 ? 0 : pick < 0.75 ? 3 : pick < 0.85 ? 1 : pick < 0.93 ? 4 : 2;
      const r = roofs[Math.min(idx, roofs.length - 1)];
      // tile at real scale: the roof is cut into TILE-metre squares, each mapped onto the texture once,
      // with a small inset so neighbouring atlas pieces never bleed in
      const TILE = 5, du = (r.u1 - r.u0), dv = (r.v1 - r.v0), iu = du * 0.01, iv = dv * 0.01;
      const V: number[] = [], I: number[] = [];
      const clip = (poly: number[][], k: 0 | 1, lim: number, keepBelow: boolean) => {
        const out: number[][] = [];
        for (let i = 0; i < poly.length; i++) {
          const A = poly[i], B = poly[(i + 1) % poly.length], ina = keepBelow ? A[k] <= lim : A[k] >= lim, inb = keepBelow ? B[k] <= lim : B[k] >= lim;
          if (ina) out.push(A);
          if (ina !== inb) { const t = (lim - A[k]) / (B[k] - A[k]); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
        }
        return out;
      };
      for (let gx = Math.floor(b.minX / TILE) * TILE; gx < b.maxX; gx += TILE)
        for (let gy = Math.floor(b.minY / TILE) * TILE; gy < b.maxY; gy += TILE) {
          let poly = P.map(p => [p[0], p[1]]);
          poly = clip(poly, 0, gx, false); if (poly.length < 3) continue;
          poly = clip(poly, 0, gx + TILE, true); if (poly.length < 3) continue;
          poly = clip(poly, 1, gy, false); if (poly.length < 3) continue;
          poly = clip(poly, 1, gy + TILE, true); if (poly.length < 3) continue;
          const tri = Phaser.Geom.Polygon.Earcut(poly.flat()); if (!tri.length) continue;
          const n0 = V.length / 4;
          // flip alternate tiles so the repeat is less obvious
          const fx = hash(seed + gx * 7 + gy * 13) < 0.5, fy = hash(seed + gx * 11 + gy * 5) < 0.5;
          for (const [x, y] of poly) {
            let u = (x - gx) / TILE, v = (y - gy) / TILE; if (fx) u = 1 - u; if (fy) v = 1 - v;
            const q = iso(x, y, H); V.push(q.x, q.y, r.u0 + iu + (du - 2 * iu) * u, r.v0 + iv + (dv - 2 * iv) * v);
          }
          for (let i = 0; i < tri.length; i += 3) I.push(n0 + tri[i], n0 + tri[i + 1], n0 + tri[i + 2], 0);
        }
      if (I.length) { const m = this.add.mesh2d(0, 0, `kit-${name}`, V, I, true); m.setTint(0x7a7690); out.push(m); }
    }
    // clutter on buildings of 3+ storeys with room on top
    const w = b.maxX - b.minX, d = b.maxY - b.minY;
    if (props.length && H >= 10 && w >= 5 && d >= 5) {
      const tex = this.textures.get(`kit-${name}`), [TW, TH] = [tex.source[0].width, tex.source[0].height];
      const count = w * d > 300 ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const k = Math.floor(hash(seed + 17 + j * 7) * props.length), r = props[k], key = `rooftop-${k}`;
        if (!tex.has(key)) tex.add(key, 0, r.u0 * TW, r.v0 * TH, (r.u1 - r.u0) * TW, (r.v1 - r.v0) * TH);
        // a spot inside the footprint, away from the edges
        let x = 0, y = 0, ok = false;
        for (let t = 0; t < 12 && !ok; t++) {
          x = b.minX + w * (0.25 + 0.5 * hash(seed + 31 + j * 11 + t)); y = b.minY + d * (0.25 + 0.5 * hash(seed + 47 + j * 13 + t));
          ok = Phaser.Geom.Polygon.Contains(new Phaser.Geom.Polygon(P.flat()), x, y);
        }
        if (!ok) continue;
        const q = iso(x, y, H), img = this.add.image(q.x, q.y, `kit-${name}`, key).setOrigin(0.5, 0.92);
        const metres = [3.2, 3.0, 5.5, 3.2, 3.0][k] ?? 3;   // tank, AC units, billboard, stair hut, railing corner
        img.setScale(metres * T / 2 / img.width * 1.0).setTint(0xc8a890);
        out.push(img);
      }
    }
    return out;
  }
  /**
   * The walls as one textured mesh: each visible face is tiled with kit panels, a shopfront (shops and restaurants)
   * or blank wall on the ground floor, upper-storey panels above, one row per 3.4 m storey; narrow faces get wall strips.
   */
  private wallMesh(b: Bld, H: number, faces: { a: [number, number]; b: [number, number] }[], groundShop = true, flOffset = 0) {
    // the kit of the zone the building stands in (Amemura → trendy, elsewhere neon)
    const name = this.kitForBld(b);
    if (!this.cache.json.get(`kit-${name}`) || !faces.length) return null;
    const raw = this.cache.json.get(`kit-${name}`) as Record<string, UV | UV[]>;
    const list = (k: string): UV[] => { const v = raw[k]; return !v ? [] : Array.isArray(v) ? v : [v]; };
    const shops = list('shop'), uppers = list('upper').length ? list('upper') : shops, walls = list('wall').length ? list('wall') : uppers;
    if (!uppers.length) return null;
    const seed = b.i * 7919;
    // Japanese mixed-tenant buildings (雑居ビル): every floor is a different tenant with its own panel;
    // apartment blocks (マンション) repeat one panel but break it now and then
    const zakkyo = hash(b.i * 31 + 7) < (b.k === 'shop' || b.k === 'food' ? 0.75 : 0.45);
    // accent panels (a blank billboard, a glowing brand screen) can be one floor, never a whole building
    const ACCENT: Record<string, number[]> = { fuk: [6, 9], avenue: [3, 8], shin: [0, 5], neon: [6], trendy: [2, 6, 9], arcade: [1, 9] };
    const acc = ACCENT[name] ?? [], plain = uppers.filter((_, i) => !acc.includes(i)), pool = plain.length ? plain : uppers;
    const home = pool[Math.floor(hash(seed) * pool.length)];
    const floorPanel = (fl: number) => {
      if (!(zakkyo || hash(seed + fl * 53) < 0.18)) return home;
      const i = Math.floor(hash(seed + 101 + fl * 37) * uppers.length);
      return acc.includes(i) && hash(seed + fl * 7) < 0.7 ? home : uppers[i];   // accents stay rare
    };
    const wallP = walls[Math.floor(hash(seed + 3) * walls.length)];
    const sides = list('side'), sideP = sides.length ? sides[Math.floor(hash(seed + 5) * sides.length)] : wallP;
    const shopFor = (i: number) => shops.length ? shops[Math.floor(hash(seed + 11 + i * 3) * shops.length)] : wallP;
    const V: number[] = [], I: number[] = [];
    const quad = (ax: number, ay: number, bx: number, by: number, z0: number, z1: number, r: UV, vFrac = 1) => {
      const n = V.length / 4, v0 = r.v1 - (r.v1 - r.v0) * vFrac;
      for (const [x, y, z, u, v] of [[ax, ay, z1, r.u0, v0], [bx, by, z1, r.u1, v0], [bx, by, z0, r.u1, r.v1], [ax, ay, z0, r.u0, r.v1]] as const) { const p = iso(x, y, z); V.push(p.x, p.y, u, v); }
      I.push(n, n + 1, n + 2, 0, n, n + 2, n + 3, 0);
    };
    const TB = this.tf.buildings[b.i] as { f?: string; s?: number; w?: [number, number] }, tall = !!TOWN_KIT[name], wide = (r: UV) => { const q = r as UV & { w?: number; h?: number }; return (q.w ?? 6) / (q.h ?? 3.4); };
    const STORY = 3.4, shopish = b.k === 'shop' || b.k === 'food';
    // the longest visible face is the street front; the others are side walls, often blank in Japan
    let front = 0; faces.forEach((f, i) => { const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); if (L > Math.hypot(faces[front].b[0] - faces[front].a[0], faces[front].b[1] - faces[front].a[1])) front = i; });
    if (TB.f) front = Math.max(0, faces.findIndex(f => TB.f === 'e' ? Math.abs(f.a[0] - f.b[0]) < 0.1 : Math.abs(f.a[1] - f.b[1]) < 0.1));
    if (TB.w) { const w = TB.w, off = (f: { a: [number, number]; b: [number, number] }) => Math.hypot((f.a[0] + f.b[0]) / 2 - w[0], (f.a[1] + f.b[1]) / 2 - w[1]); front = faces.reduce((m, f, i) => off(f) < off(faces[m]) ? i : m, 0); }      // a slanted street says which wall is its front
    const blankSides = tall || hash(seed + 77) < 0.6;
    faces.forEach((f, fi) => {
      const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); if (L < 0.8) return;
      const side = fi !== front && blankSides;
      if (tall) {
        // Shinsekai's panels are drawn at their own shapes: a shopfront is two storeys with its sculpture on top, the floors
        // above are windows about as wide as they are high, and the sides are plain walls
        let z = 0; const lay = (r: UV, h: number, list?: UV[]) => { const n = Math.max(1, Math.round(L / (h * wide(r)))); for (let i = 0; i < n; i++) { let p = list ? list[(list.indexOf(r) + i * 3) % list.length] : r; if (name === 'fuk' && !list && uppers.length > 8 && [6, 9].includes(uppers.indexOf(r)) && (i !== Math.floor(n / 2) || (z > 0 && hash(seed + z) < 0.5))) p = uppers[[0, 4, 1, 8][b.i % 4]];      // one neon panel or billboard on a floor, not a row of them
          const t0 = i / n, t1 = (i + 1) / n; quad(f.a[0] + (f.b[0] - f.a[0]) * t0, f.a[1] + (f.b[1] - f.a[1]) * t0, f.a[0] + (f.b[0] - f.a[0]) * t1, f.a[1] + (f.b[1] - f.a[1]) * t1, z, Math.min(H, z + h), p, Math.min(1, (H - z) / h)); } z += h; };
        const wall = walls[Math.floor(hash(seed + 3) * walls.length)];
        if (fi === front && groundShop && shopish && H >= 6.7) { lay(wall, 6.8); z = 0; if (TB.s !== undefined) lay(shops[TB.s % shops.length], 6.8, shops); else lay(shopFor(0), 6.8, shops); }
        while (z < H - 0.05) lay(fi === front || hash(seed + z * 5 + fi) < 0.3 ? floorPanel(Math.round(z / STORY) + flOffset) : wall, STORY);
        return;
      }
      const narrow = L < 3.5 || side, pw = narrow ? 2 : 6, n = Math.max(1, Math.round(L / pw));
      for (let z = 0, fl = 0; z < H - 0.05; z += STORY, fl++) {
        const z1 = Math.min(H, z + STORY), frac = (z1 - z) / STORY;
        for (let i = 0; i < n; i++) {
          const r = narrow ? (side && hash(seed + fl * 13 + i) < 0.15 ? floorPanel(fl + flOffset) : side ? walls[Math.floor(hash(seed + fi * 3 + i * 7) * walls.length)] : wallP) : z === 0 && groundShop ? (shopish ? shopFor(fi * 5 + i) : sideP) : floorPanel(fl + flOffset);
          const t0 = i / n, t1 = (i + 1) / n;
          quad(f.a[0] + (f.b[0] - f.a[0]) * t0, f.a[1] + (f.b[1] - f.a[1]) * t0, f.a[0] + (f.b[0] - f.a[0]) * t1, f.a[1] + (f.b[1] - f.a[1]) * t1, z, z1, r, frac);
        }
      }
    });
    if (!V.length) return null;
    return this.add.mesh2d(0, 0, `kit-${name}`, V, I, true);
  }

  /** Draw a block of height H (windows only on the full version); returns the visible faces. */
  private drawBlock(g: Phaser.GameObjects.Graphics, b: Bld, H: number, windows: boolean) {
    const P = b.p, n = P.length;
    let area = 0; for (let i = 0; i < n; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % n]; area += x0 * y1 - x1 * y0; }
    const ccw = area > 0, seed = b.i * 131;
    const hue = [0x8a7f8e, 0x7a7484, 0x948a80, 0x6e6a78, 0x9a9094, 0x7f8790][b.i % 6];
    const shade = (c: number, k: number) => ((Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k)) >>> 0;
    // visible walls: outward normal pointing toward the camera (+x or +y), drawn far to near
    const faces: { a: [number, number]; b: [number, number]; k: number; d: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = P[i], c = P[(i + 1) % n], ex = c[0] - a[0], ey = c[1] - a[1];
      const nx = ccw ? ey : -ey, ny = ccw ? -ex : ex;
      if (nx + ny <= 0) continue;
      const len = Math.hypot(ex, ey) || 1, k = 0.55 + 0.35 * (nx / len * 0.8 + ny / len * 0.2);
      faces.push({ a, b: c, k, d: a[0] + a[1] + c[0] + c[1] });
    }
    faces.sort((p, q) => p.d - q.d);
    const night = (c: number) => shade(c, 0.55);
    for (const f of faces) {
      this.quad(g, [[f.a[0], f.a[1], 0], [f.b[0], f.b[1], 0], [f.b[0], f.b[1], H], [f.a[0], f.a[1], H]], night(shade(hue, f.k)));
      // floors and windows
      const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]); if (L < 2.5 || !windows) { if (b.k === 'shop' || b.k === 'food') this.quad(g, [[f.a[0], f.a[1], 0.2], [f.b[0], f.b[1], 0.2], [f.b[0], f.b[1], Math.min(H, 2.8)], [f.a[0], f.a[1], Math.min(H, 2.8)]], b.k === 'food' ? 0xffb060 : 0xfff0c8, 0.55); continue; }
      const floors = Math.min(14, Math.floor(H / 3.4)), cols = Math.floor(L / 2.4);
      for (let fl = 1; fl < floors; fl++) for (let ci = 0; ci < cols; ci++) {
        const r = hash(seed + fl * 97 + ci * 13 + (f.d | 0)); if (r > 0.55) continue;
        const t0 = (ci + 0.25) / cols, t1 = (ci + 0.75) / cols, z0 = fl * 3.4 + 0.9, z1 = z0 + 1.5;
        const at = (t: number): [number, number] => [f.a[0] + (f.b[0] - f.a[0]) * t, f.a[1] + (f.b[1] - f.a[1]) * t];
        const [ax, ay] = at(t0), [bx, by] = at(t1);
        this.quad(g, [[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1]], r < 0.3 ? 0xffd48a : 0x30344a, r < 0.3 ? 0.85 : 1);
      }
      // ground floor: a lit shopfront for shops and restaurants
      if (b.k === 'shop' || b.k === 'food') this.quad(g, [[f.a[0], f.a[1], 0.2], [f.b[0], f.b[1], 0.2], [f.b[0], f.b[1], 2.8], [f.a[0], f.a[1], 2.8]], b.k === 'food' ? 0xffb060 : 0xfff0c8, 0.55);
    }
    // roof
    g.fillStyle(night(shade(hue, 1.0)), 1).beginPath();
    P.forEach(([x, y], i) => { const p = iso(x, y, H); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    g.closePath().fillPath();
    g.lineStyle(1, 0x000000, 0.35).beginPath();
    P.forEach(([x, y], i) => { const p = iso(x, y, H); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    g.closePath().strokePath();
    return faces;
  }

  private dropBuilding(b: Bld) { b.g?.destroy(); b.g = undefined; b.cut?.destroy(); b.cut = undefined; b.signs?.forEach(s => s.destroy()); b.signs = undefined; }

  // ---------- people ----------
  private randomWalkable(cx: number, cy: number, r: number): [number, number] | null {
    for (let k = 0; k < 30; k++) {
      const x = cx + (Math.random() * 2 - 1) * r, y = cy + (Math.random() * 2 - 1) * r, v = this.cellAt(x, y);
      if (v === C.walk || v === C.arcade || v === C.promenade || v === C.bridge || v === C.ground) return [x, y];
    }
    return null;
  }
  private respawnNpc(n: Npc, near = false) {
    const p = this.randomWalkable(this.pos.x, this.pos.y, near ? 30 : 40) ?? [this.pos.x, this.pos.y];
    n.x = n.tx = p[0]; n.y = n.ty = p[1];
  }

  private doorArt = new Set<{ dr: Door; g: Phaser.GameObjects.Graphics; m?: Phaser.GameObjects.GameObject; gl?: Phaser.GameObjects.GameObject[]; open: number; staff?: Phaser.GameObjects.Image; sx: number; sy: number; step: number; until: number; bubble?: Phaser.GameObjects.Text }>();
  /** One shop doorway, in the plane of its wall (the wall is where the door point steps back 0.6 m into the shop). */
  private drawDoor(r: { dr: Door; g: Phaser.GameObjects.Graphics; open: number }) {
    const { dr, g } = r, wx = dr.x + dr.dx * 1.0, wy = dr.y + dr.dy * 1.0, ax = -dr.dy, ay = dr.dx, W = 0.85;
    const P = (t: number, z: number): [number, number, number] => [wx + ax * t, wy + ay * t, z];
    g.clear();
    this.quad(g, [P(-W - 0.12, 0), P(W + 0.12, 0), P(W + 0.12, 2.35), P(-W - 0.12, 2.35)], 0x1e161a, 1);          // frame
    this.quad(g, [P(-W, 0), P(W, 0), P(W, 2.2), P(-W, 2.2)], dr.type === 'konbini' ? 0xeaf6ff : 0xffcf8a, 0.95);   // lit inside
    if (dr.type === 'konbini') {
      const brand = /セブン|7-ELEVEN/i.test(dr.poi.n + (dr.poi.brand ?? '')) ? 0xf58220 : /ローソン|LAWSON/i.test(dr.poi.n + (dr.poi.brand ?? '')) ? 0x1d6fd6 : 0x1aa34a;
      this.quad(g, [P(-W - 0.3, 2.35), P(W + 0.3, 2.35), P(W + 0.3, 2.8), P(-W - 0.3, 2.8)], brand, 1);
      const o = r.open * (W - 0.05);
      for (const side of [-1, 1]) {   // each glass panel slides outward by `o`
        const a0 = side < 0 ? -W - o : o, a1 = side < 0 ? -o : W + o, c0 = Math.max(-W, Math.min(W, a0)), c1 = Math.max(-W, Math.min(W, a1));
        if (c1 - c0 < 0.02) continue;
        this.quad(g, [P(c0, 0.02), P(c1, 0.02), P(c1, 2.18), P(c0, 2.18)], 0x9fd0ec, 0.55);
        const e = side < 0 ? c1 : c0, t = iso(...P(e, 2.18)), bt = iso(...P(e, 0.02)); g.lineStyle(2, 0x5a6670, 1).lineBetween(t.x, t.y, bt.x, bt.y);
      }
    } else {
      const col = DOOR_COLOR[dr.type];
      for (let k = 0; k < 3; k++) {   // three noren panels with small gaps
        const t0 = -W + k * (2 * W / 3) + 0.03, t1 = t0 + 2 * W / 3 - 0.06;
        this.quad(g, [P(t0, 2.2), P(t1, 2.2), P(t1, 1.45), P(t0, 1.45)], col, 1);
      }
      const rod0 = iso(...P(-W - 0.1, 2.22)), rod1 = iso(...P(W + 0.1, 2.22)); g.lineStyle(2, 0x3a2a20, 1).lineBetween(rod0.x, rod0.y, rod1.x, rod1.y);
    }
  }
  /** The two painted glass panels of a konbini doorway, slid apart by `open` (0 shut … 1 open). */
  private drawKonbiniGlass(r: { dr: Door; open: number; gl?: Phaser.GameObjects.GameObject[]; m?: Phaser.GameObjects.GameObject }) {
    r.gl?.forEach(o => o.destroy()); r.gl = [];
    const g0 = this.kitList('konbini', 'glass')[0]; if (!g0) return;
    const dr = r.dr, wx = dr.x + dr.dx * 1.0, wy = dr.y + dr.dy * 1.0, ax = -dr.dy, ay = dr.dx, D = 0.68, Hh = 2.18, o = r.open * D * 0.95;
    for (const side of [-1, 1]) {
      const a0 = side < 0 ? -D - o : o, a1 = side < 0 ? -o : D + o, c0 = Math.max(-D, a0), c1 = Math.min(D, a1);
      if (c1 - c0 < 0.03) continue;
      const fu = (t: number) => g0.u0 + (g0.u1 - g0.u0) * (t - a0) / (a1 - a0), V: number[] = [];
      for (const [t, z, v] of [[c0, 0, g0.v1], [c1, 0, g0.v1], [c1, Hh, g0.v0], [c0, Hh, g0.v0]]) { const q = iso(wx + ax * t, wy + ay * t, z); V.push(q.x, q.y, fu(t), v); }
      const msh = this.add.mesh2d(0, 0, 'kit-konbini', V, [0, 1, 2, 0, 0, 2, 3, 0], true).setTint(0xe8dcd8).setAlpha(0.9);
      msh.setDepth(((r.m as Phaser.GameObjects.Mesh2D | undefined)?.depth ?? 0) + 0.1); r.gl.push(msh);
    }
  }
  /** Doors follow their building's depth; konbini doors slide open as you come near; staff greet you when you walk up. */
  private updateDoorArt(now: number) {
    for (const r of this.doorArt) {
      const b = r.dr.bi !== undefined ? this.blds[r.dr.bi] : undefined, d = Math.hypot(this.pos.x - r.dr.x, this.pos.y - r.dr.y);
      const dd = (b?.g ? (b.isCut ? b.cut!.depth : b.g.depth) : depthOf(r.dr.x, r.dr.y)) + 0.5;
      const vis = !b?.g || (b.g.visible && !b.isCut), al = b?.g ? b.g.alpha : 1;
      r.g.setDepth(dd).setVisible(vis).setAlpha(al); (r.m as Phaser.GameObjects.Mesh2D | undefined)?.setDepth(dd).setVisible(vis).setAlpha(al);
      r.gl?.forEach(o => (o as Phaser.GameObjects.Mesh2D).setDepth(dd + 0.1).setVisible(vis).setAlpha(al * 0.9));
      if (r.dr.type === 'konbini') {
        const tgt0 = d < 3.2 ? 1 : 0;
        if (tgt0 === 1 && r.open < 0.05 && now > ((r as { chimeAt?: number }).chimeAt ?? 0) && !this.menuOpen(now)) {
          const n = r.dr.poi.n + (r.dr.poi.brand ?? '');
          chime(/セブン|7-ELEVEN/i.test(n) ? 'seven' : /ローソン|LAWSON/i.test(n) ? 'lawson' : /ファミリーマート|FamilyMart/i.test(n) ? 'family' : 'other');
          (r as { chimeAt?: number }).chimeAt = now + 6000;
        }
      }
      if (r.dr.type === 'konbini') { const tgt = d < 3.2 ? 1 : 0, o = Phaser.Math.Linear(r.open, tgt, 0.15); if (Math.abs(o - r.open) > 0.002) { r.open = o; if (r.m) this.drawKonbiniGlass(r); else this.drawDoor(r); } }
      if (!r.staff) continue;
      const chef = r.staff.texture.key.startsWith('staff-chef'), greet = chef ? ['staff-chef-greet', 'staff-chef-welcome'] : ['staff-clerk-bow', 'staff-clerk-invite'];
      const id = shopKey(r.dr.poi), away = Math.hypot(this.pos.x - r.sx, this.pos.y - r.sy), left = this.leftShop, leaving = left?.key === id;
      if (left && !left.until) left.until = now + 4000;                          // the scene clock runs now: the thank-you has the street to itself for a moment
      if (away > 5) this.greeted.delete(id);
      if (left && now < left.until && !leaving && r.step < 0) { if (away < 5) this.greeted.add(id); continue; }      // next door doesn't talk over it
      if ((leaving || (away < 3.5 && !this.greeted.has(id))) && r.step < 0 && !this.menuOpen(now)) {
        this.greeted.add(id); if (leaving) { left!.key = ''; left!.until = now + 3000; }
        r.step = 0; r.until = now + 1100;
        const q = iso(r.sx, r.sy, 2.3);
        const said = leaving ? null : lineOf(CALLS[r.dr.poi.n]), line = said ? toWritten(said.ja) : ''; if (!said) { r.step = -1; continue; }      // on the way out you've just heard them inside
        r.bubble?.destroy(); r.bubble = this.add.text(q.x, q.y, line, { fontFamily: '"Noto Serif JP", serif', fontSize: `${Math.round(HERO_PX * 0.3)}px`, color: '#2a2026', backgroundColor: '#f6efe2', padding: { x: 5, y: 3 } }).setOrigin(0.5, 1).setDepth(9e8);
        this.time.delayedCall(2200, () => { r.bubble?.destroy(); r.bubble = undefined; });
        void say(said.ja, { speaker: r.dr.type === 'izakaya' ? 'vv-benizakura' : 'vv-aoyama', volume: 0.55, ambient: true }).catch(() => undefined);
      }
      if (r.step >= 0 && now > r.until) { r.step++; r.until = now + 1300; if (r.step >= greet.length) r.step = -1; }
      const key = r.step >= 0 ? greet[r.step] : chef ? 'staff-chef-idle' : 'staff-clerk-idle';
      if (this.textures.exists(key) && r.staff.texture.key !== key) r.staff.setTexture(key);
      r.staff.setDepth(depthOf(r.sx, r.sy));
    }
  }
  // ---------- per frame ----------
  private lip?: Phaser.GameObjects.GameObject;
  private arcRoof = new Set<{ g: Phaser.GameObjects.Graphics; xa: number; xb: number; ys: number }>();
  private place() {
    const p = iso(this.pos.x, this.pos.y, this.playerZ());
    this.player.setPosition(p.x, p.y).setDepth(depthOf(this.pos.x, this.pos.y));
    const pd = depthOf(this.pos.x, this.pos.y);
    // a bridge you stand on sorts just under you, from where you are now (not where you were at the start of the frame,
    // which hid you in the deck whenever you walked north)
    for (const o of this.bridgeObjs) if (this.level === 'street' && this.bridgeAt(this.pos.x, this.pos.y) === o.b) {
      o.c.setDepth(pd - 1);
      const m = (o.b.x0 + o.b.x1) / 2, hw = (o.b.x1 - o.b.x0) * 0.75;
      for (const bt of this.boats) if (Math.abs(bt.x - m) < hw + 9) bt.c.setDepth(Math.min(bt.c.depth, pd - 300));   // and boats under it stay under it
    }
    let covered = false;
    for (const r of this.arcRoof) {
      // a roof ~7 m up covers, on screen, the ground ~7 m behind-left of it: so the panels over you are the ones a few
      // metres south-east of where you stand. Clear those (and a margin) so you are never hidden under it
      const inside = this.pos.x > r.xa - 10 && this.pos.x < r.xb + 3, dy = r.ys + 1.5 - this.pos.y;
      r.g.setAlpha(inside && dy > -5 && dy < 16 ? 0.08 : 1);
    }
    // buildings near the player sort against the footprint point nearest them, and fade when they hide the player
    for (const k of this.chunks.keys()) for (const i of this.bChunks.get(k) ?? []) {
      const b = this.blds[i]; if (!b.g) continue;
      {
        // does the footprint reach in front of the player along the screen column they stand in?
        // (u = x − y is the screen column, v = x + y is the depth toward the camera)
        const pu = this.pos.x - this.pos.y, pv = this.pos.x + this.pos.y;
        const [front, near] = this.inFront(b, pu, pv), base = depthOf(b.cx, b.cy);
        const d = front === 1 ? Math.max(base, pd + 2) : front === -1 ? Math.min(base, pd - 2) : base;
        // cutaway: a building between the player and the camera drops to its ground floor
        // only if its walls are tall enough to reach the player on screen (a metre of depth is half a metre of height)
        const low = -this.playerZ() * 2;   // down on the river walk, buildings must cut from further away
        // (down on the river walk nothing is cut: the bank and the buildings over it fade instead, and your silhouette shows)
        const cutNow = !b.shrine && front === 1 && near - pv < b.h * 2 + 2 + low && this.playerZ() > -0.2;   // the shrine is a picture: it fades, never cuts
        b.isCut = cutNow;
        const seen = b.inView !== false;
        b.g.setVisible(seen && !cutNow); b.cut?.setVisible(seen && cutNow);
        // a building that still covers the player (a cut base right in front, or one too short to cut) is see-through
        const hides = front === 1 && near - pv < (cutNow ? 3.4 : b.h) * 2 + 1.5 + low;
        if (hides) covered = true;
        b.cut?.setAlpha(cutNow && near - pv < 8 ? 0.4 : 0.8); b.g.setAlpha(!cutNow && hides ? 0.5 : 1); const inGate = b.shrine && this.pos.x > b.minX && this.pos.x < b.maxX && this.pos.y > b.minY && this.pos.y < b.maxY + 1.5;
        b.signs?.forEach(s => (s as Phaser.GameObjects.Text).setVisible(seen && !cutNow).setAlpha(b.shrine && hides && !inGate ? 0.45 : 1));
        if (inGate) { const gd_ = Math.min(pd - 5, this.sensei ? this.sensei.im.depth - 3 : Infinity); b.g.setDepth(gd_); b.signs?.forEach(s => (s as Phaser.GameObjects.Text).setDepth(gd_ + 1)); continue; }   // under the player and under the sensei who stands in front of it
        b.g.setDepth(d); b.cut?.setDepth(d);
        b.signs?.forEach(s => (s as Phaser.GameObjects.Text).setDepth(d + 1));

      }
    }
    // down on the near (south) bank, the street in front of you is between you and the camera: draw its edge over you
    this.lip?.destroy(); this.lip = undefined;
    const cnL = this.tf.canal;
    if (cnL && this.playerZ() < -0.2 && this.pos.y > this.canalY(this.pos.x) && !(this.level === 'street' && this.bridgeAt(this.pos.x, this.pos.y))) {
      const V: number[] = [], I: number[] = [], OUT = cnL.water + cnL.walk;
      for (let x = Math.floor(this.pos.x) - 5; x <= Math.floor(this.pos.x) + 5; x++) {
        const ye = Math.floor(this.canalY(x + 0.5) + OUT);
        for (let y = ye - 1; y < ye + 7; y++) {
          const v = this.cellAt(x, y); if (RIVER.has(v) || v === C.water || v === C.building || this.bridgeAt(x + 0.5, y + 0.5)) continue;
          const n0 = V.length / 4; for (const [px, py] of [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]) { const q = iso(px, py, 0); V.push(q.x, q.y, px / 4, py / 4); }
          I.push(n0, n0 + 1, n0 + 2, 0, n0, n0 + 2, n0 + 3, 0);
        }
      }
      if (I.length && this.textures.exists('p-slabs')) { this.lip = this.add.mesh2d(0, 0, 'p-slabs', V, I, true).setTint(0xd0c4bc).setDepth(pd + 1); covered = true; }
    }
    if (this.ghost && this.heroImg) {
      this.ghost.setPosition(this.player.x, this.player.y + 1).setTexture(this.heroImg.texture.key).setScale(this.heroImg.scaleX).setFlipX(this.heroImg.flipX);
      this.ghost.setAlpha(covered ? 0.45 : 0);
    }
    const f = iso(this.flamePos.x, this.flamePos.y, this.floorZ(this.flamePos.x, this.flamePos.y));
    this.flame.setPosition(f.x, f.y).setDepth(depthOf(this.flamePos.x, this.flamePos.y));
    for (const n of this.npcs) { const q = iso(n.x, n.y, this.floorZ(n.x, n.y)); n.obj.setPosition(q.x, q.y).setDepth(depthOf(n.x, n.y)); }
    this.updateDoorArt(this.time.now);
    if (this.sensei) {
      const se = this.sensei, now = this.time.now;
      const away = Math.hypot(this.pos.x - se.x, this.pos.y - se.y); if (away > 6) se.said = false;      // once per visit, like the shop staff
      if (away < 4 && !se.said && !this.menuOpen(now)) {
        se.said = true;
        const q = iso(se.x, se.y, 2.4), t = this.add.text(q.x, q.y, toWritten(keeperOf(this.town).call ?? '練習{れんしゅう}しましょう！'), { fontFamily: '"Noto Serif JP", serif', fontSize: `${Math.round(HERO_PX * 0.3)}px`, color: '#2a2026', backgroundColor: '#f6efe2', padding: { x: 5, y: 3 } }).setOrigin(0.5, 1).setDepth(9e8);
        this.time.delayedCall(2400, () => t.destroy());
        void say(keeperOf(this.town).call ?? '練習しましょう！', { speaker: keeperOf(this.town).voice ?? 'vv-aoyama', volume: 0.55, ambient: true }).catch(() => undefined);
      }
    }

  }
  /**
   * Whether the footprint covers the player's screen column: [1, nearest depth in front] if part of it is in front
   * of the player, [−1, 0] if it is only behind, [0, 0] if it is not in the column at all.
   */
  private inFront(b: Bld, pu: number, pv: number): [number, number] {
    const us0 = b.minX - b.maxY, us1 = b.maxX - b.minY, M = 1.2;   // quick reject on the footprint's u range
    if (pu + M < us0 || pu - M > us1) return [0, 0];
    const P = b.p, n = P.length;
    let any = false, maxV = -Infinity, nearV = Infinity;
    for (const col of [pu - M, pu, pu + M]) for (let i = 0; i < n; i++) {
      const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % n], u0 = x0 - y0, u1 = x1 - y1;
      if ((u0 - col) * (u1 - col) > 0 || u0 === u1) continue;
      const t = (col - u0) / (u1 - u0), v = (x0 + y0) + t * ((x1 + y1) - (x0 + y0));
      any = true; if (v > maxV) maxV = v; if (v > pv && v < nearV) nearV = v;
    }
    return !any ? [0, 0] : maxV > pv ? [1, nearV] : [-1, 0];
  }
  private floorZ(x: number, y: number) { const v = this.cellAt(x, y); return this.cellZ(v, x, y); }
  private playerZ() { const b = this.level === 'street' ? this.bridgeAt(this.pos.x, this.pos.y) : null; return b ? this.deckZ(b, this.pos.x, this.pos.y) : this.floorZ(this.pos.x, this.pos.y); }

  private layout() {
    const W = this.scale.width, H = this.scale.height;
    // small on screen (about 1/18 of the height, at least 32 px), so the town feels big around him
    this.cameras.main.setZoom(Phaser.Math.Clamp(Math.min(H / 18, W / 10), 32, 60) / HERO_PX);
    this.uiCam.setSize(W, H);
  }

  private move(sx: number, sy: number) {
    const dx = (sx / (T / 2) + sy / (T / 4)) / 2, dy = (sy / (T / 4) - sx / (T / 2)) / 2;
    this.lastMove = { x: dx, y: dy };
    // slide along walls: try both axes, then each alone
    if (!this.step(this.pos.x + dx, this.pos.y + dy) && !this.step(this.pos.x + dx, this.pos.y)) this.step(this.pos.x, this.pos.y + dy);
    if (Math.hypot(sx, sy) > 0.01) {
      const oct = ((Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) % 8) + 8) % 8;
      const o = OCTANTS[oct], d = FALLBACK[o.d].find(k => this.textures.exists(`ow-${k}-idle`)) ?? 'se';
      this.dir = d; this.heroImg?.setFlipX(o.flip);
    }
  }
  private setHeroFrame(f: string) {
    const key = `ow-${this.dir}-${f}`;
    if (this.heroImg && this.textures.exists(key) && this.heroImg.texture.key !== key) { this.heroImg.setTexture(key); this.heroImg.setScale(HERO_PX / (this.heroImg.height * 0.985)); }
  }

  // ---------- regional grade (Hades-style: one colour mood per region, smoke, tinted light) ----------
  private smoke: Phaser.GameObjects.Image[] = [];
  private _mood?: { accent: number; name: string } | null;
  private get mood() {
    if (this._mood === undefined) {
      const q = new URLSearchParams(location.search), name = q.get('mood') ?? MOOD_OF[this.town] ?? 'kansai';
      this._mood = q.get('grade') === '0' ? null : { accent: (MOODS[name] ?? MOODS.kansai).accent, name };
    }
    return this._mood ?? undefined;
  }
  private applyGrade() {
    this.smoke = []; this.vEdges = []; this.cornerGlow = []; this.paper = [];   // fresh every visit: the old objects were destroyed with the scene
    const q = new URLSearchParams(location.search);
    if (q.get('grade') === '0') return;
    void q;
    const name = q.get('mood') ?? MOOD_OF[this.town] ?? 'kansai', m = MOODS[name] ?? MOODS.kansai;
    // 1-3. vignette: clear centre, dark corners (a screen-space overlay; camera filters crushed the image)
    // the concept board's look: a warm sepia-charcoal grade (pulls the purple and cyan back toward ink and lamplight)
    // and a fine paper grain over everything, so painted and drawn pieces read as one picture
    const warm = Number(q.get('warm') ?? 0), grainA = Number(q.get('grain') ?? 0);
    if (warm > 0) this.paper.push(this.add.rectangle(0, 0, 10, 10, 0xffcf9e).setOrigin(0).setBlendMode(Phaser.BlendModes.MULTIPLY).setAlpha(warm).setDepth(1e9 - 2));
    if (grainA > 0) {
      if (!this.textures.exists('paper-grain')) {
        const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!, img = x.createImageData(256, 256);
        let r = 9; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 256 * 256; i++) { const v = rnd(), dark = v < 0.5; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = dark ? 20 : 235; img.data[i * 4 + 3] = Math.abs(v - 0.5) * 2 > 0.82 ? 60 : Math.abs(v - 0.5) * 2 * 26; }
        x.putImageData(img, 0, 0);
        // a few paper fibres
        x.strokeStyle = 'rgba(30,20,16,0.10)'; for (let i = 0; i < 70; i++) { x.beginPath(); const px = rnd() * 256, py = rnd() * 256; x.moveTo(px, py); x.quadraticCurveTo(px + rnd() * 20 - 10, py + rnd() * 20 - 10, px + rnd() * 30 - 15, py + rnd() * 30 - 15); x.stroke(); }
        this.textures.addCanvas('paper-grain', c);
      }
      this.paper.push(this.add.tileSprite(0, 0, 10, 10, 'paper-grain').setOrigin(0).setAlpha(grainA).setDepth(1e9 - 1));
    }
    // eerie vignette in the corners only: four quarter-circle shadows, the edges between them stay clear
    const vs = Number(q.get('vs') ?? 0.45);
    if (!this.textures.exists('corner-dark')) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(3,2,6,0.96)'); gr.addColorStop(0.35, 'rgba(3,2,6,0.75)'); gr.addColorStop(0.7, 'rgba(3,2,6,0.25)'); gr.addColorStop(1, 'rgba(3,2,6,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256); this.textures.addCanvas('corner-dark', c);
    }
    this.vEdges = [0, 1, 2, 3].map(() => this.add.image(0, 0, 'corner-dark').setOrigin(0, 0).setDepth(1e9 + 1).setAlpha(Math.min(1, vs)));
    // 4. a faint glow of the region colour rising from the two bottom corners (not a band across the screen)
    const glowKey = `corner-glow-${name}`;
    if (!this.textures.exists(glowKey)) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
      const r = (m.accent >> 16) & 255, gg = (m.accent >> 8) & 255, bb = m.accent & 255;
      const gr = x.createRadialGradient(0, 256, 0, 0, 256, 256);
      gr.addColorStop(0, `rgba(${r},${gg},${bb},0.35)`); gr.addColorStop(0.5, `rgba(${r},${gg},${bb},0.1)`); gr.addColorStop(1, `rgba(${r},${gg},${bb},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256); this.textures.addCanvas(glowKey, c);
    }
    this.cornerGlow = [0, 1].map(() => this.add.image(0, 0, glowKey).setOrigin(0, 1).setBlendMode(Phaser.BlendModes.ADD).setDepth(1e9 + 2).setAlpha(Number(q.get('glow') ?? 0)));
    // 5. smoke in the signature colour, drifting low
    if (!this.textures.exists('smoke-blob')) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
      const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256); this.textures.addCanvas('smoke-blob', c);
    }
    const puffs = Number(q.get('smoke') ?? 0);
    for (let i = 0; i < Math.round(10 * puffs); i++) {
      const im = this.add.image(0, 0, 'smoke-blob').setTint(m.accent).setBlendMode(Phaser.BlendModes.ADD).setDepth(9.5e8)
        .setAlpha(0.06 + Math.random() * 0.07).setScale((5 + Math.random() * 7) * T / 256, (2 + Math.random() * 3) * T / 256);
      im.setData('v', { sx: (Math.random() * 2 - 1) * 0.35, sy: (Math.random() * 2 - 1) * 0.2, z: 0.3 + Math.random() * 1.2 });
      this.smoke.push(im);
    }
    // 6. motes: tiny sparks rising in the signature colour
    for (let i = 0; i < Number(q.get('motes') ?? 2); i++) {   // rare: one or two around you at a time
      const im = this.add.image(0, 0, 'smoke-blob').setTint(m.accent).setBlendMode(Phaser.BlendModes.ADD).setDepth(9.6e8).setScale(0.1 + Math.random() * 0.12).setAlpha(0.5 + Math.random() * 0.5);
      im.setData('v', { sx: (Math.random() * 2 - 1) * 0.12, sy: (Math.random() * 2 - 1) * 0.12, z: Math.random() * 3, rise: 0.35 + Math.random() * 0.5, span: 5 + Math.random() * 5, peak: im.alpha, life: Math.random() });
      this.smoke.push(im);
    }
  }
  private cornerGlow: Phaser.GameObjects.Image[] = []; private paper: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.TileSprite)[] = []; private vEdges: Phaser.GameObjects.Image[] = [];
  private driftSmoke(dt: number) {
    // smoke and motes live at fixed world spots: smoke drifts slowly, motes rise and fade where they were born,
    // and anything left far behind is reborn somewhere around the player (never glued to the camera)
    const px = this.pos.x, py = this.pos.y;
    const reborn = (v: { wx: number; wy: number }, r: number) => { const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * r; v.wx = px + Math.cos(a) * d; v.wy = py + Math.sin(a) * d; };
    for (const im of this.smoke) {
      const v = im.getData('v');
      if (v.wx === undefined) reborn(v, v.rise ? 18 : 26);
      v.wx += v.sx * dt; v.wy += v.sy * dt;
      if (v.rise) {
        v.z += v.rise * dt; v.life = (v.life ?? Math.random()) + dt / v.span;
        const t = v.life % 1; im.setAlpha(v.peak * Math.sin(Math.PI * t));
        if (v.life >= 1) { v.life = 0; v.z = Math.random() * 1.5; reborn(v, 30); }
      }
      if (Math.hypot(v.wx - px, v.wy - py) > 32) reborn(v, v.rise ? 18 : 26);
      const p = iso(v.wx, v.wy, v.z ?? 1); im.setPosition(p.x, p.y);
    }
  }


  update(now: number, dms: number) {
    this.driftSmoke(dms / 1000);
    this.placeCanal();
    this.moveTraffic(Math.min(0.05, dms / 1000));
    const mc = this.cameras.main.id;   // overlays live on the screen-space camera only
    if (this.vEdges.length) {
      const W = this.scale.width, H = this.scale.height, d = Math.min(W, H) * 0.62;
      const [tl, tr, br, bl] = this.vEdges;
      for (const e of this.vEdges) e.cameraFilter = mc;
      tl.setRotation(0).setPosition(0, 0).setDisplaySize(d, d);
      tr.setRotation(Math.PI / 2).setPosition(W, 0).setDisplaySize(d, d);
      br.setRotation(Math.PI).setPosition(W, H).setDisplaySize(d, d);
      bl.setRotation(-Math.PI / 2).setPosition(0, H).setDisplaySize(d, d);
    }
    for (const o of this.paper) { o.cameraFilter = mc; o.setSize(this.scale.width, this.scale.height); if ('setDisplaySize' in o) o.setDisplaySize(this.scale.width, this.scale.height); }
    if (this.cornerGlow.length) {
      const W = this.scale.width, H = this.scale.height, d = Math.min(W, H) * 0.55, [l, r] = this.cornerGlow;
      l.cameraFilter = mc; r.cameraFilter = mc;
      l.setPosition(0, H).setDisplaySize(d, d).setFlipX(false);
      r.setPosition(W - d, H).setDisplaySize(d, d).setFlipX(true);
    }
    const dt = Math.min(0.05, dms / 1000);
    const mag = Math.min(1, this.joyVec.length());
    if (mag > 0.12 && !this.starting && !this.inWorkshop) {
      // metres per second → screen px this frame (iso: a metre east is T/2 across, T/4 down)
      const pxPerM = T * 0.56, v = this.joyVec.clone().normalize().scale(SPEED * pxPerM * dt * Math.min(1, (mag - 0.12) / 0.6 + 0.35));
      this.move(v.x, v.y);
      this.walkT += dt * (6 + 5 * mag);
      this.setHeroFrame(`walk${1 + (Math.floor(this.walkT) % 4)}`);
    } else { this.walkT = 0; this.setHeroFrame('idle'); }
    lastPos = { town: this.town, x: this.pos.x, y: this.pos.y };
    this.stream();

    const active = now >= this.flameBackAt;
    this.updateSense(now, active); this.updateStation(); this.fadeTower(); this.fadeLane();

    for (const n of this.npcs) {
      if (Math.hypot(n.x - this.pos.x, n.y - this.pos.y) > 55) { this.respawnNpc(n); continue; }
      const d = Math.hypot(n.tx - n.x, n.ty - n.y);
      if (d < 0.15) {
        if (n.img && n.type) n.img.setTexture(`${n.type}-${this.textures.exists(`${n.type}-${n.dir}-idle`) ? n.dir : 'se'}-idle`);
        const t = this.randomWalkable(n.x, n.y, 14); if (t) { n.tx = t[0]; n.ty = t[1]; }
        continue;
      }
      const step = Math.min(d, n.speed * dt), nx = n.x + (n.tx - n.x) / d * step, ny = n.y + (n.ty - n.y) / d * step;
      if (!this.blocked(nx, ny, 0.25) && RIVER.has(this.cellAt(nx, ny)) === RIVER.has(this.cellAt(n.x, n.y))) {
        const sx = (nx - n.x) - (ny - n.y), sy = (nx - n.x) + (ny - n.y);
        n.x = nx; n.y = ny; n.walkT += dt * 6;
        if (n.img && n.type) {
          n.dir = sy >= 0 ? 'se' : 'ne';
          const dd = this.textures.exists(`${n.type}-${n.dir}-idle`) ? n.dir : 'se', key = `${n.type}-${dd}-${NPC_POSES[1 + (Math.floor(n.walkT) % 4)]}`;
          if (n.img.texture.key !== key) n.img.setTexture(key);
          n.img.setFlipX(sx < 0);
        }
      } else { n.tx = n.x; n.ty = n.y; }
    }
    this.cull();
    this.place();
    this.updatePlace();
    this.updateShrine();
    this.updateDoors(mag > 0.12);

    this.joyG.clear();
    if (this.joyId >= 0) {
      const max = 70 * this.U;
      this.joyG.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.joyBase.x, this.joyBase.y, max)
        .fillStyle(0xffffff, 0.55).fillCircle(this.joyBase.x + this.joyVec.x * max, this.joyBase.y + this.joyVec.y * max, 26 * this.U);
    }
  }

  /** Camera culling: anything whose screen box is outside the view (plus a margin) is not drawn this frame. */
  private cullT = 0;
  private cull() {
    if (this.time.now < this.cullT) return;
    this.cullT = this.time.now + 120;
    const v = this.cameras.main.worldView, m = 200, view = new Phaser.Geom.Rectangle(v.x - m, v.y - m, v.width + 2 * m, v.height + 2 * m);
    for (const ch of this.chunks.values()) {
      const on = Phaser.Geom.Intersects.RectangleToRectangle(view, ch.box);
      ch.ground.setVisible(on); ch.extra.forEach(o => (o as Phaser.GameObjects.Image).setVisible(on));
      for (const i of this.bChunks.get(ch.key) ?? []) { const b = this.blds[i]; if (b.box) b.inView = Phaser.Geom.Intersects.RectangleToRectangle(view, b.box); }
    }
  }

  /** The street you are on, in a small label (the nearest street name within 30 m). */
  private placeT = 0;
  private updatePlace() {
    if (!this.placeLabel || this.time.now < this.placeT) return;
    this.placeT = this.time.now + 500;
    let best = '', bd = 30;
    for (const l of this.tf.labels) { const d = Math.hypot(l.x - this.pos.x, l.y - this.pos.y); if (d < bd) { bd = d; best = l.n; } }
    if (best !== this.lastPlace) { this.lastPlace = best; this.placeLabel.textContent = best; this.placeLabel.classList.toggle('show', !!best); }
  }

  // ---------- shop doors ----------
  /** Walking into a lit doorway (moving toward the shop, not just past it) takes you inside. */
  private lastMove = { x: 0, y: 0 };
  private updateDoors(walking: boolean) {
    if (this.starting || this.inWorkshop) return;
    const k = `${Math.floor(this.pos.x / CH)},${Math.floor(this.pos.y / CH)}`;
    let near: Door | null = null, nd = 99;
    for (const dk of [k, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => `${Math.floor(this.pos.x / CH) + a},${Math.floor(this.pos.y / CH) + b}`)])
      for (const dr of this.dChunks.get(dk) ?? []) { const d = Math.hypot(this.pos.x - dr.x, this.pos.y - dr.y); if (d < nd) { nd = d; near = dr; } }
    if (nd > 2.5) this.doorArmed = true;
    if (!near || nd > 0.9 || !walking || !this.doorArmed) return;
    const mv = Math.hypot(this.lastMove.x, this.lastMove.y) || 1;
    if ((this.lastMove.x * near.dx + this.lastMove.y * near.dy) / mv < 0.55) return;
    this.doorArmed = false;
    this.joyId = -1; this.joyVec.set(0, 0);
    this.cameras.main.fadeOut(180, 0, 0, 0);
    const out = { x: near.x - near.dx * 1.2, y: near.y - near.dy * 1.2 };
    this.time.delayedCall(200, () => this.scene.start(paintedRoom(near!.poi) ? 'painted-shop' : 'interior', { poi: near!.poi, frontage: near!.frontage, doorOut: this.walkable(out.x, out.y) ? out : { x: near!.x, y: near!.y } }));
  }

  // ---------- menus: the street goes quiet behind any of them ----------
  private menuCheckAt = 0; private menuWas = false;
  /** True while a menu, minigame, dialogue or other full-screen overlay is up (any present or future one). */
  private menuOpen(now: number): boolean {
    if (this.inWorkshop || this.starting || !this.input.enabled || !this.scene.isActive()) return this.quietNow(true);
    if (now < this.menuCheckAt) return this.menuWas;
    this.menuCheckAt = now + 250;
    const vw = window.innerWidth, vh = window.innerHeight;
    let open = !!document.querySelector('[data-menu]');
    if (!open) for (const el of Array.from(document.body.children) as HTMLElement[]) {
      if (el.tagName === 'CANVAS' || el.tagName === 'SCRIPT' || el.id === 'game' || el.querySelector(':scope > canvas')) continue;   // the game itself
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
      const r = el.getBoundingClientRect(); if (r.width * r.height > vw * vh * 0.5) { open = true; break; }
    }
    return this.quietNow(open);
  }
  private quietNow(open: boolean): boolean {
    if (open && !this.menuWas) stopVoice();   // cut off a greeting already under way
    if (!open && this.menuWas && this.sensei) this.sensei.said = true;   // no repeat the moment you come back out
    this.menuWas = open; return open;
  }

  // ---------- the shrine ----------
  private shrineArmed = true;
  private updateShrine() {
    const sp = (this.tf.shrine as { path?: number[] } | null)?.path;
    let inside: boolean, away: boolean;
    if (sp) {   // anywhere across the gate path, a couple of steps in past the torii
      const onPath = this.pos.x >= sp[0] - 0.2 && this.pos.x <= sp[2] + 0.2;
      inside = onPath && this.pos.y < sp[3] - 1.4 && this.pos.y > sp[1] - 1; away = !onPath || this.pos.y > sp[3] - 0.3;
    } else {
      const d = Math.hypot(this.pos.x - this.shrineDoor.x, this.pos.y - this.shrineDoor.y); inside = d < 0.9; away = d > 2.5;
    }
    if (away) this.shrineArmed = true;
    if (inside && this.shrineArmed && !this.starting && !this.inWorkshop) { this.shrineArmed = false; void this.enterShrine(); }
  }
  private async enterShrine() {
    this.inWorkshop = true; this.joyId = -1; this.joyVec.set(0, 0); this.input.enabled = false;
    const { shrineMenu } = await import('../learn/shrineMenu');
    const { ofudaWorkshop } = await import('../learn/workshop');
    const { addOfuda } = await import('../learn/ofuda');
    const { recordWorkshop } = await import('../learning/session');
    for (;;) {
      const c = await shrineMenu(this.town);
      if (c === 'leave') break;
      const r = await ofudaWorkshop(this.town, c);
      recordWorkshop(r.evidence);
      if (!r.quit && r.made.length) addOfuda(r.made, this.town, c === 'make');
    }
    this.refreshTown();
    this.input.enabled = true; this.inWorkshop = false;
  }

  // ---------- the spirit compass: he hides in an ordinary object; the needle leads you there and you choose to fight or not ----------
  /** Objects in the play area he could hide in, each with room to stand beside it. */
  hideouts(): Hideout[] {
    const out: Hideout[] = [], cn = this.tf.canal, gd = cn?.grid;
    const add = (x: number, y: number, what: string, lift: number) => {
      const zm = this.floorZ(x, y) + lift * 0.5;                        // never behind a building, where you couldn't see him
      if (this.blds.some(b => { const [f, near] = this.inFront(b, x - y, x + y); return f === 1 && near - (x + y) < 2 * (b.h - zm); })) return;
      let level: boolean | null = null;                                 // standing room next to it, on the street or down by the water
      for (let a = 0; a < 8 && level === null; a++) {
        const sx = x + Math.cos(a * Math.PI / 4) * 1.5, sy = y + Math.sin(a * Math.PI / 4) * 1.5, v = this.cellAt(sx, sy);
        if (!this.inPlayArea(sx, sy) || v === C.stairs || !(v === C.promenade || (WALKABLE.has(v) && !RIVER.has(v)))) continue;
        level = v === C.promenade;
      }
      if (level !== null) out.push({ town: this.town, x, y, what, low: level, lift });
    };
    for (const [k, x, y] of this.tf.objects ?? []) { const o = this.objs()[k]; if (o?.hide) add(x, y, o.hide, o.lift ?? 1); }
    if (cn && gd) {
      for (const [x, y] of gd.lamps ?? []) add(x, y, 'street lamp', 4.2);
      for (const [x, y, k] of gd.furn ?? []) add(x, y, ['street lamp', 'street lamp', 'row of bikes', 'vending machine', 'menu board'][k] ?? 'street lamp', k === 3 ? 1.2 : 0.7);
      for (const [x, y, d, w] of gd.stalls ?? []) add(x + d / 2, y + w / 2, 'food stall', 1.2);
      for (let x = Math.ceil(cn.x0 / 6) * 6; x < cn.x1; x += 6) for (const bank of [-1, 1]) {      // the same rule that places the river-walk trees and pots
        const yy = this.canalY(x + 0.5) + bank * (cn.water + cn.walk - 1.1), kind = Math.floor(hash(x * 17 + bank * 5) * 4);
        if (this.bridgeAt(x + 0.5, this.canalY(x)) || this.cellAt(x, Math.floor(yy)) !== C.promenade) continue;
        if (kind === 0) add(x + 0.5, yy, 'tree', 1.8); else if (kind === 2) add(x + 0.5, yy, 'flower planter', 0.5);
      }
    }
    if (!out.length) out.push({ town: this.town, x: this.tf.flame[0], y: this.tf.flame[1], what: 'shadows', low: false, lift: 0.6 });
    return out;
  }
  private hide() {
    const all = this.hideouts(), far = (h: Hideout) => Math.hypot(h.x - this.pos.x, h.y - this.pos.y), last = hideout;
    const good = all.filter(h => far(h) > 25 && far(h) < 120 && !(last && last.x === h.x && last.y === h.y));
    const kinds = [...new Set(good.map(h => h.what))], what = kinds[Math.floor(Math.random() * kinds.length)];      // every kind of object is as likely as another
    const pool = good.filter(h => h.what === what); hideout = (pool.length ? pool : all)[Math.floor(Math.random() * (pool.length || all.length))];
  }
  /** How far along this town is; looked up again whenever the street opens or a lesson ends. */
  private prog: TownState | null = null;
  private refreshTown() {
    const T = this.prog = townNow(this.town), el = this.sense; if (!el) return;
    const gold = T.phase === 'cleared' && !T.calling;
    el.classList.toggle('gold', gold); el.classList.toggle('boss', T.phase === 'boss'); el.style.setProperty('--ring', `${Math.round(T.ring * 360)}deg`);
    const note = settings.playtest ? 'Playtest mode: progress isn’t saved' : T.phase === 'learning' ? `${T.held} of ${T.total} mastered` : T.phase === 'boss' ? 'The great spirit is here' : T.fading.length ? `Cleared · ${T.fading.length} fading` : T.perfect ? 'Perfected' : 'Cleared';
    el.querySelector('small')!.textContent = note;
  }
  /** In a cleared town nothing hides unless words are fading or you go looking for a fight. */
  private roused = false;
  private wantsSpirit() { const T = this.prog; return !T || T.phase !== 'cleared' || T.calling || this.roused; }
  // ---------- the station: on its own corner lot at the south end of the side street ----------
  private station: { x: number; y: number; x0: number; x1: number; y0: number; y1: number } | null = null; private stationArmed = true;
  private makeStation() {
    const lot = this.tf.station; const key = `station-${this.town}`; if (!lot || !this.textures.exists(key)) return;      // its own lot in the block, flush with the shopfronts
    const [x0, y0, x1, y1] = lot; this.station = { x: x1 + 0.6, y: (y0 + y1) / 2, x0, x1, y0, y1 };
    const p = iso(x1, y1, 0), im = this.add.image(p.x, p.y, key).setOrigin(0.5495, 0.985).setDepth(depthOf(x1 - 0.6, y1 - 0.3)); im.setScale(6.71 / 3 * (y1 - y0) * T / 2 / im.width);
  }
  private inStation(x: number, y: number) { const s = this.station; return !!s && x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1; }
  private updateStation() {
    const s = this.station; if (!s) return; const { x, y } = this.pos; if (Math.hypot(x - s.x, y - s.y) > 2.6) this.stationArmed = true;
    if (x < s.x1 + 0.9 && x > s.x1 - 0.2 && y > s.y0 - 0.5 && y < s.y1 + 0.5 && this.stationArmed && this.lastMove.x < 0 && !this.starting && !this.inWorkshop) { this.stationArmed = false; this.joyId = -1; this.joyVec.set(0, 0); this.underground(); }
  }
  /** Down the stairs into the town's own station. */
  private underground() {
    const st = TOWN_STATION[this.town]?.st; if (!st) { void this.openMap(); return; }
    this.starting = true; getUI().banner(null); this.cameras.main.fadeOut(260, 0, 0, 0); this.time.delayedCall(280, () => this.scene.start('rail', { st, dest: this.trip }));
  }
  private trip?: Route;
  private async phone() { if (this.starting || this.inWorkshop) return; this.inWorkshop = true; this.joyId = -1; this.joyVec.set(0, 0); try { this.trip = await phoneApp(this.town) ?? this.trip; } finally { this.inWorkshop = false; } }
  private async openMap(first = false) {
    this.inWorkshop = true; let go = '';
    try { const a = await travelMap(this.town, first); if (first) setTown(this.town); if (a.startsWith('go:')) go = a.slice(3); } finally { this.inWorkshop = false; }
    if (go) { this.starting = true; hideout = null; lastPos = null; getUI().banner(null); this.cameras.main.fadeOut(320, 0, 0, 0); this.time.delayedCall(340, () => this.scene.start('street', { town: go })); }
  }
  private async compassTap() {
    if (this.starting || this.inWorkshop || !this.prog) return;
    this.inWorkshop = true; this.joyId = -1; this.joyVec.set(0, 0);
    const pick = await compassCard(this.town, this.prog, !!hideout || !!this.flameBackAt && this.time.now < this.flameBackAt);
    this.inWorkshop = false;
    if (pick === 'map') await this.openMap();
    if (pick === 'hunt') { this.roused = true; this.flameBackAt = 0; if (!hideout) this.hide(); }
  }
  private makeSense() {
    const el = this.sense = document.createElement('div'); el.className = 'sense';
    el.innerHTML = '<div class="dial"><i class="needle"></i><i class="core"></i></div><div class="says"><span></span><small></small></div>'; document.body.appendChild(el);
    el.querySelector('.dial')!.addEventListener('click', () => void this.compassTap()); this.roused = false; this.refreshTown();
    if (purseNow().inside) setPurse({ inside: null });      // the game was closed underground: start clean
    this.trip = undefined; const ph = phoneButton(() => void this.phone()); this.events.once('shutdown', () => ph.remove());
    const b = this.senseBtn = document.createElement('button'); b.className = 'sense-btn mg-panel'; document.body.appendChild(b);
    b.addEventListener('click', () => void this.inspect());
    this.events.once('shutdown', () => { el.remove(); b.remove(); this.sense = undefined; this.senseBtn = undefined; });
    if (hideout && hideout.town !== this.town) hideout = null;
    if (this.flameBackAt) hideout = null;
  }
  private updateSense(now: number, active: boolean) {
    const el = this.sense, btn = this.senseBtn, gl = this.senseGlow; if (!el || !btn || !gl) return;
    const wants = this.wantsSpirit(); if (active && wants && !hideout) this.hide();
    if (!wants && hideout) hideout = null;
    if (active && wants && this.flameBackAt && !this.announced) { this.announced = true; getUI().banner('Something is stirring again. Follow the compass.'); }
    const h = active ? hideout : null, busy = this.starting || this.inWorkshop;
    el.classList.toggle('quiet', !h); el.style.visibility = this.starting ? 'hidden' : '';
    if (!h) {
      btn.classList.remove('show'); gl.setVisible(false);
      const go = active && !wants && !busy ? this.station : null; el.classList.toggle('quiet', !go);
      if (!go) { this.senseSay('Quiet'); return; }
      const g = iso(go.x, go.y, this.floorZ(go.x, go.y)); el.style.setProperty('--a', `${Math.atan2(g.y - this.player.y, g.x - this.player.x) * 180 / Math.PI + 90}deg`); el.style.setProperty('--n', '0.2'); el.style.setProperty('--p', '2.4s');
      this.senseSay('To the station'); return;
    }
    const z = this.floorZ(h.x, h.y), d = Math.hypot(h.x - this.pos.x, h.y - this.pos.y), sameLevel = Math.abs(z - this.playerZ()) < 0.8, near = Phaser.Math.Clamp(1 - (d - 3) / 70, 0, 1);
    const q = iso(h.x, h.y, z), ang = Math.atan2(q.y - this.player.y, q.x - this.player.x) * 180 / Math.PI + 90;
    const here = d < 4 && sameLevel, shake = Math.sin(now / 60) * (4 + near * 5);
    el.style.setProperty('--a', `${here ? (now * 0.6) % 360 : ang + shake}deg`); el.style.setProperty('--n', near.toFixed(2)); el.style.setProperty('--p', `${(1.7 - near * 1.3).toFixed(1)}s`);
    this.senseSay(here ? 'It’s right here' : `${d < 14 ? 'Very close' : d < 35 ? 'Close' : d < 70 ? 'Getting warmer' : 'Faint'}${sameLevel ? '' : h.low ? ' · down by the water' : ' · up on the street'}`);
    // the object itself gives him away once you're close
    const g0 = iso(h.x, h.y, z + h.lift), show = d < 9;
    gl.setVisible(show); if (show) gl.setPosition(g0.x, g0.y).setDepth(depthOf(h.x + 1.2, h.y + 1.2)).setScale(HERO_PX / 48 * (1 + 0.2 * Math.sin(now / 90) + 0.14 * Math.sin(now / 37))).setAlpha(0.5 + 0.5 * (1 - d / 9));
    const can = d < 2.6 && sameLevel && !busy;
    if (can) btn.textContent = this.prog?.phase === 'boss' ? `Face what is in the ${h.what}` : `Look closer at the ${h.what}`;
    if (can && !btn.classList.contains('show')) getUI().banner(null);
    btn.classList.toggle('show', can);
  }
  /** Test harness: put him somewhere. */
  __set(h: Hideout) { hideout = h; }
  private senseSay(t: string) { if (t !== this.senseText) { this.senseText = t; this.sense!.querySelector('span')!.textContent = t; } }
  /** He's in there. Fight, or leave him be. */
  private async inspect() {
    const h = hideout; if (!h || this.starting || this.inWorkshop) return;
    this.inWorkshop = true; this.joyId = -1; this.joyVec.set(0, 0); this.senseBtn!.classList.remove('show');
    const el = document.createElement('div'); el.className = 'sense-ask'; el.dataset.menu = '1';
    el.innerHTML = `<div class="mg-panel"><p>${this.prog?.phase === 'boss' ? `The ${h.what} shakes. The great spirit of this town is inside, and it will ask you everything you learned here.` : `Something is hiding in the ${h.what}. It glows faintly in there, and it knows you’re here.`}</p><div><button class="mg-panel go">Draw it out and fight</button><button class="mg-panel">Leave it alone</button></div></div>`;
    document.body.appendChild(el);
    const fight = await new Promise<boolean>(r => el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => r(b.classList.contains('go')))));
    el.remove(); this.inWorkshop = false;
    if (!fight) return;
    this.starting = true;
    const dx = this.pos.x - h.x, dy = this.pos.y - h.y, L = Math.hypot(dx, dy) || 1;                       // he bursts out on your side of the object
    this.flamePos = { x: h.x + dx / L * 0.7, y: h.y + dy / L * 0.7 }; const q = iso(this.flamePos.x, this.flamePos.y, this.floorZ(h.x, h.y));
    // whoever it is this time jumps out of the thing it was hiding in
    const foe = this.prog?.phase === 'boss' ? bossOf(this.town) ?? nextFoe(this.town) : nextFoe(this.town); this.foe = foe.art;
    if (this.textures.exists(`${foe.art}-idle`)) { const k = HERO_PX * (foe.says ? 1.7 : 1.05); this.flameBody!.setTexture(`${foe.art}-idle`).setOrigin(0.5, 0.95); this.flameBody!.setScale(k / this.flameBody!.height); (this.flame.list[0] as Phaser.GameObjects.Image).setTint(foe.glow); }
    this.flame.setPosition(q.x, q.y).setVisible(true).setScale(0.05); this.senseGlow!.setVisible(false);
    this.tweens.add({ targets: this.flame, scale: 1, duration: 420, ease: 'Back.easeOut' });
    this.time.delayedCall(520, () => { hideout = null; this.startEncounter(); });
  }

  private startEncounter() {
    this.starting = true; this.joyId = -1; this.joyVec.set(0, 0);
    getUI().banner(null);
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(this.flame.x, this.flame.y - 20, 450, 'Sine.easeInOut');
    cam.zoomTo(cam.zoom * 1.8, 650, 'Sine.easeIn');
    this.time.delayedCall(500, () => cam.flash(250, 255, 240, 220));
    this.time.delayedCall(720, () => this.scene.start('combat', { town: this.town, boss: this.prog?.phase === 'boss', foe: this.foe }));
  }
}

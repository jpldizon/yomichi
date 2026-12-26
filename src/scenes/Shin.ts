import * as Phaser from 'phaser';
import { getUI } from '../ui/instance';
import { at as idx, SANYO, station } from '../world/rail';
import { say } from '../audio/voice';
import { purseNow, setPurse } from '../world/purse';
import { kiosk } from '../ui/shinPanels';
import { R, speak, stopBar, type RailKey } from '../ui/railPanels';
import type { Pt } from '../world/paintedRooms';
import { F, RailScene, type RoomShape } from './Rail';

// The Shinkansen: the platform with its bento stand, and the carriage, where you look for the seat on your ticket and watch
// the country go by. Everything a station needs (walking, signs, buttons) comes from the subway's scene.
const ROOMS: Record<'platform' | 'train', RoomShape> = {
  platform: { w: 1672, h: 941, hero: 150, zoom: 1.2, light: 0xffecd2, floor: [[50, 440], [60, 420], [278, 376], [366, 350], [480, 400], [900, 512], [1160, 590], [1618, 716], [1250, 902], [50, 462]],
    blocks: [[[182, 474], [214, 452], [364, 490], [366, 512], [326, 540], [196, 498]], [[372, 480], [400, 456], [476, 470], [476, 494], [450, 502]], [[612, 628], [648, 606], [820, 654], [822, 672], [782, 692], [628, 646]], [[890, 742], [912, 690], [1010, 672], [1160, 716], [1162, 760], [1060, 800]]],
    things: [['bench1', [[198, 486], [326, 530], [364, 500]]], ['bench2', [[630, 640], [782, 686], [820, 660]]], ['machine', [[370, 478], [452, 498], [474, 488]]], ['kiosk', [[896, 742], [1060, 794], [1156, 752]]]] },
  train: { w: 1774, h: 887, hero: 205, zoom: 1.02, light: 0xffeedc, floor: [[56, 482], [285, 392], [366, 412], [384, 466], [1400, 710], [1525, 738], [1600, 750], [1702, 774], [1502, 862], [1402, 838], [1396, 776], [340, 522], [66, 494]],
    blocks: [], things: [0, 1, 2, 3, 4].map(i => [`front${i}`, [[114 + [0, 240, 506, 762, 1024][i], 520 + [0, 63, 130, 192, 253][i]], [336 + [0, 240, 506, 762, 1024][i], 575 + [0, 63, 130, 192, 253][i]]]] as [string, Pt[]]) },
};
/** Where two of the train's doors open: the doorway, the platform gate in front of it, where you stand. */
const DOORS: { way: [Pt, Pt, Pt, Pt]; gate: [Pt, Pt, Pt, Pt]; at: Pt; tag: [Pt, Pt, Pt, Pt] }[] = [
  { way: [[627, 242], [662, 251], [662, 412], [627, 403]], gate: [[597, 326], [707, 353], [707, 430], [597, 397]], at: [632, 440], tag: [[521, 322], [566, 334], [566, 354], [521, 342]] },
  { way: [[1308, 421], [1342, 430], [1342, 602], [1308, 593]], gate: [[1267, 505], [1386, 535], [1386, 621], [1267, 588]], at: [1296, 640], tag: [[1181, 502], [1236, 517], [1236, 541], [1181, 526]] }];
const WIN: [number, number, number, number][] = [[333, 189, 98, 101], [512, 231, 105, 104], [706, 276, 108, 107], [906, 321, 112, 108], [1110, 368, 116, 109], [1322, 417, 121, 109]];
const ENDS: { at: Pt; scr: [Pt, Pt, Pt, Pt] }[] = [{ at: [170, 446], scr: [[98, 108], [199, 78], [199, 131], [98, 156]] }, { at: [1620, 772], scr: [[1578, 396], [1696, 423], [1696, 470], [1578, 446]] }];
const seatAt = (k: number, s: 'D' | 'E'): Pt => [(s === 'D' ? 418 : 470) + 203 * k, (s === 'D' ? 424 : 398) + 49.5 * k];
const aisle = (k: number): Pt => [462 + 203 * k, 506 + 49.5 * k];
/** Seconds for each stretch (Osaka to Kobe, Okayama, Hiroshima, Kokura, Hakata), about as long against each other as the real ones. */
const LEGS = [22, 34, 38, 48, 24];
type View = 'city' | 'town' | 'fields' | 'sea' | 'tunnel';
/** What is outside, heading west: the Rokko tunnels before Kobe, the Inland Sea past Hiroshima, the undersea tunnel before Kokura. */
const OUTSIDE: [number, View][][] = [[[0.45, 'city'], [0.6, 'town'], [1, 'tunnel']], [[0.2, 'tunnel'], [0.4, 'town'], [0.8, 'fields'], [1, 'city']], [[0.2, 'city'], [0.45, 'fields'], [0.6, 'tunnel'], [0.8, 'town'], [1, 'city']], [[0.12, 'city'], [0.25, 'tunnel'], [0.52, 'sea'], [0.68, 'fields'], [0.8, 'town'], [1, 'tunnel']], [[0.3, 'city'], [0.55, 'tunnel'], [0.75, 'fields'], [1, 'city']]];
const LAYERS: Record<View, string[]> = { city: ['sky', 'far', 'city', 'posts'], town: ['sky', 'far', 'hills', 'town', 'posts'], fields: ['sky', 'far', 'hills', 'fields', 'posts'], sea: ['sky', 'far', 'sea', 'posts'], tunnel: ['tunnel'] };
const PACE: Record<string, number> = { sky: 5, far: 26, hills: 95, sea: 60, city: 240, town: 400, fields: 520, tunnel: 1900, posts: 2300 };
const STOP = 7, BOARDING = 15;
const NAME: Record<string, string> = { xo: 'osaka', xk: 'kobe', xy: 'okayama', xh: 'hiroshima', xr: 'kokura', xf: 'hakata' };
const plain = (k: RailKey) => R(k).ja.replace(/\{[^}]*\}/g, '');
interface Trip { st: string; dir: 0 | 1; phase: 'open' | 'run'; t: number; from: string }
let trip: Trip | null = null, seated: number | null = null, reclined = false;

export class ShinScene extends RailScene {
  private car = 16; private views: Record<string, Phaser.GameObjects.TileSprite> = {}; private talk = Promise.resolve<unknown>(undefined); private zoomed = 0; private tagEl?: HTMLDivElement; private tagKey = '';
  constructor() { super('shin'); }
  protected override art(k: string) { return `rail-${k.replace(/^platform/, 'splat').replace(/^train/, 'scar')}`; }
  override init(d: { place?: 'platform' | 'train'; st: string; dir?: 0 | 1; at?: Pt; car?: number }) {
    super.init({ ...d, inGates: true }); this.R = ROOMS[this.place as 'platform' | 'train']; this.car = d.car ?? 16; this.views = {}; this.zoomed = 0; this.tagKey = ''; this.legs = []; this.talk = Promise.resolve();
    const s = d.at ?? (this.place === 'platform' ? [262, 404] as Pt : ENDS[0].at); this.pos = { x: s[0], y: s[1] }; this.phase = 'open'; this.t = 0; this.slide = 0; this.open = 1;
    if (this.place === 'platform') { trip = null; seated = null; reclined = false; this.open = this.next() ? 1 : 0; }
    else { trip ??= { st: this.st, dir: this.dir, phase: 'open', t: 0, from: this.st }; this.st = trip.st; this.dir = trip.dir; this.phase = trip.phase; this.t = trip.t; }
  }
  override preload() {
    const load = (k: string) => { const key = this.art(k); if (!this.textures.exists(key)) this.load.image(key, `art/rail/${key.slice(5)}.webp`); };
    load(this.place); for (const [k] of this.R.things) load(`${this.place}-${k}`); if (this.place === 'platform') load('train'); else Object.keys(PACE).forEach(k => load(`view-${k}`));
  }
  override create() {
    if (this.place === 'train') { const tilt = Math.atan(0.232); for (const k of ['sky', 'far', 'hills', 'sea', 'city', 'town', 'fields', 'tunnel', 'posts']) this.views[k] = this.add.tileSprite(862, 352, 1330, 176, `rail-view-${k}`).setTileScale(0.8, 0.8).setRotation(tilt).setDepth(-20).setAlpha(0); this.look2(1); }
    super.create(); if (this.place === 'platform') this.drawDoors(); else this.fx.setDepth(-12);
    if (this.place === 'platform' && this.next()) this.time.delayedCall(900, () => void speak(this.dir ? 'SP_NOW_E' : 'SP_NOW', 'vv-aoyama'));
    this.events.once('shutdown', () => this.tagEl?.remove());
  }
  // ---------- the platform ----------
  protected override makeTrain() { /* it is in the painting */ }
  protected override makePeople() { /* waiting for their own faces */ }
  private carAt(door: number) { return door ? 16 : 15; }
  private drawDoors() {
    if (this.open < 0.02) return; const v = (q: Pt[]) => q.map(p => new Phaser.Math.Vector2(p[0], p[1])), mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], g = this.add.graphics().setDepth(1);
    for (const { way, gate: [tl, tr, br, bl] } of DOORS) {
      const P = (u: number, w: number) => mix(mix(tl, tr, u), mix(bl, br, u), w); g.fillStyle(0xd6bfb1).fillPoints(v([P(0, 0), P(1, 0), P(1, 0.84), P(0, 0.84)]), true).fillStyle(0x2a2126).fillPoints(v([P(0, 0.84), P(1, 0.84), P(1, 1), P(0, 1)]), true);
      const [a, b, c, d] = way, uv: Pt[] = [[210, 210], [278, 190], [278, 402], [210, 428]]; this.add.mesh2d(0, 0, this.art('train'), [d, c, b, a].flatMap((p, i) => [p[0], p[1], uv[3 - i][0] / 1774, uv[3 - i][1] / 887]), [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(1.05);
      this.add.graphics().setDepth(1.06).lineStyle(2.5, 0x2a1f26).strokePoints(v(way), true);
      for (const [s, e] of [[0, 0.5], [1, 0.5]]) { const x = s + (e - s) * 0.14, c2 = [P(s, 1), P(x, 1), P(x, 0), P(s, 0)], u = [P(e - (x - s), 1), P(e, 1), P(e, 0), P(e - (x - s), 0)]; this.add.mesh2d(0, 0, this.art('platform'), c2.flatMap((p, i) => [p[0], p[1], u[i][0] / 1672, u[i][1] / 941]), [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(1.1); }
    }
  }
  protected override makeSigns() {
    const text = (g: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, col: string, al: CanvasTextAlign = 'center', max?: number) => { g.font = `700 ${px}px ${F}`; g.textAlign = al; g.fillStyle = col; g.fillText(t, x, y, max); };
    if (this.place === 'platform') {
      const T = purseNow().shin, end = this.dir ? '東京' : '博多', on = !!this.next(), dep = T?.from === this.st ? T.dep : '', no = T?.from === this.st ? T.no : 0;
      this.write([[640, 186], [907, 249], [907, 297], [640, 230]], `sb-${this.st}-${this.dir}-${no}-${dep}`, 1100, 200, g => { g.fillStyle = '#120f14'; g.fillRect(0, 0, 1100, 200); (['SB_TRAIN', 'SB_TIME', 'SB_TO', 'SB_TRACK'] as RailKey[]).forEach((k, i) => text(g, plain(k), [170, 480, 730, 970][i], 30, 32, '#d8d2c8')); const r = on ? [`のぞみ${no ? ` ${no}号` : ''}`, dep || '--:--', end, this.st === 'xo' ? '20' : '14'] : ['のぞみ', plain('SB_STOPS').slice(0, 0) + '到着', station(this.st).ja, this.st === 'xo' ? '25' : '15']; r.forEach((q, i) => text(g, q, [170, 480, 730, 970][i], 92, 58, ['#ffa53a', '#8dffb0', '#ffa53a', '#ffe9a8'][i], 'center', 300)); if (on) text(g, `${plain('SB_STOPS')}　${(this.dir ? ['小倉', '広島', '岡山', '新神戸', '新大阪', '京都', '名古屋'] : ['新神戸', '岡山', '広島', '小倉']).join('・')}`, 550, 164, 34, '#ffa53a', 'center', 1060); }, -3);
      DOORS.forEach((d, i) => this.write(d.tag, `sd-${this.carAt(i)}`, 260, 120, g => { g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, 260, 120); g.fillStyle = '#1d3f8c'; g.fillRect(0, 0, 260, 14); text(g, `${this.carAt(i)}号車`, 130, 68, 72, '#1b1b22'); }, 1.2));
      this.write([[343, 158], [390, 151], [390, 232], [343, 230]], 'sp-poster', 300, 460, g => { text(g, '山陽新幹線', 150, 40, 42, '#1d3f8c'); g.fillStyle = '#2a5caa'; g.fillRect(56, 78, 14, 350); SANYO.stops.forEach((q, k) => { const y = 84 + k * 67; g.beginPath(); g.arc(63, y, 11, 0, 7); g.fillStyle = q.id === this.st ? '#ffc24a' : '#fff'; g.fill(); text(g, q.ja, 92, y + 1, 36, '#1b1b22', 'left'); }); }, -9); return;
    }
    WIN.forEach(([x, y, w], k) => { const cx = x + w + 38, cy = y + 34; this.write([[cx - 22, cy - 15], [cx + 22, cy - 5], [cx + 22, cy + 21], [cx - 22, cy + 11]], `sr-${this.row(k)}`, 220, 130, g => { g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, 220, 130); text(g, `${this.row(k)}`, 110, 46, 74, '#1b1b22'); text(g, 'D・E', 110, 102, 40, '#1d3f8c'); }, -4); });
    this.screens();
  }
  /** Row 1 is always at the Hakata end of the car. */
  private row(k: number) { return this.dir ? 5 + k : 10 - k; }
  private ends: Phaser.GameObjects.GameObject[] = [];
  private screens() {
    this.ends.forEach(e => e.active && e.destroy()); this.ends = []; const nx = this.next(), t = this.phase === 'run' && nx ? `次は ${nx.ja}` : station(this.st).ja;
    ENDS.forEach(e => this.ends.push(this.write(e.scr, `se-${this.car}-${t}`, 420, 200, g => { g.fillStyle = '#120f14'; g.fillRect(0, 0, 420, 200); g.textAlign = 'center'; g.fillStyle = '#ffe9a8'; g.font = `700 62px ${F}`; g.fillText(`${this.car}号車`, 210, 56); g.fillStyle = '#ffa53a'; g.font = `700 58px ${F}`; g.fillText(t, 210, 142, 390); }, -4)));
  }
  protected override showBar() { if (this.bar) this.bar.innerHTML = stopBar(SANYO, this.st, this.dir, this.phase === 'run' ? this.next()?.id ?? null : null); if (this.R === ROOMS.train && this.fx) this.screens(); }
  protected override waitTrain() { /* it waits for you */ }

  // ---------- the ride ----------
  private leg() { const i = idx(SANYO, this.st); return this.dir ? i - 1 : i; }
  private say(k: RailKey) { const now = this.st + this.phase; this.talk = this.talk.then(() => this.scene.isActive() && this.st + this.phase === now && !this.fast ? new Promise<void>(r => { setTimeout(r, 25000); void say(R(k).ja, { speaker: 'vv-whitecul', onEnd: () => r() }); }) : undefined); }
  private outside(): View { const L = OUTSIDE[Math.max(0, Math.min(4, this.leg()))]; if (this.phase === 'open') return this.st === 'xk' ? 'fields' : 'city'; const k = Math.min(1, this.t / LEGS[this.leg()]), w = this.dir ? 1 - k : k; return (L.find(q => w <= q[0]) ?? L[L.length - 1])[1]; }
  private look2(rate: number) { const on = LAYERS[this.outside()]; for (const [k, s] of Object.entries(this.views)) { const to = on.includes(k) ? 1 : 0; s.setAlpha(s.alpha + (to - s.alpha) * rate); if (Math.abs(s.alpha - to) < 0.02) s.setAlpha(to); } }
  protected override ride(dt: number) {
    const f = this.fast && this.phase === 'run' ? 7 : 1, nx = this.next(), n = nx && NAME[nx.id], E = this.dir ? '_E' : ''; if (!this.busy) this.t += dt * f;
    if (this.phase === 'open') {
      this.speed = 0; const first = this.st === trip!.from, long = first ? BOARDING : STOP;
      if (nx && !(this.dir === 1 && this.st === 'xo')) { if (first && this.t > 5) this.once('dep', () => void speak(`SP_DEP${E}` as RailKey, 'vv-aoyama')); if (this.t > long - 3.5) this.once('door', () => void speak('SP_DOOR', 'vv-aoyama')); if (this.t > long) { this.phase = 'run'; this.t = 0; this.said.clear(); this.showBar(); } }
    } else {
      const D = LEGS[this.leg()]; this.speed = Math.min(1, this.t / 6, Math.max(0.03, (D - this.t) / 6)) * (this.fast ? 2 : 1); this.far += this.speed * dt;
      if (this.t > 1.5) this.once('next', () => { if (this.st === trip!.from) this.say(`SO_WELCOME${E}` as RailKey); this.say(`SO_NEXT${E}_${n}` as RailKey); });
      if (this.t > D - 5.5) this.once('arr', () => { this.say((n === 'hakata' ? 'SO_END' : `SO_ARR_${n}`) as RailKey); if (n === 'hakata' || n === 'osaka') this.say('SO_TIDY'); });
      if (this.t >= D && !this.busy) { this.st = nx!.id; this.phase = 'open'; this.t = 0; this.said.clear(); this.fast = false; document.querySelector('.ride-fast')?.classList.remove('on'); this.showBar(); }
    }
    Object.assign(trip!, { st: this.st, phase: this.phase, t: this.t }); this.look2(Math.min(1, dt * 5)); for (const [k, s] of Object.entries(this.views)) s.tilePositionX = this.far * PACE[k] / 0.8;
    const g = this.fx, near = this.phase === 'open' ? 1 : Math.max(0, 1 - this.t / 3.5, 1 - (LEGS[this.leg()] - this.t) / 3.5); g.clear();
    if (near > 0) WIN.forEach(([x, y, w, h], i) => { g.fillStyle(0xd9b98a, 0.8 * near).fillRect(x - 8, y - 14, w + 16, h + 30); const px = ((i * 260 - this.far * 900) % 520 + 520) % 520; if (px < w + 30) g.fillStyle(0x3a2e36, 0.8 * near).fillRect(x + px - 16, y - 14, 16, h + 30); });
    const z = seated === null ? 0 : 1; if (Math.abs(this.zoomed - z) > 0.002) this.zoomed += (z - this.zoomed) * Math.min(1, dt * 3); this.cameras.main.setFollowOffset(0, 0);
  }
  protected override layout() { super.layout(); this.base = this.cameras.main.zoom; }
  private base = 1;
  protected override put() {
    super.put(); if (this.place !== 'train' || !this.player) return; const c = this.cameras.main, z = this.zoomed; if (this.base) c.setZoom(this.base * (1 + 0.35 * z));
    if (seated !== null) { const [x, y, w, h] = WIN[Math.min(5, seated + 1)], t = purseNow().shin?.seat ?? 'E', s = seatAt(seated, t); this.player.setPosition(s[0], s[1]).setDepth(-5); const a = [this.pos.x, this.pos.y - this.R.hero * 1.12], b = [(x + w / 2 + s[0]) / 2, (y + h / 2 + s[1]) / 2 - 42]; c.centerOn(a[0] + (b[0] - a[0]) * z, a[1] + (b[1] - a[1]) * z); }
  }
  private sitDown(k: number) { seated = k; const p = aisle(k); this.pos = { x: p[0], y: p[1] }; this.pose(); }
  private pose() {
    const im = this.hero, sh = this.player.list[0] as Phaser.GameObjects.Ellipse; if (!im) return; sh.setVisible(seated === null);
    if (seated === null) { im.setCrop().setPosition(0, 2).setRotation(0); this.legs.forEach(l => l.destroy()); this.legs = []; return; }
    const key = ['ow-e-idle', 'ow-se-idle'].find(q => this.textures.exists(q))!, h = im.setTexture(key).setFlipX(false).height, w = im.width, k = this.R.hero / (h * 0.985); im.setScale(k).setCrop(0, 0, w, h * 0.6).setPosition(reclined ? -7 : 0, h * k * 0.4).setRotation(reclined ? -0.09 : 0);
    if (!this.legs.length) { // one drawing, bent at the hip and the knee
      const shin = this.add.image(41, 6, key).setOrigin(0.5, 0.8).setScale(k).setCrop(0, h * 0.79, w, h * 0.21), thigh = this.add.image(0, -4, key).setOrigin(0.5, 0.6).setScale(k).setCrop(0, h * 0.6, w, h * 0.2).setRotation(-1.25); for (const q of [shin, thigh]) { if (im.tintTopLeft !== undefined) q.setTint(this.R.light); this.player.addAt(q, 1); this.legs.push(q); }
    }
  }
  private legs: Phaser.GameObjects.Image[] = [];
  private quit(at: Pt) { const st = this.st, dir = this.dir; this.leave('shin', { place: 'platform', st, dir, at }); }
  private leave(key: string, d: Record<string, unknown>) { if (this.going) return; this.going = true; this.show([]); this.cameras.main.fadeOut(260, 0, 0, 0); this.time.delayedCall(280, () => this.scene.start(key, d)); }

  protected override look() {
    if (this.busy || this.going || this.path.length) return; const T = purseNow().shin, acts: [string, string, () => void][] = [], mv = this.joyVec; let tag = '';
    if (this.place === 'platform') {
      if (this.by([190, 396], 74) && mv.y < 0.1 && mv.length() > 0.1) { this.leave('rail', { place: 'hall', st: this.st, inGates: true, at: this.dir ? [3060, 1036] : [1700, 742] }); return; }
      if (this.by([960, 790], 120)) acts.push(['kiosk', '駅弁', () => void this.hold(async () => { const b = await kiosk(); if (b) getUI().toast(`You bought a ${b}`, 2200); })]);
      const d = DOORS.findIndex(q => this.by(q.at, 74)); if (d >= 0) tag = `${this.carAt(d)}号車`; if (d >= 0 && this.open > 0.8) acts.push([`on${d}`, 'Get on', () => this.leave('shin', { place: 'train', st: this.st, dir: this.dir, car: this.carAt(d), at: ENDS[d].at })]);
    } else if (seated !== null) {
      const end = this.phase === 'open' && this.st !== trip!.from && (!this.next() || this.st === 'xo');
      acts.push(['up', 'Stand up', () => { seated = null; reclined = false; this.pose(); }]); if (T?.bento) acts.push(['bento', 'Eat your ekiben', () => { getUI().toast(`You eat your ${T.bento} and watch the view`, 2600); setPurse({ shin: { ...T, bento: undefined } }); this.actKey = ''; }]);
      if (!end) acts.push([`re${reclined}`, reclined ? 'Seat back up' : 'Recline your seat', () => { reclined = !reclined; this.pose(); }]);
    } else {
      const e = ENDS.findIndex(q => this.by(q.at, 86)); if (e >= 0) {
        if (this.phase === 'open' && (this.st === trip!.from || !this.next() || this.st === 'xo')) acts.push([`off${e}`, 'Get off', () => this.quit(DOORS[this.car - 15].at)]);
        const to = this.car + (e ? 1 : -1) * (this.dir ? 1 : -1); if (to === 15 || to === 16) acts.push([`car${to}`, `Walk through to ${to}号車`, () => this.leave('shin', { place: 'train', st: this.st, dir: this.dir, car: to, at: ENDS[1 - e].at })]);
      }
      const k = [0, 1, 2, 3, 4, 5].filter(q => this.by(aisle(q), 74)).sort((a, b) => Math.abs(aisle(a)[0] - this.pos.x) - Math.abs(aisle(b)[0] - this.pos.x))[0];
      if (k !== undefined && e < 0) { tag = `${this.car}号車　${this.row(k)}番`; acts.push([`sit${k}`, 'Sit down', () => { if (!T || (T.car === this.car && T.row === this.row(k))) this.sitDown(k); else getUI().toast('This isn’t the seat on your ticket', 1800); }]); }
    }
    this.show(acts); if (tag !== this.tagKey) { this.tagKey = tag; this.tagEl?.remove(); this.tagEl = undefined; if (tag) { const e = this.tagEl = document.createElement('div'); e.className = 'near-sign shin-tag'; e.style.setProperty('--l', SANYO.color); e.innerHTML = `<b>${tag}</b>`; document.body.appendChild(e); } }
  }
  override update(t: number, ms: number) { if (seated !== null) this.joyVec.set(0, 0); super.update(t, ms); if (seated !== null && this.place === 'train' && !this.going) this.pose(); }
}

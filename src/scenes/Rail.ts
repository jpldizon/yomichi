import * as Phaser from 'phaser';
import { settings } from '../core/settings';
import { getUI } from '../ui/instance';
import { say } from '../audio/voice';
import CUTS from '../world/railCuts.json';
import { at as idx, dirTo, fare as priceOf, lineOf, nextStop, station, townAt, type Line, transferAt, type Route } from '../world/rail';
import { enter, enterShin, leave, leaveShin, purseNow, type Gate } from '../world/purse';
import { shinMachine, ticketButton } from '../ui/shinPanels';
import { adjustMachine, gateOk, gateScreen, J, phoneApp, phoneButton, R, speak, staffWindow, stopBar, ticketMachine, type RailKey } from '../ui/railPanels';
import { inside, lineAt, type Pt } from '../world/paintedRooms';
import { forgetPos } from './Town';

// The railway underground: the ticket hall, the platform and the train itself. One painting each serves every station;
// the game writes the names on the signs. You walk all of it, and nobody tells you which way to go.
type Place = 'hall' | 'platform' | 'train';
interface Room { w: number; h: number; /** the size the zoom goes by, when the room is longer than one view */ fit?: Pt; hero: number; zoom: number; floor: Pt[]; blocks: Pt[][]; things: [string, Pt[]][]; light: number }
const ROOMS: Record<Place, Room> = {
  hall: { w: 3475, h: 1158, fit: [1774, 887], hero: 158, zoom: 1.22, light: 0xffeed8, floor: [[70, 424], [140, 402], [325, 348], [378, 372], [632, 424], [707, 440], [768, 452], [937, 476], [1147, 530], [1196, 520], [1196, 545], [1272, 562], [1345, 580], [1412, 590], [1462, 608], [1490, 606], [1690, 658], [1870, 712], [1900, 715], [1957, 728], [2020, 742], [2048, 734], [2240, 782], [2250, 806], [2432, 852], [2472, 828], [2675, 896], [2738, 910], [2768, 902], [2823, 924], [2850, 918], [3078, 974], [3290, 1030], [3353, 1042], [3416, 1050], [3047, 1116], [2500, 1012], [1715, 846], [1085, 702], [70, 434]],
    blocks: [[[768, 440], [920, 440], [920, 486], [1040, 560], [1196, 630], [1196, 724], [1036, 724], [806, 530], [768, 490]]],
    things: [['gate0', [[812, 522], [838, 533], [915, 508]]], ['gate1', [[866, 567], [892, 579], [976, 550]]], ['gate2', [[920, 611], [946, 623], [1031, 594]]], ['gate3', [[972, 652], [1000, 665], [1089, 638]]], ['gate4', [[1039, 700], [1086, 715], [1184, 709]]]] },
  platform: { w: 1672, h: 941, hero: 162, zoom: 1.2, light: 0xffecd2, floor: [[46, 448], [62, 404], [272, 366], [384, 360], [392, 440], [462, 466], [560, 476], [572, 424], [690, 452], [976, 540], [972, 640], [1062, 660], [1136, 618], [1140, 598], [1590, 726], [1632, 740], [1210, 908]],
    blocks: [[[186, 470], [214, 452], [382, 492], [382, 520], [342, 540], [200, 494]], [[684, 652], [722, 628], [926, 680], [926, 706], [888, 738], [700, 680]]],
    things: [['bench1', [[200, 480], [340, 526], [376, 498]]], ['bench2', [[706, 668], [885, 726], [920, 692]]], ['machines', [[393, 430], [462, 454], [560, 464]]], ['pillar', [[978, 630], [1044, 646], [1128, 612]]]] },
  train: { w: 1774, h: 887, hero: 216, zoom: 1.02, light: 0xffeedc, floor: [[74, 438], [166, 416], [360, 462], [404, 462], [416, 452], [570, 492], [576, 512], [830, 574], [882, 572], [894, 574], [1040, 614], [1050, 630], [1330, 698], [1384, 694], [1540, 736], [1584, 748], [1590, 796], [1476, 836], [1100, 730], [700, 624], [320, 524], [90, 462]],
    blocks: [], things: [['bench0', [[26, 482], [314, 556]]], ['bench1', [[362, 570], [696, 660]]], ['bench2', [[758, 674], [1094, 764]]], ['bench3', [[1168, 782], [1492, 868]]], ['pole0', [[330, 554], [358, 556]]], ['pole1', [[667, 648], [695, 650]]], ['pole2', [[823, 579], [851, 581]]], ['pole3', [[1152, 774], [1180, 776]]]] },
};
const cut = CUTS as unknown as Record<string, Pt>;
/** Where each lane between the gates starts (street side) and ends (platform side). */
const LANES: [Pt, Pt][] = [0, 1, 2].map(i => [[822 + i * 54, 560 + i * 45], [982 + i * 54, 508 + i * 45]] as [Pt, Pt]);
/** The two ways down, each with its own stairs and escalator: where you step onto them, and where you come back up. */
const DOWN: { steps: Pt[]; near: Pt; up: Pt }[] = [{ steps: [[1590, 640], [1782, 694]], near: [1690, 716], up: [1700, 742] }, { steps: [[2962, 954], [3186, 1012]], near: [3070, 1024], up: [3060, 1036] }];
/** The platform doors that open: their glass panels, and where you stand to get on. */
const GATES: { q: [Pt, Pt, Pt, Pt]; at: Pt }[] = [{ q: [[790, 352], [905, 385], [905, 486], [790, 452]], at: [826, 506] }, { q: [[1202, 466], [1332, 505], [1332, 612], [1202, 575]], at: [1236, 640] }];
const DOORS: { q: [Pt, Pt, Pt, Pt]; at: Pt }[] = [{ q: [[420, 210], [578, 250], [570, 487], [415, 447]], at: [492, 482] }, { q: [[897, 325], [1055, 368], [1042, 612], [893, 570]], at: [964, 606] }, { q: [[1390, 455], [1546, 495], [1540, 735], [1384, 690]], at: [1458, 726] }];
const PANELS: { bar: [Pt, Pt, Pt, Pt]; scr: [Pt, Pt, Pt, Pt] }[] = [{ bar: [[414, 160], [550, 193], [550, 226], [414, 193]], scr: [[561, 196], [612, 208], [612, 243], [561, 231]] }, { bar: [[890, 279], [1020, 311], [1020, 345], [890, 313]], scr: [[1033, 312], [1084, 325], [1084, 361], [1033, 348]] }, { bar: [[1382, 401], [1517, 437], [1517, 470], [1382, 433]], scr: [[1530, 434], [1582, 447], [1582, 485], [1530, 472]] }];
const GLASS: Pt[][] = [[[224, 232], [364, 268], [364, 328], [224, 292]], [[628, 302], [832, 352], [832, 440], [632, 386]], [[1106, 432], [1322, 486], [1324, 564], [1108, 508]], [[440, 236], [486, 246], [486, 358], [440, 346]], [[514, 254], [556, 264], [556, 376], [514, 364]], [[912, 352], [956, 363], [956, 476], [912, 464]], [[990, 372], [1034, 383], [1034, 494], [990, 482]], [[1402, 476], [1450, 488], [1450, 600], [1402, 588]], [[1482, 495], [1528, 507], [1528, 618], [1482, 606]]];
const SEATS: Pt[] = [[222, 430], [318, 456], [626, 534], [744, 564], [1106, 652], [1204, 678], [1298, 702]];
const SIT = ['sleeper', 'mother2', 'headphones', 'lilac2', 'towel'], STAND = ['beige', 'gakuran', 'backpacker', 'grandpa2'];
/** How far down the carriage picture its doorways begin. */
const DOOR_TOP = 0.292;
const SP = 330, RIDE = 24, STOP = 9;
export type RoomShape = Room;
type Dir = 's' | 'se' | 'e' | 'ne' | 'n';
const OCT: { d: Dir; flip: boolean }[] = [{ d: 'e', flip: false }, { d: 'se', flip: false }, { d: 's', flip: false }, { d: 'se', flip: true }, { d: 'e', flip: true }, { d: 'ne', flip: true }, { d: 'n', flip: false }, { d: 'ne', flip: false }];
const BACK: Record<Dir, Dir[]> = { s: ['s', 'se'], se: ['se', 's'], e: ['e', 'se', 'ne'], ne: ['ne', 'n', 'e', 'se'], n: ['n', 'ne', 'se'] };
export const F = '"Noto Sans JP","Hiragino Sans",sans-serif';
let dest: Route | undefined;      // what the phone last looked up

export class RailScene extends Phaser.Scene {
  protected place: Place = 'hall'; protected st = 'nb'; protected dir: 0 | 1 = 0; protected line!: Line; protected R!: Room; protected inGates = false;
  protected pos = { x: 0, y: 0 }; protected hero?: Phaser.GameObjects.Image; protected player!: Phaser.GameObjects.Container; protected face: Dir = 'se'; protected walkT = 0; protected U = 1; protected things: { depth: number; base: Pt[] }[] = [];
  protected joyId = -1; protected joyBase = new Phaser.Math.Vector2(); protected joyVec = new Phaser.Math.Vector2(); protected joyG!: Phaser.GameObjects.Graphics; protected uiCam!: Phaser.Cameras.Scene2D.Camera;
  protected acts?: HTMLDivElement; protected actKey = ''; protected bar?: HTMLDivElement; protected dom: HTMLElement[] = []; protected busy = false; protected going = false; protected path: Pt[] = []; protected then?: () => void; protected stoodBack = false;
  protected t = 0; protected phase: 'wait' | 'come' | 'open' | 'go' | 'run' = 'wait'; protected open = 0; protected fast = false; protected said = new Set<string>(); protected slide = 0; protected fx!: Phaser.GameObjects.Graphics; protected leaves: Phaser.GameObjects.GameObject[] = []; protected cars: Phaser.GameObjects.Mesh2D[] = []; protected inner: Phaser.GameObjects.GameObject[] = []; protected people: { im: Phaser.GameObjects.Image; seat: number; who: string }[] = []; protected signs: Phaser.GameObjects.GameObject[] = []; protected speed = 0; protected far = 0;
  constructor(key = 'rail') { super(key); }
  /** The painting for this city's subway (Fukuoka has its own colours). */
  protected art(k: string) { return `rail-${this.line.op === 'fukuoka' && /^(hall|platform|train)/.test(k) ? 'f-' : ''}${k}`; }
  protected get shin() { return this.line.id === 'sanyo'; }
  init(d: { place?: Place; st: string; dir?: 0 | 1; inGates?: boolean; at?: Pt; dest?: Route; came?: boolean }) {
    this.place = d.place ?? 'hall'; this.st = d.st; this.dir = d.dir ?? 0; this.line = lineOf(d.st); this.R = ROOMS[this.place]; this.inGates = !!d.inGates; if (d.dest) dest = d.dest;
    this.busy = this.going = this.fast = this.stoodBack = false; this.path = []; this.then = undefined; this.joyId = -1; this.joyVec.set(0, 0); this.actKey = this.reading = ''; this.board = undefined; this.dom = []; this.things = []; this.leaves = []; this.cars = []; this.inner = []; this.people = []; this.signs = []; this.said.clear(); this.open = 0; this.speed = 0; this.far = 0;
    const start: Record<Place, Pt> = { hall: this.inGates ? [1240, 640] : [270, 416], platform: [250, 410], train: [720, 590] }; const s = d.at ?? start[this.place]; this.pos = { x: s[0], y: s[1] };
    this.phase = this.place === 'train' ? 'open' : d.came ? 'open' : 'wait'; this.t = this.place === 'train' ? STOP - 4 : d.came ? STOP - 4.5 : 0; this.slide = d.came ? 0 : 1; this.open = this.phase === 'open' ? 1 : 0;
  }
  preload() {
    const load = (k: string) => { const key = this.art(k); if (!this.textures.exists(key)) this.load.image(key, `art/rail/${key.slice(5)}.webp`); };
    load(this.place); for (const [k] of this.R.things) load(`${this.place}-${k}`);
    if (this.place === 'platform') { load('platform-front'); load('trainside'); load('train'); STAND.forEach(p => load(`p-${p}`)); } if (this.place === 'train') load('platform'); if (this.place === 'train') SIT.forEach(p => load(`p-${p}`)); if (this.place === 'hall') load('p-ekiin');
  }
  create() {
    const P = this.R; this.U = Math.min(2, window.devicePixelRatio || 1); getUI().mode('street'); this.input.addPointer(3); this.cameras.main.setBackgroundColor(this.place === 'platform' ? '#0b060d' : '#160a12');
    this.add.image(0, 0, this.art(this.place)).setOrigin(0).setDepth(-10);
    if (this.place === 'platform') this.makeTrain();
    for (const [k, base] of P.things) { const key = `${this.place}-${k}`, depth = base.reduce((n, b) => n + b[1], 0) / base.length; this.add.image(...cut[this.art(key).replace(/^rail-(f-)?/, '')], this.art(key)).setOrigin(0).setDepth(depth); this.things.push({ depth, base }); }
    this.fx = this.add.graphics().setDepth(this.place === 'train' ? -5 : 2);
    this.makePeople(); this.makeSigns();
    const kids: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 0, P.hero * 0.46, P.hero * 0.15, 0x000000, 0.32)];
    if (this.textures.exists('ow-se-idle')) { this.hero = this.add.image(0, 2, 'ow-se-idle').setOrigin(0.5, 0.994); this.hero.setScale(P.hero / (this.hero.height * 0.985)).setTint(P.light); kids.push(this.hero); }
    this.player = this.add.container(0, 0, kids);
    this.joyG = this.add.graphics(); this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height); this.cameras.main.ignore(this.joyG); this.uiCam.ignore(this.children.list.filter(o => o !== this.joyG));
    this.events.off('addedtoscene'); this.events.on('addedtoscene', (o: Phaser.GameObjects.GameObject) => { if (o !== this.joyG) this.uiCam.ignore(o); });
    this.layout(); this.scale.on('resize', this.layout, this);
    const el = this.acts = document.createElement('div'); el.className = 'shop-acts'; document.body.appendChild(el); this.dom.push(el);
    this.dom.push(phoneButton(() => void this.phone())); if (purseNow().shin) this.dom.push(ticketButton());
    const tag = document.createElement('div'); tag.className = 'place-label show'; tag.textContent = `${station(this.st).ja}駅`; if (this.place !== 'train') { document.body.appendChild(tag); this.dom.push(tag); }
    if (this.place === 'train') { const b = this.bar = document.createElement('div'); b.className = 'ride-bar'; document.body.appendChild(b); this.dom.push(b); const f = document.createElement('button'); f.className = 'ride-fast mg-panel'; f.textContent = 'Speed up ▸▸'; f.addEventListener('click', () => { this.fast = true; f.classList.add('on'); }); document.body.appendChild(f); this.dom.push(f); this.showBar(); }
    this.events.once('shutdown', () => { this.scale.off('resize', this.layout, this); this.dom.forEach(d => d.remove()); this.dom = []; document.querySelector('.gate-screen')?.remove(); });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (this.busy || this.going) return; const z = settings.leftHanded ? p.x > this.scale.width * 0.4 : p.x < this.scale.width * 0.6; if (this.joyId < 0 && z) { this.joyId = p.id; this.joyBase.set(p.x, p.y); this.joyVec.set(0, 0); } });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.id !== this.joyId) return; const m = 70 * this.U, v = new Phaser.Math.Vector2(p.x - this.joyBase.x, p.y - this.joyBase.y); if (v.length() > m) { this.joyBase.add(v.clone().setLength(v.length() - m)); v.setLength(m); } this.joyVec.set(v.x / m, v.y / m); });
    const up = (p: Phaser.Input.Pointer) => { if (p.id === this.joyId) { this.joyId = -1; this.joyVec.set(0, 0); } }; this.input.on('pointerup', up); this.input.on('pointerupoutside', up);
    getUI().banner(null); this.cameras.main.fadeIn(260, 0, 0, 0); this.put(); (window as unknown as { yomichi: unknown }).yomichi = { rail: this };
  }
  protected layout() { const W = this.scale.width, H = this.scale.height, c = this.cameras.main; c.setZoom(Math.max(W / (this.R.fit?.[0] ?? this.R.w), H / (this.R.fit?.[1] ?? this.R.h)) * this.R.zoom).setBounds(0, this.place === 'train' ? -330 : 0, this.R.w, this.R.h + (this.place === 'train' ? 330 : 0)); this.uiCam.setSize(W, H); this.put(); }
  protected put() { if (!this.player) return; const { x, y } = this.pos; let lo = -Infinity, hi = Infinity; for (const s of this.things) if (x > s.base[0][0] - 34 && x < s.base[s.base.length - 1][0] + 34) { if (y > lineAt(s.base, x)) lo = Math.max(lo, s.depth); else hi = Math.min(hi, s.depth); }
    this.player.setPosition(x, y).setDepth(lo < hi ? Math.min(hi - 0.5, Math.max(lo + 0.5, y)) : lo + 0.5); this.cameras.main.centerOn(x, y - this.R.hero * (this.place === 'train' ? 1.12 : 0.5)); }

  // ---------- signs ----------
  /** Words on a painted board: drawn flat, then laid into its four corners. */
  protected write(q: [Pt, Pt, Pt, Pt], key: string, W: number, H: number, draw: (g: CanvasRenderingContext2D) => void, depth = 0) {
    if (!this.textures.exists(key)) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.textBaseline = 'middle'; draw(g); this.textures.addCanvas(key, c); }
    const V = [[3, 0, 1], [2, 1, 1], [1, 1, 0], [0, 0, 0]].flatMap(([i, u, v]) => [q[i][0], q[i][1], u, v]); const m = this.add.mesh2d(0, 0, key, V, [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(depth); this.signs.push(m); return m;
  }
  protected makeSigns() {
    const S = station(this.st), L = this.line, i = idx(L, this.st), step = L.stops.length > 13 ? 63 : 1080 / Math.max(1, L.stops.length - 1), txt = (g: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, al: CanvasTextAlign = 'center', col = '#1b1b22', max?: number) => { g.font = `700 ${px}px ${F}`; g.textAlign = al; g.fillStyle = col; g.fillText(t, x, y, max); };
    const ring = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.strokeStyle = L.color; g.lineWidth = r * 0.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }, plain = (k: RailKey) => R(k).ja.replace(/\{[^}]*\}/g, '');
    if (this.place === 'hall') {
      this.write([[783, 239], [983, 290], [983, 321], [783, 270]], `rs-gate-${L.id}`, 720, 128, g => { ring(g, 70, 66, 30); txt(g, plain(this.shin ? 'SIGN_TO_SHIN' : L.op === 'fukuoka' ? 'FK_SIGN_GATE' : 'SIGN_GATE'), 390, 68, 78, 'center', '#1b1b22', 540); });
      ([[[1588, 424], [1818, 479], [1818, 505], [1588, 451]], [[2955, 726], [3200, 783], [3200, 812], [2955, 756]]] as [Pt, Pt, Pt, Pt][]).forEach((q, k) => this.write(q, `rs-down-${k}-${this.shin ? this.st : L.id}`, 900, 118, g => { ring(g, 60, 60, 28); txt(g, this.downSign(k), 495, 62, 78, 'center', '#1b1b22', 760); }));
      this.write([[383, 130], [658, 200], [658, 278], [383, 216]], `rs-map-${this.st}`, 1200, 410, g => { g.fillStyle = L.color; g.fillRect(36, 122, 1128, 34); txt(g, plain('SIGN_TICKETS'), 600, 52, 54); L.stops.forEach((q, k) => { const x = 60 + k * step, me = q.id === this.st; g.beginPath(); g.arc(x, 139, me ? 20 : 11, 0, 7); g.fillStyle = me ? '#ffc24a' : '#fff'; g.fill(); const f = me ? '' : `${priceOf(this.st, q.id)}`; if (f) txt(g, f, x, 190, 30, 'center', '#c01820'); [...q.ja].forEach((c, n) => txt(g, c, x, 226 + n * 34, 30)); }); });
      ([[[2204, 570], [2270, 585], [2270, 673], [2204, 658]], [[2496, 637], [2564, 652], [2564, 744], [2496, 729]]] as [Pt, Pt, Pt, Pt][]).forEach(q => this.write(q, `rs-poster-${this.st}`, 330, 440, g => { txt(g, L.ja, 165, 34, 38); g.fillStyle = L.color; g.fillRect(58, 62, 14, 364); L.stops.forEach((q2, k) => { const y = 70 + k * Math.min(34, 351 / (L.stops.length - 1)), me = q2.id === this.st; g.beginPath(); g.arc(65, y, me ? 9 : 5, 0, 7); g.fillStyle = me ? '#ffc24a' : '#fff'; g.fill(); txt(g, q2.ja, 92, y + 1, me ? 22 : 18, 'left'); }); }));
    }
    if (this.place === 'platform') {
      const D = L.dirs[this.dir], nx = nextStop(L, this.st, this.dir), pv = L.stops[i + (this.dir ? 1 : -1)];
      this.write([[682, 190], [951, 253], [951, 279], [682, 220]], `rs-plat-${this.dir}`, 900, 112, g => txt(g, D.sign, 450, 58, 74, 'center', '#1b1b22', 860), 1);
      this.write([[1236, 348], [1524, 418], [1524, 453], [1236, 381]], `rs-name-${this.st}-${this.dir}`, 1100, 140, g => { txt(g, S.ja, 520, 58, S.ja.length > 4 ? 72 : 90); txt(g, S.no, 660 + S.ja.length * 12, 34, 32, 'left', L.color); txt(g, S.en, 520, 118, 30, 'center', '#6b6570'); if (pv) txt(g, pv.ja, 30, 70, 44, 'left', '#6b6570', 210); if (nx) txt(g, `${nx.ja} →`, 1072, 70, 46, 'right', '#1b1b22', 260); }, -9);
    }
  }
  /** What the sign over a way down says. The Shinkansen's other direction is a real one the game doesn't go in yet. */
  protected downSign(k: number) { return this.shin ? (this.st === 'xo' ? ['山陽・九州方面', '京都・東京方面'] : ['熊本・鹿児島中央方面', '広島・新大阪方面'])[k] : this.line.dirs[k].sign; }
  protected makePeople() {
    const pick = (a: string[], n: number) => Phaser.Utils.Array.Shuffle([...a]).slice(0, n);
    if (this.place === 'hall') { const im = this.add.image(1036, 506, 'rail-p-ekiin').setOrigin(0.5, 1).setTint(0xffe6c8); im.setScale(176 / im.height).setCrop(0, 0, im.width, im.height * 0.52).setDepth(1); this.people.push({ im, seat: -1, who: 'ekiin' }); }
    if (this.place === 'platform') pick(STAND, 2 + (new Date().getHours() % 12 > 6 ? 1 : 0)).forEach((w, k) => { const p = ([[640, 560], [1060, 742], [1420, 780]] as Pt[])[k]; this.add.ellipse(p[0], p[1], 72, 22, 0x1a1420, 0.28).setDepth(p[1] - 0.5); const im = this.add.image(p[0], p[1], `rail-p-${w}`).setOrigin(0.5, 0.985).setFlipX(k !== 1).setTint(this.R.light).setDepth(p[1]); im.setScale(160 / im.height * (w === 'backpacker' ? 1.08 : w === 'grandpa2' ? 0.95 : 1)); this.people.push({ im, seat: -1, who: w }); this.things.push({ depth: p[1], base: [[p[0] - 30, p[1]], [p[0] + 30, p[1]]] }); });
    if (this.place === 'train') { const s = Phaser.Utils.Array.Shuffle(SEATS.map((_, k) => k)); pick(SIT, 3).forEach((w, k) => this.sit(w, s[k])); }
    for (const p of this.people) { const k = p.im.scaleY; this.tweens.add({ targets: p.im, scaleY: k * 1.01, duration: 1500 + p.who.length * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); }
  }
  protected sit(who: string, seat: number) { const [x, y] = SEATS[seat], im = this.add.image(x, y, `rail-p-${who}`).setOrigin(0.5, 0.985).setFlipX(true).setTint(this.R.light).setDepth(y - 26); im.setScale(196 / 430); this.people.push({ im, seat, who }); return im; }
  /** At a stop someone gets off, someone else gets on. */
  protected swapSeats() {
    const out = this.people.splice(Math.floor(Math.random() * this.people.length), 1)[0], free = SIT.filter(w => w !== out?.who && !this.people.some(p => p.who === w)), seats = SEATS.map((_, k) => k).filter(k => !this.people.some(p => p.seat === k) && k !== out?.seat);
    if (out) this.tweens.add({ targets: out.im, alpha: 0, duration: 500, onComplete: () => out.im.destroy() }); if (free.length && seats.length) { const im = this.sit(Phaser.Utils.Array.GetRandom(free), Phaser.Utils.Array.GetRandom(seats)); im.setAlpha(0); this.tweens.add({ targets: im, alpha: 1, duration: 600, delay: 900 }); }
  }

  // ---------- the train at the platform ----------
  protected static CW = 1425; protected sill(x: number) { return 458 + (x - 847) * 0.297; }
  protected makeTrain() {
    this.add.image(0, 0, this.art('platform-front')).setOrigin(0).setDepth(-2); 
    for (let k = -1; k < 3; k++) this.cars.push(this.add.mesh2d(0, 0, this.art('trainside'), [0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1], [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(-4).setVisible(false));
  }
  /** The spot in the carriage's own painting that you see through an open door at (x, y): one view for the whole doorway. */
  protected carriage(x: number, y: number, cx: number): Pt { const k = 1.333, tx = 745 + (x - cx) * k; return [tx / 1774, (600 + (tx - 745) * 0.25 + (y - this.sill(x)) * k) / 887]; }
  protected drawTrain() {
    const W = RailScene.CW, H = W * 591 / 1774, sg = this.dir ? 1 : -1, off = sg * this.slide * 3600, on = Math.abs(this.slide) < 0.999;
    this.cars.forEach((m, k) => { m.setVisible(on); if (!on) return; const x0 = 847 - 0.219 * W + (k - 1) * W + off, x1 = x0 + W, y = (x: number, v: number) => this.sill(x) - (0.71 - v) * H; m.vertices = ([x0, y(x0, 1), 0, 1, x1, y(x1, 1), 1, 1, x1, y(x1, 0), 1, 0, x0, y(x0, 0), 0, 0]); });
    this.inner.forEach(q => q.destroy()); this.inner = [];
    if (on && this.open > 0.02 && Math.abs(this.slide) < 0.001) for (const u of [0.219, 0.511]) {
      const cx = 847 + (u - 0.219) * W, w = 0.046, y = (x: number, v: number) => this.sill(x) - (0.71 - v) * H, X = (k: number) => cx + k * W;
      const lay = (key: string, a: number, b: number, uv: (x: number, y: number, k: number, v: number) => Pt, z: number) => this.inner.push(this.add.mesh2d(0, 0, key, ([[a, 0.7], [b, 0.7], [b, DOOR_TOP], [a, DOOR_TOP]] as Pt[]).flatMap(([k, v]) => { const px = X(k), py = y(px, v); return [px, py, ...uv(px, py, k, v)]; }), [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(z));
      lay(this.art('train'), -w, w, (px, py) => this.carriage(px, py, cx), -3.5);                    // what is inside stays where it is
      const s = w * this.open; if (s < w * 0.98) { lay(this.art('trainside'), -w, -s, (_x, _y, k, v) => [u + k + s, v], -3.4); lay(this.art('trainside'), s, w, (_x, _y, k, v) => [u + k - s, v], -3.4); }      // each half slides aside
    }
    this.slideDoors(this.art('platform'), GATES.map(d => d.q), 1672, 941, 1);
  }
  /** Sliding doors on a painting: what is behind them, then each half pulled aside. */
  protected slideDoors(key: string, qs: [Pt, Pt, Pt, Pt][], W: number, H: number, depth: number) {
    this.leaves.forEach(l => l.destroy()); this.leaves = []; if (this.open < 0.02) return;
    const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], g = this.add.graphics().setDepth(depth); this.leaves.push(g);
    for (const [tl, tr, br, bl] of qs) {
      const P = (u: number, v: number) => mix(mix(tl, tr, u), mix(bl, br, u), v), fill = (u0: number, u1: number, v0: number, v1: number, c: number) => g.fillStyle(c, 1).fillPoints([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)].map(p => new Phaser.Math.Vector2(p[0], p[1])), true);
      const look = (k: string, w: number, h: number, q: [Pt, Pt, Pt, Pt], v0: number, v1: number, tint: number) => { const c = [P(0, v1), P(1, v1), P(1, v0), P(0, v0)], t = [q[3], q[2], q[1], q[0]]; this.leaves.push(this.add.mesh2d(0, 0, k, c.flatMap((p, n) => [p[0], p[1], t[n][0] / w, t[n][1] / h]), [0, 1, 2, 0, 0, 2, 3, 0], true).setTint(tint).setDepth(depth + 0.05)); };
      if (this.place === 'train') { fill(0, 1, 0.7, 1, 0xc9b094); look(this.art('platform'), 1672, 941, [[292, 86], [408, 112], [408, 352], [292, 352]], 0, 0.8, 0xf6ead8); look(this.art('platform'), 1672, 941, [[590, 420], [760, 466], [745, 505], [575, 455]], 0.8, 1, 0xffffff); } else { const mid = (tl[0] + tr[0]) / 2, cx = [847, 847 + 0.292 * RailScene.CW].reduce((a, b) => Math.abs(a - mid) < Math.abs(b - mid) ? a : b), c = [bl, br, tr, tl]; this.leaves.push(this.add.mesh2d(0, 0, this.art('train'), c.flatMap(([x, y]) => [x, y, ...this.carriage(x, y, cx)]), [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(depth + 0.05)); }
      for (const [a, b] of [[0, 0.5], [1, 0.5]] as [number, number][]) { const e = a + (b - a) * (1 - this.open * 0.9), c = [P(a, 1), P(e, 1), P(e, 0), P(a, 0)], uv = [P(b - (e - a), 1), P(b, 1), P(b, 0), P(b - (e - a), 0)]; this.leaves.push(this.add.mesh2d(0, 0, key, c.flatMap((p, i) => [p[0], p[1], uv[i][0] / W, uv[i][1] / H]), [0, 1, 2, 0, 0, 2, 3, 0], true).setDepth(depth + 0.1)); }
    }
  }

  // ---------- the ride ----------
  protected next() { return nextStop(this.line, this.st, this.dir); }
  protected showBar() { if (this.bar) this.bar.innerHTML = stopBar(this.line, this.st, this.dir, this.phase === 'run' ? this.next()?.id ?? null : null); this.panels(); }
  protected panels() {
    const on = this.phase === 'run' ? this.next()?.id ?? this.st : this.st; this.signs.forEach(s => s.destroy()); this.signs = [];
    const order = this.dir ? [...this.line.stops].reverse() : this.line.stops, i = order.findIndex(q => q.id === this.st), n = order.findIndex(q => q.id === on), key = `rp-${this.st}-${on}-${this.dir}`;
    PANELS.forEach(p => { this.write(p.bar, key, 680, 168, g => { g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, 680, 168); order.forEach((q, k) => { const x = 26 + k * (629 / (order.length - 1)); g.fillStyle = k < i ? '#a39ea6' : this.line.color; g.fillRect(x - 19, 44, 38, 26); g.beginPath(); g.arc(x, 57, k === n ? 16 : 8, 0, 7); g.fillStyle = k === n ? '#ffc24a' : '#fff'; g.fill(); g.font = `700 21px ${F}`; g.textAlign = 'center'; g.fillStyle = '#1b1b22'; [...q.ja].slice(0, 4).forEach((c, r) => g.fillText(c, x, 92 + r * 21)); }); }, -4);
      this.write(p.scr, `rx-${on}-${this.phase === 'run'}`, 300, 200, g => { g.fillStyle = '#15100e'; g.fillRect(0, 0, 300, 200); g.textAlign = 'center'; g.fillStyle = '#ffa53a'; if (this.phase === 'run') { g.font = `700 44px ${F}`; g.fillText('次は', 150, 48); } const t = station(on).ja; g.font = `700 ${t.length > 4 ? 52 : 70}px ${F}`; g.fillText(t, 150, this.phase === 'run' ? 128 : 100, 284); }, -4); });
  }
  protected once(k: string, f: () => void) { if (!this.said.has(k)) { this.said.add(k); f(); } }
  protected auto = (k: RailKey) => void speak(k, /ARR|DEP|DOOR/.test(k) ? 'vv-aoyama' : 'vv-whitecul');
  protected ride(dt: number) {
    const f = this.fast && this.phase === 'run' ? 7 : 1; this.t += dt * f; const nx = this.next();
    if (this.phase === 'open') {
      this.open = Math.min(1, this.open + dt * 1.6); this.speed = 0; if (!nx) { this.once('end', () => this.auto(this.line.op === 'fukuoka' ? 'FK_END' : 'END')); }
      else if (this.t > STOP - 2.4) this.once('dep', () => this.auto(this.line.op === 'fukuoka' ? 'FK_DOOR' : 'DEP')); if (nx && this.t > STOP) { this.phase = 'run'; this.t = 0; this.said.clear(); this.showBar(); }
    } else {
      this.open = Math.max(0, this.open - dt * 1.4); const k = this.t / RIDE; this.speed = this.open > 0.05 ? 0 : Math.min(1, this.t / 5, Math.max(0.04, (RIDE - this.t) / 5)) * (this.fast ? 2.2 : 1); this.far += this.speed * dt * 1500;
      if (this.t > 2.2) this.once('next', () => this.auto((nx!.id === 'um' && this.dir ? 'NEXT_um_N' : `NEXT_${nx!.id}`) as RailKey)); if (this.t > 13 && !this.fast && idx(this.line, this.st) % 3 === 2) this.once('manner', () => this.auto('MANNER')); if (this.t > RIDE - 3) this.once('now', () => this.auto(`NOW_${nx!.id}` as RailKey));
      if (k >= 1) { this.st = nx!.id; this.phase = 'open'; this.t = 0; this.said.clear(); this.fast = false; document.querySelector('.ride-fast')?.classList.remove('on'); this.showBar(); this.swapSeats(); }
    }
    const g = this.fx; g.clear(); const shake = this.speed * Math.sin(this.time.now / 47) * 0.7; this.cameras.main.setFollowOffset(0, shake);
    GLASS.forEach(q => { const w = q[1][0] - q[0][0], sl = (q[1][1] - q[0][1]) / w, h = q[3][1] - q[0][1]; if (this.speed < 0.02) { g.fillStyle(0xf0d6a8, 0.28 * this.near()).fillPoints(q.map(p => new Phaser.Math.Vector2(p[0], p[1])), true); return; }
      for (let i = 0; i < 9; i++) { const L = 60 + 150 * this.speed, span = 2300, x = ((i * 257 + this.far * (this.dir ? 1 : -1)) % span + span) % span - 200, a = Math.max(q[0][0], x), b = Math.min(q[1][0], x + L); if (b <= a) continue; const y = (X: number) => q[0][1] + (X - q[0][0]) * sl + h * (i % 3 === 0 ? 0.24 : i % 3 === 1 ? 0.5 : 0.8); g.lineStyle(i % 3 ? 2 : 4, i % 4 ? 0xffd9a0 : 0xff8a70, 0.5 * Math.min(1, this.speed)).lineBetween(a, y(a), b, y(b)); }
      if (this.near() > 0) g.fillStyle(0xf0d6a8, 0.28 * this.near()).fillPoints(q.map(p => new Phaser.Math.Vector2(p[0], p[1])), true); });
    this.slideDoors(this.art('train'), DOORS.map(d => d.q), 1774, 887, -6);
  }
  /** How much of the station is outside the window: 1 when standing at it. */
  protected near() { return this.phase === 'open' ? 1 : Math.max(0, 1 - this.t / 3, 1 - (RIDE - this.t) / 3); }
  protected waitTrain(dt: number) {
    this.t += dt; const last = nextStop(this.line, this.st, this.dir) === null;
    if (this.phase === 'wait') { this.slide = 1; if (last) return; if (this.t > 3) this.once('arr', () => this.auto(this.line.op === 'fukuoka' ? this.dir ? 'FK_ARR_M' : 'FK_ARR_A' : this.dir ? 'ARR_N' : 'ARR_S')); if (this.t > 10) { this.phase = 'come'; this.t = 0; } }
    else if (this.phase === 'come') { const k = Math.min(1, this.t / 4.2); this.slide = (1 - k) ** 2.4; if (k >= 1 && this.t > 4.8) { this.phase = 'open'; this.t = 0; this.slide = 0; } }
    else if (this.phase === 'open') { this.slide = 0; if (this.t < STOP + 2) this.open = Math.min(1, this.open + dt * 1.6); else { this.once('dep', () => this.auto(this.line.op === 'fukuoka' ? 'FK_DOOR' : 'DEP')); if (this.t > STOP + 3.6) this.open = Math.max(0, this.open - dt * 1.4); if (this.open <= 0) { this.phase = 'go'; this.t = 0; } } }
    else { const k = Math.min(1, this.t / 4); this.slide = -(k ** 2.2); if (k >= 1) { this.phase = 'wait'; this.t = 0; this.slide = 1; this.said.clear(); } }
    this.drawTrain();
  }

  // ---------- doing things ----------
  protected by(p: Pt, r: number) { return Math.hypot(this.pos.x - p[0], (this.pos.y - p[1]) * 1.6) < r; }
  protected async hold(f: () => Promise<unknown>) { if (this.busy || this.going) return; this.busy = true; this.joyId = -1; this.joyVec.set(0, 0); this.show([]); try { await f(); } finally { this.busy = false; } }
  protected phone() { return this.hold(async () => { const r = await phoneApp(townAt(this.st) ?? null, { st: this.st, dir: this.place === 'hall' ? dest?.dir ?? this.dir : this.dir, dest }); if (r) dest = r; }); }
  protected show(b: [string, string, () => void][]) { const k = b.map(x => x[0]).join(); if (k === this.actKey || !this.acts) return; this.actKey = k; this.acts.innerHTML = ''; for (const [, label, f] of b) { const e = document.createElement('button'); e.className = 'mg-panel on'; e.innerHTML = label; e.addEventListener('click', f); this.acts.appendChild(e); } this.acts.classList.toggle('show', !!b.length); }
  protected go(d: Record<string, unknown>, ms = 260) { if (this.going) return; this.going = true; this.show([]); this.cameras.main.fadeOut(ms, 0, 0, 0); this.time.delayedCall(ms + 20, () => this.scene.start('rail', { dest, ...d })); }
  protected street() {
    const to = transferAt(this.st); if (to) { this.go({ place: 'hall', st: to }); return; }
    const town = townAt(this.st);
    if (!town) { getUI().toast(`${J('SIGN_CLOSED')}<br><small>The streets here aren’t built yet</small>`, 2600); this.pos.x += 40; this.pos.y += 26; this.put(); return; }
    this.going = true; dest = undefined; this.show([]); forgetPos(); this.cameras.main.fadeOut(260, 0, 0, 0); this.time.delayedCall(280, () => this.scene.start('street', { town }));
  }
  protected through(res: Gate, lane: number, out: boolean) {
    if (res.ok) { this.beep(true); if (res.paid !== undefined || res.left !== undefined) gateOk(res.paid, res.left); const [a, b] = LANES[lane]; this.path = out ? [b, a, [a[0] - 40, a[1] + 8]] : [a, b, [b[0] + 60, b[1] + 26]]; this.then = () => { this.inGates = !out; }; return; }
    this.beep(false); const k = ({ short: 'G_SHORT', empty: 'G_EMPTY', noticket: 'G_NOTICKET', ticketshort: 'G_TICKETSHORT', wrongstation: 'G_NOTICKET' } as Record<string, RailKey>)[res.why]; gateScreen(J(k), true); this.time.delayedCall(420, () => void speak(k, 'vv-metan'));
  }
  protected beep(ok: boolean) { try { const c = (this.sound as unknown as { context?: AudioContext }).context; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'square'; o.frequency.setValueAtTime(ok ? 1950 : 880, t); if (!ok) o.frequency.setValueAtTime(660, t + 0.16); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0006, t + (ok ? 0.13 : 0.4)); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.45); } catch { /* no sound */ } }
  protected look() {
    if (this.busy || this.going || this.path.length) return; const P = purseNow(), acts: [string, string, () => void][] = [], mv = this.joyVec;
    if (this.place === 'hall') {
      if (!this.inGates) {
        if (this.by([512, 430], 125)) acts.push(['machine', J('SIGN_TICKETS'), () => void this.hold(async () => { if (!this.shin) return ticketMachine(this.st); if (await shinMachine(this.st)) this.dom.push(ticketButton()); })]);
        if (this.by([215, 390], 62) && mv.x < -0.1) { this.street(); return; }
      } else {
        if (!this.shin && this.by([1232, 578], 96)) acts.push(['adjust', J('SIGN_ADJUST'), () => void this.hold(() => adjustMachine(this.st))]);
        if (!this.shin && this.by([1066, 548], 96) && !acts.length) acts.push(['staff', 'Talk to the station staff', () => void this.hold(async () => { const out = await staffWindow(this.st, this.st === 'dz' ? null : dirTo(this.line, this.st, 'dz')); if (out) { this.path = [LANES[0][1], LANES[0][0], [780, 568]]; this.then = () => { this.inGates = false; void say(R('S_BYE').ja, { speaker: 'vv-benizakura' }); }; } })]);
        const k = DOWN.findIndex(d => d.steps.some(p => this.by(p, 74))); if (k >= 0 && mv.y < 0.1 && mv.length() > 0.1) { if (this.shin) { if (k !== (this.st === 'xo' ? 0 : 1)) { getUI().toast(`${J('SIGN_CLOSED')}<br><small>The game doesn’t go that way yet</small>`, 2400); this.pos.y += 34; this.put(); return; } this.going = true; this.cameras.main.fadeOut(260, 0, 0, 0); this.time.delayedCall(280, () => this.scene.start('shin', { place: 'platform', st: this.st, dir: k })); return; } this.go({ place: 'platform', st: this.st, dir: k, inGates: true }); return; }
      }
      const ln = LANES.map((l, i) => ({ i, p: l[this.inGates ? 1 : 0] })).filter(l => this.by(l.p, 92)).sort((a, b) => Math.abs(this.pos.y - a.p[1]) - Math.abs(this.pos.y - b.p[1]))[0];
      if (ln && this.shin) acts.push([`sh${ln.i}`, this.inGates || P.shin ? 'Put in both tickets' : 'Go through the gate', () => { this.show([]); const o = this.inGates, r = o ? leaveShin(this.st) : enterShin(this.st); if (r.ok) { void speak(o ? 'SG_OUT' : 'SG_TAKE', 'vv-metan'); if (o && !purseNow().shin) document.querySelectorAll('.shin-btn').forEach(b => b.remove()); } this.through(r, ln.i, o); }]);
      else if (ln) {
        if (this.inGates) acts.push([`out${ln.i}`, P.inside?.by === 'ticket' ? 'Put in your ticket' : 'Tap your card', () => { this.show([]); this.through(leave(this.st), ln.i, true); }]);
        else { if (P.ic !== null) acts.push([`ic${ln.i}`, 'Tap your card', () => { this.show([]); this.through(enter(this.st, 'ic'), ln.i, false); }]); if (P.ticket) acts.push([`tk${ln.i}`, 'Put in your ticket', () => { this.show([]); this.through(enter(this.st, 'ticket'), ln.i, false); }]); if (!acts.length) acts.push([`no${ln.i}`, 'Go through the gate', () => { this.show([]); this.through(enter(this.st, 'ic'), ln.i, false); }]); }
      }
    }
    if (this.place === 'platform') {
      if (this.by([170, 380], 66) && mv.y < 0.1 && mv.length() > 0.1) { this.go({ place: 'hall', st: this.st, inGates: true, at: DOWN[this.dir].up }); return; }
      if (this.phase === 'open' && this.open > 0.8 && this.t < STOP + 3) { const d = GATES.findIndex(q => this.by(q.at, 58)); if (d < 0 || mv.length() < 0.1) this.stoodBack = true; else if (this.stoodBack && mv.y < 0) { this.go({ place: 'train', st: this.st, dir: this.dir, inGates: true, at: DOORS[d].at }); return; } } else this.stoodBack = true;
    }
    if (this.place === 'train' && this.phase === 'open' && this.open > 0.8) { const d = DOORS.findIndex(q => this.by(q.at, 62)); if (d < 0 || mv.length() < 0.1) this.stoodBack = true; else if (this.stoodBack && mv.y < 0) { this.go({ place: 'platform', st: this.st, dir: this.dir, inGates: true, came: true, at: GATES[d % 2].at }); return; } }
    this.show(acts);
    const near = this.place === 'hall' && this.inGates ? (this.by(DOWN[0].near, 260) ? this.sign(0) : this.by(DOWN[1].near, 260) ? this.sign(1) : '') : this.place === 'platform' && this.by([770, 520], 220) ? this.sign(this.dir) : this.place === 'hall' && !this.inGates && transferAt(this.st) && this.by([290, 420], 170) ? (this.shin ? 'SIGN_TO_SUBWAY' : 'SIGN_TO_SHIN') : '';
    if (near !== this.reading) { this.reading = near; this.board?.remove(); this.board = undefined; if (near) { const e = this.board = document.createElement('div'); e.className = 'near-sign'; e.style.setProperty('--l', this.line.color); e.innerHTML = `<i></i><b>${J(near as RailKey)}</b>`; document.body.appendChild(e); this.dom.push(e); } }
  }
  protected sign(d: number): string { return this.shin ? (this.st === 'xo' && d === 0 ? 'SB_SIGN' : this.st === 'xf' && d === 1 ? 'SB_SIGN_E' : '') : this.line.op === 'fukuoka' ? (d ? 'FK_SIGN_M' : 'FK_SIGN_A') : d ? 'SIGN_N' : 'SIGN_S'; }
  protected reading = ''; protected board?: HTMLDivElement;
  update(_t: number, ms: number) {
    const dt = Math.min(0.05, ms / 1000); let v = this.joyVec.clone(), mag = Math.min(1, v.length());
    if (this.place === 'train' && !this.going) this.ride(dt); if (this.place === 'platform') this.waitTrain(dt);
    if (this.path.length) { const [x, y] = this.path[0]; v = new Phaser.Math.Vector2(x - this.pos.x, (y - this.pos.y) / 0.62); mag = 0.8; if (Math.hypot(x - this.pos.x, y - this.pos.y) < 7) { this.path.shift(); if (!this.path.length) { this.then?.(); this.then = undefined; } } }
    if (mag > 0.12 && !this.busy && !this.going) {
      const w = v.clone().normalize(), s = SP * dt * Math.min(1, (mag - 0.12) / 0.6 + 0.35), dx = w.x * s, dy = w.y * s * 0.62, ok = (a: number, b: number) => this.path.length > 0 || inside(this.R.floor, this.pos.x + a, this.pos.y + b) && !this.R.blocks.some(q => inside(q, this.pos.x + a, this.pos.y + b));
      const c = [[dx, dy], ...[0.5, -0.5, 1, -1].map(a => [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)])].find(([a, b]) => ok(a, b)); if (c) { this.pos.x += c[0]; this.pos.y += c[1]; }
      const o = OCT[((Math.round(Math.atan2(w.y, w.x) / (Math.PI / 4)) % 8) + 8) % 8]; this.face = BACK[o.d].find(k => this.textures.exists(`ow-${k}-idle`)) ?? 'se'; this.hero?.setFlipX(o.flip); this.walkT += dt * (6 + 5 * mag); this.frame(`walk${1 + (Math.floor(this.walkT) % 4)}`);
    } else { this.walkT = 0; this.frame('idle'); }
    this.put(); this.look();
    this.joyG.clear(); if (this.joyId >= 0) { const m = 70 * this.U; this.joyG.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.joyBase.x, this.joyBase.y, m).fillStyle(0xffffff, 0.55).fillCircle(this.joyBase.x + this.joyVec.x * m, this.joyBase.y + this.joyVec.y * m, 26 * this.U); }
  }
  protected frame(f: string) { const k = `ow-${this.face}-${f}`; if (this.hero && this.textures.exists(k) && this.hero.texture.key !== k) { this.hero.setTexture(k); this.hero.setScale(this.R.hero / (this.hero.height * 0.985)); } }
}

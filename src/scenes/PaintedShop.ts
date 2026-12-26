import * as Phaser from 'phaser';
import { settings } from '../core/settings';
import { hourNow } from '../core/clock';
import { getUI } from '../ui/instance';
import { ja } from '../ui/ui';
import { ticketPanel } from '../ui/ticketPanel';
import { talkPanel } from '../ui/talkPanel';
import { BOWLS, doorLine, partingLine, smallTalk, visitsDone, type Said } from '../world/shopTalk';
import { say } from '../audio/voice';
import { toWritten } from '../language/furigana';
import { generateRoom, shopSeed, type Room, type ShopPoi } from '../world/interiors';
import { anchor, free, fromDoor, lineAt, paintedRoom, paintingOf, type PaintedRoom, type RoomArt, type Spot } from '../world/paintedRooms';
import { crowdNow } from '../world/crowd';
import { challengerIn, wins, type Challenger } from '../world/challengers';
import { challengeMatch } from '../world/challengeMatch';
import { komaTag } from '../world/komaTag';
import { setReturnPos } from './Town';
import { townHere } from '../core/where';

// Inside a shop with a painted interior. The painting is the room; you walk on its floor, behind and in front of its
// furniture, among staff and customers who keep the hours of real ones (src/world/crowd.ts).

const W0 = 1672, H0 = 941, SPEED = 340;
type Dir = 's' | 'se' | 'e' | 'ne' | 'n';
const OCTANTS: { d: Dir; flip: boolean }[] = [{ d: 'e', flip: false }, { d: 'se', flip: false }, { d: 's', flip: false }, { d: 'se', flip: true }, { d: 'e', flip: true }, { d: 'ne', flip: true }, { d: 'n', flip: false }, { d: 'ne', flip: false }];
const FALLBACK: Record<Dir, Dir[]> = { s: ['s', 'se'], se: ['se', 's'], e: ['e', 'se', 'ne'], ne: ['ne', 'n', 'e', 'se'], n: ['n', 'ne', 'se'] };

/** Who serves you, what the button says, and whose voice they have. */
const SERVICE: Record<RoomArt, { who: string; act: string; voice: string }> = {
  ramen: { who: 'Ramen master', act: 'Hand over your ticket', voice: 'vv-aoyama' }, konbini: { who: 'Clerk', act: 'Pay at the register', voice: 'vv-kurono' }, kushi: { who: 'Cook', act: 'Order', voice: 'vv-metan' },
  teishoku: { who: 'Owner', act: 'Order', voice: 'vv-whitecul' }, udon: { who: 'Udon master', act: 'Order', voice: 'vv-kurono' }, sweets: { who: 'Owner', act: 'Order', voice: 'vv-whitecul' }, boutique: { who: 'Assistant', act: 'Talk to the assistant', voice: 'vv-kurono' },
  standing: { who: 'Owner', act: 'Order', voice: 'vv-tsumugi' }, shogi: { who: 'Keeper', act: 'Talk to the keeper', voice: 'vv-whitecul' }, arcade: { who: 'Clerk', act: 'Talk to the clerk', voice: 'vv-kurono' }, coffee: { who: 'Master', act: 'Order', voice: 'vv-aoyama' },
  yatai: { who: 'Chiyo', act: 'Take a seat', voice: 'vv-tsumugi' }, hakata: { who: 'Cook', act: 'Hand over your ticket', voice: 'vv-metan' }, market: { who: 'Hamakichi', act: 'Order', voice: 'vv-benizakura' },
  nightramen: { who: 'Tsukishiro', act: 'Take a seat', voice: 'vv-kurono' }, dolls: { who: 'Apprentice', act: 'Talk to the apprentice', voice: 'vv-metan' }, motsunabe: { who: 'Hostess', act: 'Talk to the hostess', voice: 'vv-whitecul' },
};

export class PaintedShopScene extends Phaser.Scene {
  private R!: PaintedRoom; private art = ''; private info!: Room; private poi!: ShopPoi; private doorOut!: { x: number; y: number };
  private pos = { x: 0, y: 0 }; private player!: Phaser.GameObjects.Container; private hero?: Phaser.GameObjects.Image; private dir: Dir = 'e'; private walkT = 0; private U = 1;
  private joyId = -1; private joyBase = new Phaser.Math.Vector2(); private joyVec = new Phaser.Math.Vector2(); private joyG!: Phaser.GameObjects.Graphics; private uiCam!: Phaser.Cameras.Scene2D.Camera;
  /** Things and people that stand still: how deep they sort, how wide they are, and whether a point is in front of them. */
  private still: { depth: number; x0: number; x1: number; front: (x: number, y: number) => boolean }[] = [];
  private standing: { x: number; y: number }[] = []; private who: string[] = []; private sitting: string[] = []; private images: Phaser.GameObjects.Image[] = [];
  private master?: Challenger; private acts?: HTMLDivElement; private bowl: string | null = null; private folk: { im: Phaser.GameObjects.Image; lines: Said[]; next: number }[] = []; private bubble?: { el: HTMLDivElement; im: Phaser.GameObjects.Image; until: number }; private tap: { id: number; x: number; y: number; t: number } | null = null; private panel?: HTMLDivElement; private nameTag?: HTMLDivElement;
  private served = false; private leaving = false; private exitArmed = false; private ticketArmed = true; private playing = false;

  constructor() { super('painted-shop'); }
  init(d: { poi: ShopPoi; frontage: number; doorOut: { x: number; y: number } }) {
    this.poi = d.poi; this.doorOut = d.doorOut; this.R = paintedRoom(d.poi)!; this.art = paintingOf(this.R, hourNow()); this.info = generateRoom(d.poi, d.frontage);
    this.leaving = this.exitArmed = this.playing = this.served = false; this.ticketArmed = true; this.joyId = -1; this.joyVec.set(0, 0); this.still = []; this.standing = []; this.images = []; this.sitting = []; this.folk = []; this.bubble = undefined; this.tap = null; this.bowl = null;
    this.master = challengerIn(townHere(), d.poi.n); this.who = crowdNow(this.R.crowd, this.R.people, hourNow(), new Date(), shopSeed(d.poi)); for (const p of this.R.people) if (p.fixed && !this.who.includes(p.id)) this.who.push(p.id);
  }
  preload() {
    const load = (k: string, dir = 'shops') => { if (!this.textures.exists(k)) this.load.image(k, `art/${dir}/${k}.webp`); };
    load(this.art); for (const t of this.R.things) load(`${this.art}-${t.key}`);
    for (const w of [...this.who, ...(this.R.staff ? [this.R.staff.who] : [])]) load(`${this.R.art}-${w}`);
    if (this.master && this.R.owner) load(`${this.master.art}-se-idle`, 'npc');
  }

  create() {
    const R = this.R; this.U = Math.min(2, window.devicePixelRatio || 1);
    getUI().mode('street'); this.input.addPointer(3);
    this.cameras.main.setBackgroundColor(({ konbini: '#10131f', udon: '#0b1020', teishoku: '#1a1416', boutique: '#0a0f1c', sweets: '#0a0c16' } as Record<string, string>)[R.art] ?? '#0c0716');
    this.add.image(0, 0, this.art).setOrigin(0).setDepth(-1);
    for (const t of R.things) { this.add.image(t.at[0], t.at[1], `${this.art}-${t.key}`).setOrigin(0).setDepth(t.depth); this.still.push({ depth: t.depth, x0: t.base[0][0], x1: t.base[t.base.length - 1][0], front: (x, y) => y > lineAt(t.base, x) }); }
    if (R.staff) this.person(R.staff.who, R.staff.spot, !R.staff.out);
    this.seatEveryone();
    if (this.master && R.owner) this.seatMaster(this.master, R.owner);
    this.breath(); this.makeActs();

    this.pos = { x: R.start[0], y: R.start[1] };
    const kids: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 0, R.hero * 0.46, R.hero * 0.15, 0x000000, 0.35)];
    this.dir = 'se'; if (this.textures.exists('ow-se-idle')) { this.hero = this.add.image(0, 2, 'ow-se-idle').setOrigin(0.5, 0.994); this.hero.setScale(R.hero / (this.hero.height * 0.985)).setTint(R.light); kids.push(this.hero); }
    this.player = this.add.container(0, 0, kids);

    this.joyG = this.add.graphics(); this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.cameras.main.ignore(this.joyG); this.uiCam.ignore(this.children.list.filter(o => o !== this.joyG));
    this.layout(); this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.layout, this); this.panel?.remove(); this.panel = undefined; this.nameTag?.remove(); this.acts?.remove(); this.acts = undefined; this.bubble?.el.remove(); this.bubble = undefined; });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.panel || this.playing) return;
      this.tap = { id: p.id, x: p.x, y: p.y, t: this.time.now };
      const zone = settings.leftHanded ? p.x > this.scale.width * 0.4 : p.x < this.scale.width * 0.6;
      if (this.joyId < 0 && zone) { this.joyId = p.id; this.joyBase.set(p.x, p.y); this.joyVec.set(0, 0); }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id !== this.joyId) return;
      const max = 70 * this.U, v = new Phaser.Math.Vector2(p.x - this.joyBase.x, p.y - this.joyBase.y);
      if (v.length() > max) { this.joyBase.add(v.clone().setLength(v.length() - max)); v.setLength(max); } this.joyVec.set(v.x / max, v.y / max);
    });
    const up = (p: Phaser.Input.Pointer) => { this.tapped(p); if (p.id === this.joyId) { this.joyId = -1; this.joyVec.set(0, 0); } };
    this.input.on('pointerup', up); this.input.on('pointerupoutside', up);

    this.nameTag = document.createElement('div'); this.nameTag.className = 'place-label show'; this.nameTag.textContent = this.info.name; document.body.appendChild(this.nameTag);
    const hi = doorLine(this.R.art, visitsDone(this.R.art)); void say(hi.ja, { speaker: this.voice });
    getUI().banner(`「${toWritten(hi.ja)}」`); this.time.delayedCall(2600, () => getUI().banner(null));
    this.cameras.main.fadeIn(220, 0, 0, 0); this.place();
    (window as unknown as { yomichi: unknown }).yomichi = { interior: this };
  }

  /** One still person. `behind`: they stand where you can't walk (staff). */
  private person(who: string, s: Spot, behind = false) {
    const standsUp = !!this.R.standing || who === this.R.staff?.who || anchor(this.R.art, who)[1] > 0.97;
    const [ax, ay, unit] = anchor(this.R.art, who), k = (behind ? this.R.staffSize ?? this.R.size : this.R.size) / unit, seated = !!this.R.seats && !behind && !standsUp, im = this.add.image(s.x, s.y, `${this.R.art}-${who}`).setOrigin(s.flip ? 1 - ax : ax, ay).setScale(k).setDepth(s.depth);
    if (s.flip) im.setFlipX(true);
    if (!seated && !behind) { const sh = this.add.ellipse(s.x, s.y, this.R.hero * 0.45, this.R.hero * 0.14, 0x1a1420, 0.28).setDepth(s.depth - 0.5); sh.setName('shadow'); this.standing.push({ x: s.x, y: s.y }); }
    this.still.push({ depth: s.depth, x0: s.x - 70, x1: s.x + 70, front: (_x, y) => y > (s.front ?? s.depth) });
    const rival = this.R.people.find(p => p.id === who)?.rival, lines = who === this.R.staff?.who ? [] : [...(rival && this.master ? [this.master.greet] : []), ...smallTalk(who)]; if (lines.length) this.folk.push({ im, lines, next: rival ? 0 : Math.floor(Math.random() * lines.length) });
    if (rival && this.master) komaTag(this, s.x, im.getBounds().top - this.R.hero * 0.03, this.R.hero * 0.2, !!wins()[this.master.id]).setDepth(5000);
    // breathing: from the feet up, each at their own pace
    this.tweens.add({ targets: im, scaleY: k * 1.012, duration: 1500 + (who.length * 173) % 700, delay: (who.charCodeAt(0) * 37) % 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.images.push(im); this.sitting.push(who);
  }
  private seatEveryone() {
    const R = this.R, free = [...(R.seats ?? [])], seed = shopSeed(this.poi) + Math.floor(hourNow() * 4) + new Date().getDate();
    this.who.forEach((id, i) => {
      const p = R.people.find(q => q.id === id)!;
      if (p.spots) this.person(id, p.spots[(seed + i) % p.spots.length]);
      else { const s = free.splice((seed * 7 + i * 5) % free.length, 1)[0]; if (s) this.person(id, s); }
    });
  }
  private seatMaster(c: Challenger, s: Spot) {
    const key = `${c.art}-se-idle`; if (!this.textures.exists(key)) return;
    const im = this.add.image(s.x, s.y, key).setOrigin(0.5, 0.994).setDepth(s.depth)
      .setFlipX(!!s.flip).setTint(0xffd2a4); const k = this.R.hero * 1.02 / (im.height * 0.985); im.setScale(k);
    this.tweens.add({ targets: im, scaleY: k * 1.01, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    komaTag(this, s.x + (s.flip ? -1 : 1) * 78, s.y - this.R.hero * 0.72, this.R.hero * 0.24, !!wins()[c.id]).setDepth(5000);
  }
  /** What you can do where you're standing: order or pay at the counter, sit down for a game of Warlords. */
  private makeActs() {
    const el = this.acts = document.createElement('div'); el.className = 'shop-acts'; const S = SERVICE[this.R.art], c = this.master;
    el.innerHTML = `<button class="mg-panel order">${S.act}</button>${c ? `<button class="mg-panel duel">Play Warlords with the ${c.name.toLowerCase()}</button>` : ''}`; document.body.appendChild(el);
    const w = this.wayOut = document.createElement('button'); w.className = 'mg-panel way-out'; w.textContent = 'Leave'; w.addEventListener('click', () => { if (!this.playing && !this.panel) this.leave(); }); document.body.appendChild(w); this.events.once('shutdown', () => w.remove());
    el.querySelector('.order')!.addEventListener('click', () => void this.serve()); el.querySelector('.duel')?.addEventListener('click', () => void this.play());
  }
  private get voice() { return this.R.staff?.who === 'clerk2' ? 'vv-whitecul' : SERVICE[this.R.art].voice; }
  private async serve() {
    if (this.playing || this.panel) return;
    if (this.R.ticket && !this.bowl) { getUI().toast('Buy a ticket from the machine by the door first', 2600); return; }
    const S = SERVICE[this.R.art]; this.playing = true; this.joyId = -1; this.joyVec.set(0, 0); this.hush(); getUI().banner(null);
    try {
      const done = await talkPanel(this.R.art, S.who, this.voice, this.bowl ?? undefined);
      if (done) { this.bowl = null; this.served = true; }
    } finally { this.playing = false; }
  }
  /** A short tap on a customer: they say something. */
  private tapped(p: Phaser.Input.Pointer) {
    const t = this.tap; if (!t || t.id !== p.id) return; this.tap = null;
    if (this.panel || this.playing || this.leaving || this.time.now - t.t > 350 || Math.hypot(p.x - t.x, p.y - t.y) > 14 * this.U) return;
    const w = this.cameras.main.getWorldPoint(p.x, p.y), hit = this.folk.filter(f => f.im.getBounds().contains(w.x, w.y)).sort((a, b) => b.im.depth - a.im.depth)[0]; if (!hit) return;
    const line = hit.lines[hit.next++ % hit.lines.length];
    this.hush(); const el = document.createElement('div'); el.className = 'folk-say mg-panel'; el.innerHTML = `<span lang="ja">${ja(line.ja)}</span><small>${line.en}</small>`; document.body.appendChild(el);
    this.bubble = { el, im: hit.im, until: this.time.now + 5500 }; void say(line.ja); this.placeBubble();
  }
  private hush() { this.bubble?.el.remove(); this.bubble = undefined; }
  private placeBubble() {
    const b = this.bubble; if (!b) return; if (this.time.now > b.until || this.playing || this.panel) { this.hush(); return; }
    const c = this.cameras.main, r = b.im.getBounds(), dpr = this.scale.width / window.innerWidth, x = (r.centerX - c.worldView.x) * c.zoom / dpr, y = (r.top - c.worldView.y) * c.zoom / dpr, w = b.el.offsetWidth / 2 + 8;
    b.el.style.left = `${Math.min(window.innerWidth - w, Math.max(w, x))}px`; b.el.style.top = `${Math.max(b.el.offsetHeight + 8, y - 6)}px`;
  }
  /** Steam over the pots. */
  private breath() {
    if (!this.textures.exists('soft')) return;
    for (const [x, y] of this.R.steam) for (let i = 0; i < 4; i++) {
      const s = this.add.image(x, y, 'soft').setAlpha(0).setTint(0xfff0e0).setDepth(this.R.art === 'konbini' ? 471 : 1), w = 26 / s.width;
      this.tweens.add({ targets: s, y: y - 95, x: { from: x + (i % 2 ? -10 : 10), to: x + (i % 2 ? 22 : -18) }, scaleX: { from: w, to: w * 3.4 }, scaleY: { from: w, to: w * 3.8 }, alpha: { from: 0.26, to: 0 }, duration: 3000, delay: i * 750, repeat: -1, ease: 'Sine.out' });
    }
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height, cam = this.cameras.main;
    cam.setZoom(Math.max(W / W0, H / H0)).setBounds(0, 0, W0, H0); this.uiCam.setSize(W, H); this.place();
  }
  private place() {
    const { x, y } = this.pos; if (!this.player) return;
    let lo = -Infinity, hi = Infinity;
    for (const s of this.still) if (x > s.x0 - 45 && x < s.x1 + 45) { if (s.front(x, y)) lo = Math.max(lo, s.depth); else hi = Math.min(hi, s.depth); }
    const d = lo < hi ? (Number.isFinite(lo) && Number.isFinite(hi) ? (lo + hi) / 2 : Number.isFinite(lo) ? lo + 0.6 : Number.isFinite(hi) ? hi - 0.6 : y) : lo + 0.6;
    this.player.setPosition(x, y).setDepth(d);
    this.cameras.main.centerOn(x, y - this.R.hero * 0.45);
  }

  update(_t: number, ms: number) {
    const dt = Math.min(0.05, ms / 1000), mag = Math.min(1, this.joyVec.length()); let moved = { x: 0, y: 0 };
    if (mag > 0.12 && !this.leaving && !this.panel && !this.playing) {
      const v = this.joyVec.clone().normalize(), sp = SPEED * dt * Math.min(1, (mag - 0.12) / 0.6 + 0.35), dx = v.x * sp, dy = v.y * sp * 0.62; moved = { x: dx, y: dy };
      const ok = (a: number, b: number) => free(this.R, this.pos.x + a, this.pos.y + b, this.standing);
      // slide along walls: straight on, else turned a little either way
      const c = [[dx, dy], ...[0.5, -0.5, 1, -1, 1.35, -1.35].map(a => [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)])].find(([a, b]) => ok(a, b)); if (c) { this.pos.x += c[0]; this.pos.y += c[1]; }
      const o = OCTANTS[((Math.round(Math.atan2(v.y, v.x) / (Math.PI / 4)) % 8) + 8) % 8]; this.dir = FALLBACK[o.d].find(k => this.textures.exists(`ow-${k}-idle`)) ?? 'se'; this.hero?.setFlipX(o.flip);
      this.walkT += dt * (6 + 5 * mag); this.frame(`walk${1 + (Math.floor(this.walkT) % 4)}`);
    } else { this.walkT = 0; this.frame('idle'); }
    this.place();
    const { x, y } = this.pos, e = this.R.exit, de = fromDoor(this.R, x, y);
    if (mag <= 0.12 || de > e.r * 2.2) this.exitArmed = true;            // still holding the stick from outside: don't bounce back out
    if (!this.leaving && this.exitArmed && de < e.r && (this.R.open ? moved.x > 0 : moved.x * 0.355 + moved.y * 0.935 < -0.05)) this.leave();
    this.wayOut?.classList.toggle('show', !this.leaving && !this.playing && !this.panel && (!!this.R.open || de < e.r * 1.6) && !document.querySelector('.talk'));
    const t = this.R.ticket; if (t) { const d = Math.hypot(x - t.x, (y - t.y) * 1.5); if (d > t.r * 1.7) this.ticketArmed = true; if (d < t.r && this.ticketArmed && !this.panel && !this.leaving && (!(this.served || this.bowl) || mag <= 0.12)) {   // on your way out it only opens if you stop at it
       this.ticketArmed = false; this.joyId = -1; this.joyVec.set(0, 0); this.panel = ticketPanel(this.info.menu ?? [], bowl => { this.panel?.remove(); this.panel = undefined; if (bowl) { this.bowl = bowl; getUI().toast(`Ticket: <span lang="ja">${ja(BOWLS.find(b => b.id === bowl)!.ja)}</span>. Take it to the counter`, 2600); } }); } }
    if (this.acts) {
      const at = (k: { x: number; y: number; r: number }) => Math.hypot(x - k.x, (y - k.y) * 1.5) < k.r && !this.playing && !this.panel && !this.leaving, near = this.R.people.find(p => p.rival)?.rival?.near;
      const order = at(this.R.counter), duel = !!this.master && (this.R.owner ? order : !!near && at(near)), was = this.acts.classList.contains('show');
      if ((order || duel) && !was) getUI().banner(null);
      this.acts.classList.toggle('show', order || duel); this.acts.querySelector('.order')!.classList.toggle('on', order); this.acts.querySelector('.duel')?.classList.toggle('on', duel);
    }
    this.placeBubble();
    this.joyG.clear(); if (this.joyId >= 0) { const m = 70 * this.U; this.joyG.lineStyle(3, 0xffffff, 0.35).strokeCircle(this.joyBase.x, this.joyBase.y, m).fillStyle(0xffffff, 0.55).fillCircle(this.joyBase.x + this.joyVec.x * m, this.joyBase.y + this.joyVec.y * m, 26 * this.U); }
  }
  private frame(f: string) { const k = `ow-${this.dir}-${f}`; if (this.hero && this.textures.exists(k) && this.hero.texture.key !== k) { this.hero.setTexture(k); this.hero.setScale(this.R.hero / (this.hero.height * 0.985)); } }
  private async play() { if (!this.master || this.playing) return; this.playing = true; this.joyId = -1; this.joyVec.set(0, 0); this.acts?.classList.remove('show'); this.hush(); try { await challengeMatch(this.game, this.master); } finally { this.playing = false; } }
  private wayOut?: HTMLButtonElement;
  private leave() {
    if (this.leaving) return;
    this.leaving = true; getUI().banner(null); const bye = partingLine(this.R.art, this.served); const ui = getUI(), t0 = performance.now(), text = `「${toWritten(bye.ja)}」`;
    // the words stay up until they have been said in full, and a moment longer to read them
    ui.toast(text, 8000); void say(bye.ja, { speaker: this.voice, farewell: true, onEnd: () => ui.toastUntil(text, Math.max(1200, 3400 - (performance.now() - t0))) });
    setReturnPos(this.doorOut.x, this.doorOut.y);
    this.cameras.main.fadeOut(180, 0, 0, 0); this.time.delayedCall(200, () => this.scene.start('street', { fromShop: true, shop: this.poi }));
  }
}

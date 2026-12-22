import * as Phaser from 'phaser';

// Procedural visuals for the combat prototype, following the approved concept
// boards (night Dōtonbori, ink and lantern light). Placeholders until the art
// pipeline produces real sprites and painted backgrounds.

export function ensureTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('soft')) return;
  const make = (key: string, size: number, stops: [number, string][]) => {
    const tex = scene.textures.createCanvas(key, size, size)!;
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    tex.refresh();
  };
  make('soft', 128, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
  make('smoke', 128, [[0, 'rgba(255,255,255,0.9)'], [0.6, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
}

export interface Backdrop {
  layout(W: number, H: number, horizon: number): void;
  setLight(level: number): void; // 0..4
  lanterns: Phaser.GameObjects.Container[]; // the four the enemy steals light from
}

/** Night canal street: sky, building silhouettes with lit windows, hanging lanterns, wet stone reflections. */
export function buildBackdrop(scene: Phaser.Scene, U: number): Backdrop {
  const sky = scene.add.graphics().setDepth(0);
  const town = scene.add.graphics().setDepth(0);
  const street = scene.add.graphics().setDepth(1);
  const glows: Phaser.GameObjects.Image[] = [];
  const reflections: Phaser.GameObjects.Image[] = [];
  const string: Phaser.GameObjects.Container[] = [];
  const lanterns: Phaser.GameObjects.Container[] = [];
  const makeLantern = (scale: number) => {
    const glow = scene.add.image(0, 0, 'soft').setTint(0xff8a3d).setBlendMode(Phaser.BlendModes.ADD).setScale(1.1 * scale * U).setAlpha(0.4);
    const body = scene.add.ellipse(0, 0, 18 * scale * U, 26 * scale * U, 0xd8402a).setStrokeStyle(1.5 * U, 0x2a0d08);
    const cap = scene.add.rectangle(0, -14 * scale * U, 10 * scale * U, 4 * scale * U, 0x1a0b08);
    const c = scene.add.container(0, 0, [glow, body, cap]).setDepth(2);
    glows.push(glow);
    return c;
  };
  for (let i = 0; i < 14; i++) string.push(makeLantern(0.55));
  for (let i = 0; i < 4; i++) lanterns.push(makeLantern(1.15));
  for (let i = 0; i < 4; i++) reflections.push(scene.add.image(0, 0, 'soft').setTint(0xff6a2a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.18).setDepth(1));
  const wire = scene.add.graphics().setDepth(2);
  let light = 4;

  const layout = (W: number, H: number, horizon: number) => {
    sky.clear().fillGradientStyle(0x2a1a33, 0x2a1a33, 0x120c16, 0x120c16, 1).fillRect(0, 0, W, horizon);
    // building silhouettes on both banks, with warm windows
    town.clear();
    const rnd = new Phaser.Math.RandomDataGenerator(['yomichi']);
    for (let side = 0; side < 2; side++) {
      let x = side ? W * 0.55 : 0;
      const end = side ? W : W * 0.45;
      while (x < end) {
        const w = (40 + rnd.between(0, 60)) * U, h = horizon * (0.45 + rnd.frac() * 0.5);
        town.fillStyle(side ? 0x1a1220 : 0x1d1424, 1).fillRect(x, horizon - h, w, h);
        for (let wy = horizon - h + 10 * U; wy < horizon - 10 * U; wy += 16 * U)
          for (let wx = x + 6 * U; wx < x + w - 8 * U; wx += 12 * U)
            if (rnd.frac() < 0.35) town.fillStyle(rnd.frac() < 0.7 ? 0xffa04a : 0xff5a6a, 0.5 + rnd.frac() * 0.4).fillRect(wx, wy, 5 * U, 7 * U);
        x += w + rnd.between(2, 10) * U;
      }
    }
    // wet stone street receding toward the canal
    street.clear().fillGradientStyle(0x241a26, 0x241a26, 0x140e15, 0x140e15, 1).fillRect(0, horizon, W, H - horizon);
    street.lineStyle(1.5 * U, 0x352838, 0.6);
    for (let k = 1; k <= 7; k++) { const y = horizon + (H - horizon) * (k / 7) ** 1.7; street.lineBetween(0, y, W, y); }
    const vx = W * 0.62;
    for (let i = -8; i <= 12; i++) street.lineBetween(vx + i * W * 0.015, horizon, vx + i * W * 0.2, H);
    // a string of small lanterns across the street, four large ones along it
    wire.clear().lineStyle(1.5 * U, 0x0c070a, 1);
    const sy = horizon * 0.42;
    wire.beginPath(); wire.moveTo(0, sy);
    for (let i = 0; i <= 20; i++) { const t = i / 20; wire.lineTo(W * t, sy + Math.sin(t * Math.PI) * 26 * U); }
    wire.strokePath();
    string.forEach((l, i) => { const t = (i + 0.5) / string.length; l.setPosition(W * t, sy + Math.sin(t * Math.PI) * 26 * U + 12 * U); });
    lanterns.forEach((l, i) => {
      const x = W * (0.4 + 0.16 * i), y = horizon * 0.78;
      l.setPosition(x, y);
      reflections[i].setPosition(x, horizon + (H - horizon) * 0.35).setScale(0.5 * U, 2.6 * U);
    });
    setLight(light);
  };

  const setLight = (level: number) => {
    light = level;
    lanterns.forEach((l, i) => {
      const lit = i < level;
      (l.list[0] as Phaser.GameObjects.Image).setAlpha(lit ? 0.38 : 0.03);
      (l.list[1] as Phaser.GameObjects.Ellipse).setFillStyle(lit ? 0xd8402a : 0x3a1a16);
      reflections[i].setAlpha(lit ? 0.18 : 0);
    });
    const k = 0.25 + 0.75 * (level / 4);
    string.forEach(l => (l.list[0] as Phaser.GameObjects.Image).setAlpha(0.22 * k));
  };

  return { layout, setLight, lanterns };
}

/** Abura-akago: dark oily smoke around a bright core, with a faint figure inside. */
export function makeInkFlame(scene: Phaser.Scene, U: number, fx: boolean): Phaser.GameObjects.Container {
  const halo = scene.add.image(0, 0, 'soft').setTint(0xff5a14).setBlendMode(Phaser.BlendModes.ADD).setScale(1.1 * U).setAlpha(0.28);
  const body = scene.add.image(0, 2 * U, 'smoke').setTint(0x070405).setScale(1.7 * U, 2.0 * U).setAlpha(1);
  const fire = scene.add.image(0, 4 * U, 'soft').setTint(0xff6a1a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5 * U, 0.62 * U).setAlpha(0.9);
  const core = scene.add.circle(0, 6 * U, 6 * U, 0xffe8b0).setName('core');
  const figure = scene.add.container(0, 2 * U, [
    scene.add.circle(0, -9 * U, 3.5 * U, 0x2a0e06, 0.55),
    scene.add.ellipse(0, 3 * U, 7 * U, 14 * U, 0x2a0e06, 0.45),
  ]).setName('figure');
  const parts: Phaser.GameObjects.GameObject[] = [halo, body, fire, core, figure];
  const c = scene.add.container(0, 0, parts).setDepth(3);
  if (fx) {
    const smoke = scene.add.particles(0, 0, 'smoke', {
      speedY: { min: -60 * U, max: -25 * U }, speedX: { min: -18 * U, max: 18 * U },
      scale: { start: 0.55 * U, end: 1.7 * U }, alpha: { start: 0.95, end: 0 }, tint: 0x080506,
      lifespan: 1500, frequency: 35, quantity: 1,
    }).setDepth(2);
    const flames = scene.add.particles(0, 0, 'soft', {
      speedY: { min: -70 * U, max: -30 * U }, speedX: { min: -14 * U, max: 14 * U },
      scale: { start: 0.26 * U, end: 0 }, alpha: { start: 0.85, end: 0 }, tint: [0xffd27a, 0xff7a22, 0xd8341a],
      lifespan: 520, frequency: 30, quantity: 1, blendMode: 'ADD',
    }).setDepth(3);
    smoke.startFollow(c, 0, -14 * U); flames.startFollow(c, 0, 0);
    // smoke trails behind the body, flames sit inside it
    smoke.setDepth(2.5);
    c.setData('emitters', [smoke, flames]);
    c.once('destroy', () => { smoke.destroy(); flames.destroy(); });
  }
  return c;
}

/** Protagonist placeholder, seen from behind at three-quarters: dark haori, light hood, ponytail, sword at the hip. */
export function makeProtagonist(scene: Phaser.Scene, U: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const p = (pts: number[][], color: number, alpha = 1) => { g.fillStyle(color, alpha).fillPoints(pts.map(([x, y]) => new Phaser.Math.Vector2(x * U, y * U)), true); };
  g.fillStyle(0x000000, 0.45).fillEllipse(8 * U, 64 * U, 90 * U, 20 * U);
  p([[-16, 40], [-4, 40], [-6, 64], [-20, 64]], 0x15131a);              // trousers
  p([[4, 40], [18, 40], [22, 64], [6, 64]], 0x15131a);
  p([[-30, -6], [30, -8], [38, 46], [-36, 48]], 0x1d1b25);              // haori, back view
  p([[-6, 4], [10, 4], [8, 26], [-4, 26]], 0x6f6a74, 0.55);             // faded crest on the back
  p([[-20, -14], [22, -16], [26, -2], [-22, 0]], 0xc9b79a);             // light hood: keeps the silhouette readable on dark streets
  g.fillStyle(0x16121a, 1).fillCircle(4 * U, -30 * U, 17 * U);          // head of dark hair
  p([[8, -44], [30, -52], [22, -36]], 0x16121a);                        // tied-back hair
  g.lineStyle(5 * U, 0x2b1d14, 1).lineBetween(26 * U, 18 * U, 60 * U, 34 * U); // sheathed sword
  g.lineStyle(3 * U, 0xb08a4a, 1).lineBetween(24 * U, 17 * U, 30 * U, 20 * U);
  const rim = scene.add.image(-6 * U, 0, 'soft').setTint(0xff8a3d).setBlendMode(Phaser.BlendModes.ADD).setScale(1.3 * U, 1.8 * U).setAlpha(0.12);
  return scene.add.container(0, 0, [rim, g]).setDepth(4);
}

/**
 * Target seal in the "Lanternlit Osaka Fantasy" style: translucent dark disc, thin hand-brushed double ring
 * with small ticks, soft glow, brush-serif glyph. The ring and glow carry the branch colour; a small outlined
 * badge carries the branch mark, so colour is never the only cue.
 */
export function makeSeal(scene: Phaser.Scene, U: number, text: string, color: number, opts: { size?: number; kanji?: boolean; mark?: string; label?: boolean } = {}) {
  const r = (opts.size ?? 25) * U;
  const tint = Phaser.Display.Color.IntegerToColor(color);
  const light = Phaser.Display.Color.Interpolate.ColorWithColor(tint, Phaser.Display.Color.IntegerToColor(0xf3e9d6), 100, 40);
  const ring = Phaser.Display.Color.GetColor(light.r, light.g, light.b);
  const glow = scene.add.image(0, 0, 'soft').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale((r / 64) * 2.2).setAlpha(0.32);
  const t0 = (): Phaser.GameObjects.Text => scene.add.text(0, 1 * U, text, {
    fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif',
    fontSize: `${Math.round(opts.label ? r * 0.44 : text.length > 2 ? r * 0.6 : text.length > 1 ? r * 0.78 : r * 1.02)}px`, color: '#f6efe2', fontStyle: 'bold',
  }).setOrigin(0.5).setShadow(0, 0, '#' + color.toString(16).padStart(6, '0'), 10 * U, false, true);
  if (scene.textures.exists('seal-ring')) {
    // ChatGPT art: one neutral seal ring, tinted per branch in code (smoky dark fill stays dark)
    const ringImg = scene.add.image(0, 0, 'seal-ring').setDisplaySize(r * 2.75, r * 2.75).setTint(ring);
    const t = t0();
    const items: Phaser.GameObjects.GameObject[] = [glow, ringImg, t];
    if (opts.mark) {
      const bx = r * 0.8, by = -r * 0.8;
      items.push(scene.add.circle(bx, by, r * 0.3, 0x0b0709, 0.92).setStrokeStyle(1.2 * U, color, 1),
        scene.add.text(bx, by, opts.mark, { fontFamily: '"Shippori Mincho", "Hiragino Sans", serif', fontSize: `${Math.round(r * 0.36)}px`, color: '#' + ring.toString(16).padStart(6, '0'), fontStyle: 'bold' }).setOrigin(0.5));
    }
    const c = scene.add.container(0, 0, items).setDepth(20);
    c.setData('label', t);
    return c;
  }
  const disc = scene.add.circle(0, 0, r, 0x0b0709, 0.5);
  const g = scene.add.graphics();
  // brushed outer ring: a few slightly offset strokes of varying weight
  const strokes: [number, number, number, number, number][] = [[0, 1.0, 2.2, 0.95, 0], [0.6, 0.98, 1.2, 0.55, 0.4], [-0.5, 1.02, 0.9, 0.35, 1.3]];
  for (const [off, k, w, a, rot] of strokes) {
    g.lineStyle(w * U, ring, a).beginPath();
    g.arc(off * U * 0.4, 0, r * k, rot, rot + Math.PI * 1.92, false);
    g.strokePath();
  }
  g.lineStyle(0.8 * U, ring, 0.35).strokeCircle(0, 0, r * 0.82);
  for (let i = 0; i < 4; i++) { // small ticks just outside the ring
    const ang = i * Math.PI / 2 + Math.PI / 4;
    g.lineStyle(1.2 * U, ring, 0.6).lineBetween(Math.cos(ang) * r * 1.06, Math.sin(ang) * r * 1.06, Math.cos(ang) * r * 1.18, Math.sin(ang) * r * 1.18);
  }
  const size = opts.label ? r * 0.44 : text.length > 2 ? r * 0.6 : text.length > 1 ? r * 0.78 : r * 1.02;
  const t = scene.add.text(0, 1 * U, text, {
    fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif',
    fontSize: `${Math.round(size)}px`, color: '#f6efe2', fontStyle: 'bold',
  }).setOrigin(0.5).setShadow(0, 0, '#' + color.toString(16).padStart(6, '0'), 10 * U, false, true);
  const items: Phaser.GameObjects.GameObject[] = [glow, disc, g, t];
  if (opts.mark) {
    const bx = r * 0.74, by = -r * 0.74;
    items.push(scene.add.circle(bx, by, r * 0.3, 0x0b0709, 0.92).setStrokeStyle(1.2 * U, color, 1),
      scene.add.text(bx, by, opts.mark, { fontFamily: '"Shippori Mincho", "Hiragino Sans", serif', fontSize: `${Math.round(r * 0.36)}px`, color: '#' + ring.toString(16).padStart(6, '0'), fontStyle: 'bold' }).setOrigin(0.5));
  }
  const c = scene.add.container(0, 0, items).setDepth(20);
  c.setData('label', t);
  return c;
}

// ---------- painted background plates (ChatGPT art, first asset pack) ----------
export interface Plate {
  key: string; url: string; w: number; h: number;
  focusX: number; focusY: number;         // which part of the painting to keep when the screen crops it
  lamps: [number, number][];              // the four lamps Abura-akago steals light from (normalized)
}
export const PLATES: Plate[] = [
  // Spiritbound-style neon Dōtonbori (approved direction). Lamps: two hanging lanterns and two railing lanterns.
  { key: 'plate-neon-moon', url: 'art/plates/dotonbori-neon-moon.webp', w: 1672, h: 941, focusX: 0.45, focusY: 0.8,
    lamps: [[0.066, 0.255], [0.242, 0.31], [0.263, 0.52], [0.706, 0.52]] },
];

/** A painted plate scaled to cover the screen, with lamp glows that flicker and can be stolen, and drifting petals. */
export function buildPlateBackdrop(scene: Phaser.Scene, U: number, plate: Plate): Backdrop {
  const img = scene.add.image(0, 0, plate.key).setOrigin(0).setDepth(0);
  const lanterns = plate.lamps.map(() => {
    const glow = scene.add.image(0, 0, 'soft').setTint(0xffa04a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
    return scene.add.container(0, 0, [glow]).setDepth(1);
  });
  lanterns.forEach((l, i) => scene.tweens.add({ targets: l.list[0], scale: '+=0.06', yoyo: true, repeat: -1, duration: 900 + i * 230, ease: 'Sine.easeInOut' }));
  const petals = scene.add.particles(0, 0, 'soft', {
    x: { min: 0, max: 1 }, y: -10, speedY: { min: 18 * U, max: 40 * U }, speedX: { min: -25 * U, max: 10 * U },
    scale: { min: 0.03 * U, max: 0.06 * U }, tint: [0xffc4d6, 0xff9fbf], alpha: { start: 0.9, end: 0.2 },
    lifespan: 9000, frequency: 420, rotate: { min: 0, max: 360 },
  }).setDepth(6);
  let light = 4, W = 0, H = 0;
  const layout = (w: number, h: number) => {
    W = w; H = h;
    const s = Math.max(W / plate.w, H / plate.h);
    const ox = (W - plate.w * s) * plate.focusX, oy = (H - plate.h * s) * plate.focusY;
    img.setScale(s).setPosition(ox, oy);
    lanterns.forEach((l, i) => {
      const [nx, ny] = plate.lamps[i];
      l.setPosition(ox + nx * plate.w * s, oy + ny * plate.h * s);
      (l.list[0] as Phaser.GameObjects.Image).setScale(0.9 * s * 1.6);
    });
    petals.setPosition(0, 0);
    petals.ops.x.loadConfig({ x: { min: 0, max: W } });
    setLight(light);
  };
  const setLight = (level: number) => {
    light = level;
    lanterns.forEach((l, i) => (l.list[0] as Phaser.GameObjects.Image).setAlpha(i < level ? 0.35 : 0));
    // stolen light darkens the whole painting a step at a time
    const v = Math.round(255 * (0.55 + 0.45 * (level / 4)));
    img.setTint(Phaser.Display.Color.GetColor(v, v, Math.min(255, v + 12)));
  };
  return { layout: (w, h) => layout(w, h), setLight, lanterns };
}

// Shop interiors, generated from rulebooks. Every real shop has a seed (from its name and place), so the same shop
// always makes the same room and different shops make different ones: nothing is stored. Each rulebook says what a
// konbini / ramen shop / teishoku / izakaya must have and where; the seed chooses sizes, layout, colours and menus.
// Japanese on signs and menus: tools/data/interior_text (checked by the language reviewer).

export type ShopType = 'konbini' | 'noodle' | 'teishoku' | 'izakaya' | 'boutique' | 'sweets';
export interface Piece { kind: string; x: number; y: number; w: number; d: number; h: number; color: number; top?: number; front?: number; label?: string; block?: boolean; lit?: boolean }
export interface Room {
  type: ShopType; name: string; w: number; d: number; floor: number; floor2: number; wall: number; trim: number;
  door: { x: number; y: number }; pieces: Piece[]; staff: { x: number; y: number }[]; signs: { text: string; x: number; y: number; z: number; color: string }[];
  greeting: string; menu?: string[]; brand?: 'seven' | 'family' | 'lawson' | 'other';
}
export interface ShopPoi { n: string; x: number; y: number; shop?: string; amenity?: string; cuisine?: string; brand?: string; painted?: boolean }

/** Which rulebook a place uses (null: not enterable yet). */
export function shopType(p: ShopPoi): ShopType | null {
  const n = p.n;
  if (p.painted) return 'sweets';      // it has a painted room of its own (world/paintedRooms.ts): this only lets the door open
  if (p.shop === 'convenience') return 'konbini';
  if (['clothes', 'boutique', 'jewelry', 'bag', 'shoes', 'watches', 'fashion_accessories'].includes(p.shop ?? '')) return 'boutique';
  if (p.amenity === 'cafe' || ['confectionery', 'pastry', 'tea'].includes(p.shop ?? '') || /カフェ|甘味|和菓子|パフェ|たい焼/.test(n)) return 'sweets';
  if (p.cuisine === 'ramen' || p.cuisine === 'noodle' || p.cuisine === 'udon' || p.cuisine === 'soba' || /ラーメン|らーめん|拉麺|うどん|そば|蕎麦|麺/.test(n)) return 'noodle';
  if (/定食|食堂|やよい軒|大戸屋|松屋|すき家|吉野家|なか卯/.test(n) || p.cuisine === 'beef_bowl') return 'teishoku';
  if (p.amenity === 'pub' || p.cuisine === 'izakaya' || /居酒屋|酒場|串カツ|串かつ|焼鳥|やきとり/.test(n)) return 'izakaya';
  return null;
}

/** A small seeded random generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { r, int: (a0: number, b0: number) => a0 + Math.floor(r() * (b0 - a0 + 1)), pick: <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)], chance: (p: number) => r() < p, range: (a0: number, b0: number) => a0 + r() * (b0 - a0) };
}
export function shopSeed(p: ShopPoi) {
  let h = 2166136261;
  for (const ch of `${p.n}|${Math.round(p.x)}|${Math.round(p.y)}`) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---- words on signs and menus (language review) ----
const NOODLE_MENU = {
  ramen: ['醤油{しょうゆ}ラーメン', '味噌{みそ}ラーメン', '塩{しお}ラーメン', 'とんこつラーメン', 'つけ麺{めん}', '替{か}え玉{だま}', '味玉{あじたま}', 'チャーシュー', '餃子{ぎょうざ}', 'ライス', 'ビール'],
  udon: ['かけうどん', 'きつねうどん', 'たぬきうどん', '肉{にく}うどん', 'カレーうどん', 'ざるうどん', 'ぶっかけうどん', '釜揚{かまあ}げうどん', '天{てん}ぷら', 'おにぎり', 'いなり'],
  soba: ['かけそば', 'ざるそば', '天{てん}ぷらそば', 'きつねそば', 'たぬきそば', '月見{つきみ}そば', 'とろろそば', 'かつ丼{どん}', '親子丼{おやこどん}'],
};
const TEISHOKU_MENU = ['唐揚{からあ}げ定食{ていしょく}', '焼{や}き魚{ざかな}定食{ていしょく}', '生姜焼{しょうがや}き定食{ていしょく}', 'とんかつ定食{ていしょく}', 'さば味噌{みそ}定食{ていしょく}', 'チキン南蛮{なんばん}定食{ていしょく}', 'ハンバーグ定食{ていしょく}', '豚汁{とんじる}', 'ご飯{はん}大盛{おおも}り', '冷奴{ひややっこ}'];
const IZAKAYA_MENU = ['生{なま}ビール', 'ハイボール', 'レモンサワー', '日本酒{にほんしゅ}', '焼{や}き鳥{とり}', '枝豆{えだまめ}', '唐揚{からあ}げ', '刺身{さしみ}盛{も}り合{あ}わせ', 'だし巻{ま}き玉子{たまご}', 'ポテトサラダ', '串{くし}カツ', 'お茶漬{ちゃづ}け'];
const BOUTIQUE_SIGNS = ['新作{しんさく}', '春{はる}の装{よそお}い', 'お直{なお}し承{うけたまわ}ります', '試着室{しちゃくしつ}', 'レジ', '限定品{げんていひん}'];
const SWEETS_MENU = ['抹茶{まっちゃ}ラテ', '抹茶{まっちゃ}パフェ', 'わらび餅{もち}', 'どら焼{や}き', 'たい焼{や}き', 'ソフトクリーム', '大福{だいふく}', 'ほうじ茶{ちゃ}', 'みたらし団子{だんご}', 'かき氷{ごおり}'];
const KONBINI_AISLES = ['おにぎり', 'お弁当{べんとう}', 'パン', 'お菓子{かし}', '飲{の}み物{もの}', 'アイス', '日用品{にちようひん}', '雑誌{ざっし}', 'お酒{さけ}', 'カップ麺{めん}', '冷凍食品{れいとうしょくひん}'];

const shade = (c: number, k: number) => ((Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k)) >>> 0;

export function generateRoom(p: ShopPoi, frontage = 10): Room {
  const type = shopType(p) ?? 'izakaya';
  const R = rng(shopSeed(p));
  const pieces: Piece[] = [], staff: Room['staff'] = [], signs: Room['signs'] = [];
  const add = (q: Piece) => { pieces.push({ block: true, ...q }); return q; };
  const wood = R.pick([0x7a5236, 0x8a6040, 0x5a3a26, 0x9a7048, 0x6a4a34]);

  if (type === 'konbini') {
    const brand: Room['brand'] = /セブン|7-ELEVEN/i.test(p.n + (p.brand ?? '')) ? 'seven' : /ファミリーマート|FamilyMart/i.test(p.n + (p.brand ?? '')) ? 'family' : /ローソン|LAWSON/i.test(p.n + (p.brand ?? '')) ? 'lawson' : 'other';
    const accent = { seven: 0xf58220, family: 0x1aa34a, lawson: 0x1d6fd6, other: 0xd84a4a }[brand];
    const w = Math.round(Math.min(16, Math.max(9, frontage * R.range(0.8, 1.1)))), d = R.int(9, 13);
    const doorLeft = R.chance(0.5), doorX = doorLeft ? R.range(1.6, 2.6) : w - R.range(1.6, 2.6);
    // drink fridges along the back wall, lit
    for (let x = 0.3; x < w - 1.2; x += 1.2) add({ kind: 'fridge', x, y: 0.2, w: 1.15, d: 0.8, h: 2.1, color: 0xdde6ee, front: 0xbfe8ff, lit: true });
    // register counter by the door, on the other side from it (hot-snack case at its end)
    const cx = doorLeft ? w - R.range(4.2, 5.2) : R.range(0.8, 1.6), cw = R.range(3.2, 4.2), cy = d - R.range(3.4, 4.2);
    add({ kind: 'counter', x: cx, y: cy, w: cw, d: 0.8, h: 1.0, color: 0xf0ece4, top: 0xd8d2c8, front: accent });
    add({ kind: 'hotcase', x: cx + (doorLeft ? 0 : cw - 0.8), y: cy - 0.05, w: 0.8, d: 0.7, h: 1.45, color: 0xe8e0d0, front: 0xffcf7a, lit: true });
    staff.push({ x: cx + cw / 2, y: cy - 0.7 });
    // shelf aisles (gondolas) in the middle, running front to back
    const aisles = R.int(2, Math.max(2, Math.floor((w - 3) / 2.2))), ay0 = 2.0, ay1 = cy - 1.3;
    const usable = doorLeft ? [0.8, cx - 1.2] : [cx + cw + 1.2, w - 0.8];
    for (let i = 0; i < aisles; i++) {
      const x = usable[0] + (usable[1] - usable[0]) * (i + 0.5) / aisles - 0.45;
      if (ay1 - ay0 < 2) break;
      add({ kind: 'shelf', x, y: ay0, w: 0.9, d: ay1 - ay0, h: R.range(1.4, 1.7), color: 0xe4e0da, top: 0xcfc9c0, front: 0xffffff });
      signs.push({ text: KONBINI_AISLES[(i * 3 + R.int(0, 9)) % KONBINI_AISLES.length], x: x + 0.45, y: ay0 + 0.3, z: 2.3, color: '#' + accent.toString(16).padStart(6, '0') });
    }
    // magazine rack along the front window, ATM and copy machine near the door, ice-cream freezer
    add({ kind: 'rack', x: doorLeft ? doorX + 1.4 : 0.6, y: d - 0.7, w: Math.min(4, w * 0.35), d: 0.5, h: 1.2, color: 0xd8d0c8, front: 0xff7a7a });
    add({ kind: 'atm', x: doorLeft ? 0.25 : w - 1.0, y: d - 2.4, w: 0.75, d: 0.7, h: 1.6, color: 0x9aa4b0, front: 0x4a8acc, lit: true });
    add({ kind: 'copier', x: doorLeft ? 0.25 : w - 1.2, y: d - 3.8, w: 0.95, d: 0.75, h: 1.2, color: 0xe8e8ec, top: 0xc8c8d0 });
    if (R.chance(0.8)) add({ kind: 'freezer', x: usable[0] + 0.2, y: ay1 + 0.2, w: 1.8, d: 0.8, h: 0.85, color: 0xeef4f8, top: 0xa8dcff, lit: true });
    return { type, name: p.n, w, d, floor: 0xd8d4cc, floor2: 0xc8c4bc, wall: 0xf4f2ee, trim: accent, door: { x: doorX, y: d }, pieces, staff, signs, greeting: 'いらっしゃいませ！', brand };
  }

  if (type === 'noodle') {
    const kind = /うどん/.test(p.n) || p.cuisine === 'udon' ? 'udon' : /そば|蕎麦/.test(p.n) || p.cuisine === 'soba' ? 'soba' : 'ramen';
    const w = Math.round(Math.min(10, Math.max(5, frontage * R.range(0.5, 0.8)))), d = R.int(8, 12);
    const doorX = R.chance(0.5) ? 1.4 : w - 1.4, doorLeft = doorX < w / 2;
    // the ticket machine (券売機) just inside the door, with its menu buttons
    const menu = [...NOODLE_MENU[kind]].sort(() => R.r() - 0.5).slice(0, R.int(6, 9));
    add({ kind: 'ticket', x: doorLeft ? 0.2 : w - 1.0, y: d - 2.2, w: 0.8, d: 0.6, h: 1.8, color: 0xc8ccd2, front: 0xfff4c0, lit: true, label: 'ticket' });
    // kitchen along the back, a long counter with stools facing it; L-shaped in wider shops
    const ky = R.range(1.8, 2.6);
    add({ kind: 'kitchen', x: 0.2, y: 0.2, w: w - 0.4, d: ky - 1.3, h: 1.1, color: 0xb8bcc2, top: 0xd0d4d8 });
    add({ kind: 'counter', x: 0.4, y: ky, w: w - 0.8, d: 0.6, h: 1.05, color: wood, top: shade(wood, 1.25) });
    // staff work in the gap between the stoves and the counter
    staff.push({ x: w / 2 + R.range(-1, 1), y: ky - 0.55 });
    if (R.chance(0.5)) staff.push({ x: R.range(1, w - 1), y: ky - 0.55 });
    const seats = Math.floor((w - 1) / 0.65);
    for (let i = 0; i < seats; i++) add({ kind: 'stool', x: 0.7 + i * 0.65, y: ky + 0.9, w: 0.38, d: 0.38, h: 0.7, color: R.chance(0.5) ? 0xb83a2a : 0x2a2a2a, block: false });
    if (w >= 7 && d >= 10) for (let i = 0; i < R.int(1, 2); i++) add({ kind: 'table', x: (doorLeft ? w - 2.4 : 0.8), y: ky + 2.6 + i * 2.1, w: 1.4, d: 0.9, h: 0.72, color: wood, top: shade(wood, 1.2) });
    add({ kind: 'water', x: doorLeft ? w - 0.9 : 0.3, y: d - 1.6, w: 0.6, d: 0.5, h: 1.2, color: 0xd0d6dc, front: 0x8ac8ff });
    // menu boards on the back wall
    menu.slice(0, 4).forEach((m, i) => signs.push({ text: m, x: 0.8 + i * (w - 1.6) / 4, y: 0.15, z: 2.4, color: '#ffe9b0' }));
    return { type, name: p.n, w, d, floor: R.pick([0x3a2c24, 0x4a3a2e, 0x2e2a28]), floor2: 0x352a22, wall: R.pick([0xe8dcc4, 0xd8c8a8, 0xf0e4cc]), trim: R.pick([0xb83a2a, 0x2a2a2a, 0x8a5a2a]), door: { x: doorX, y: d }, pieces, staff, signs, greeting: 'いらっしゃいませ！', menu };
  }

  if (type === 'boutique') {
    // a high-end shop: pale walls, racks along both side walls, display tables down the middle, mannequins in the
    // window, the till at the back and a fitting room in the corner
    const w = Math.round(Math.min(14, Math.max(7, frontage * R.range(0.8, 1.0)))), d = R.int(9, 13);
    const doorX = w / 2 + R.range(-1, 1);
    const rack = R.pick([0x2a2622, 0x8a7a5a, 0xc8c0b0]), cloth = [0x8a3a3a, 0x2a3a5a, 0xd8d0c0, 0x3a5a4a, 0xc89a5a, 0x1a1a1e];
    for (const side of [0, 1]) {
      const x = side ? w - 0.7 : 0.2;
      add({ kind: 'rack', x, y: 1.6, w: 0.5, d: d - 4.4, h: 1.7, color: rack, front: R.pick(cloth) });
    }
    for (let i = 0; i < R.int(1, 3); i++) add({ kind: 'table', x: w / 2 - 0.8, y: 2.4 + i * 2.2, w: 1.6, d: 1.0, h: 0.85, color: R.pick([0xe8e0d4, 0x6a4a34, 0x2a2622]), top: R.pick(cloth) });
    for (const mx of [1.2, w - 1.8]) add({ kind: 'mannequin', x: mx, y: d - 1.6, w: 0.5, d: 0.4, h: 1.8, color: 0xe8e2d8, front: R.pick(cloth), lit: true });
    add({ kind: 'counter', x: w / 2 - 1.3, y: 0.3, w: 2.6, d: 0.6, h: 1.0, color: 0xf0ece4, top: 0xc8a878 });
    staff.push({ x: w / 2, y: 0.2 + 0.1 }); if (R.chance(0.6)) staff.push({ x: R.range(1.5, w - 1.5), y: R.range(3, d - 3) });
    add({ kind: 'fitting', x: R.chance(0.5) ? 0.2 : w - 1.4, y: 0.2, w: 1.2, d: 1.2, h: 2.2, color: 0xd8d0c4, front: 0x8a3a3a });
    BOUTIQUE_SIGNS.slice(0, 3).forEach((m, i) => signs.push({ text: m, x: 1 + i * (w - 2) / 3, y: 0.15, z: 2.5, color: '#3a2e26' }));
    return { type, name: p.n, w, d, floor: R.pick([0xc8b8a0, 0xd8d0c4, 0x8a6a4c]), floor2: 0xc0b098, wall: R.pick([0xf4f0e8, 0xece6dc, 0xf8f4ee]), trim: R.pick([0xc8a050, 0x2a2622, 0x8a6a4c]), door: { x: doorX, y: d }, pieces, staff, signs, greeting: 'いらっしゃいませ。' };
  }

  if (type === 'sweets') {
    // a café / sweets shop: a lit glass case of sweets by the door, the counter behind it, small tables to sit at
    const w = Math.round(Math.min(12, Math.max(6, frontage * R.range(0.7, 0.95)))), d = R.int(8, 12);
    const caseLeft = R.chance(0.5), doorX = caseLeft ? w - 1.5 : 1.5;
    const menu = [...SWEETS_MENU].sort(() => R.r() - 0.5).slice(0, R.int(6, 8));
    add({ kind: 'showcase', x: caseLeft ? 0.4 : w - 3.4, y: d - 3.0, w: 3.0, d: 0.8, h: 1.1, color: shade(wood, 1.1), front: 0xffe0b0, lit: true });
    add({ kind: 'counter', x: caseLeft ? 0.4 : w - 3.4, y: 0.6, w: 3.0, d: 0.6, h: 1.0, color: wood, top: shade(wood, 1.3) });
    add({ kind: 'kitchen', x: caseLeft ? 0.2 : w - 3.6, y: 0.1, w: 3.4, d: 0.4, h: 1.6, color: 0xb8bcc2 });
    staff.push({ x: caseLeft ? 1.9 : w - 1.9, y: 0.3 });
    const tx0 = caseLeft ? 4.2 : 0.8, tx1 = caseLeft ? w - 0.8 : w - 4.2;
    for (let y = 1.2; y < d - 2.4; y += 2.0) for (let x = tx0; x < tx1 - 0.8; x += 2.0) {
      add({ kind: 'table', x, y, w: 0.8, d: 0.8, h: 0.72, color: wood, top: shade(wood, 1.2) });
      for (const sy of [-0.5, 0.9]) add({ kind: 'chair', x: x + 0.2, y: y + sy, w: 0.4, d: 0.4, h: 0.85, color: shade(wood, 0.8), block: false });
    }
    menu.slice(0, 4).forEach((m, i) => signs.push({ text: m, x: 0.8 + i * (w - 1.6) / 4, y: 0.12, z: 2.4, color: '#fff1d6' }));
    return { type, name: p.n, w, d, floor: R.pick([0x8a6a4c, 0x9a7a58, 0x6a4e38]), floor2: 0x7a5c42, wall: R.pick([0xf2e8d6, 0xe8dcc4, 0xf6eee0]), trim: R.pick([0x3a5a3a, 0x8a3a2a, 0x2a2622]), door: { x: doorX, y: d }, pieces, staff, signs, greeting: 'いらっしゃいませ〜', menu };
  }

  if (type === 'teishoku') {
    const w = Math.round(Math.min(14, Math.max(7, frontage * R.range(0.7, 1.0)))), d = R.int(9, 13);
    const doorX = R.chance(0.5) ? 1.5 : w - 1.5, doorLeft = doorX < w / 2;
    const menu = [...TEISHOKU_MENU].sort(() => R.r() - 0.5).slice(0, R.int(6, 9));
    add({ kind: 'ticket', x: doorLeft ? 0.2 : w - 1.0, y: d - 2.2, w: 0.8, d: 0.6, h: 1.8, color: 0xc8ccd2, front: 0xfff4c0, lit: true, label: 'ticket' });
    // kitchen pass-through at the back
    add({ kind: 'kitchen', x: 0.2, y: 0.2, w: w - 0.4, d: 0.9, h: 1.1, color: 0xc0c4c8, top: 0xd8dcde });
    add({ kind: 'counter', x: w * R.range(0.15, 0.3), y: 1.9, w: w * R.range(0.4, 0.55), d: 0.5, h: 1.05, color: wood, top: shade(wood, 1.25) });
    staff.push({ x: w / 2, y: 1.5 });
    // tables in a grid (two- and four-seaters)
    const cols = Math.max(1, Math.floor((w - 1.5) / 2.6)), rows = Math.max(1, Math.floor((d - 5.2) / 2.3));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (R.chance(0.12)) continue;
      const four = R.chance(0.6), tx = 1.0 + c * (w - 2) / cols, ty = 3.2 + r * 2.3;
      add({ kind: 'table', x: tx, y: ty, w: four ? 1.4 : 0.9, d: 0.8, h: 0.72, color: wood, top: shade(wood, 1.2) });
      for (const sx of four ? [0.15, 0.85] : [0.25]) for (const sy of [-0.55, 0.95]) add({ kind: 'chair', x: tx + sx, y: ty + sy, w: 0.42, d: 0.42, h: 0.85, color: shade(wood, 0.8), block: false });
    }
    add({ kind: 'trays', x: doorLeft ? w - 1.4 : 0.3, y: d - 2.8, w: 1.1, d: 0.5, h: 1.3, color: 0xb0a490, label: 'trays' });
    add({ kind: 'water', x: doorLeft ? w - 0.9 : 0.3, y: d - 1.4, w: 0.6, d: 0.5, h: 1.2, color: 0xd0d6dc, front: 0x8ac8ff });
    menu.slice(0, 5).forEach((m, i) => signs.push({ text: m, x: 0.8 + i * (w - 1.6) / 5, y: 0.15, z: 2.5, color: '#fff1d0' }));
    return { type, name: p.n, w, d, floor: R.pick([0xb8a68a, 0xa89878, 0xc4b498]), floor2: 0xa8987c, wall: R.pick([0xf4ecdc, 0xece0c8, 0xf8f0e4]), trim: R.pick([0x6a4a2a, 0x2a4a6a, 0x8a2a2a]), door: { x: doorX, y: d }, pieces, staff, signs, greeting: 'いらっしゃいませ！', menu };
  }

  // izakaya: a counter on one side, a raised tatami area (座敷) or tables on the other, lanterns, menu strips on the wall
  const w = Math.round(Math.min(14, Math.max(7, frontage * R.range(0.7, 1.0)))), d = R.int(10, 14);
  const counterLeft = R.chance(0.5), doorX = counterLeft ? w - 1.5 : 1.5;
  const menu = [...IZAKAYA_MENU].sort(() => R.r() - 0.5).slice(0, R.int(7, 10));
  add({ kind: 'kitchen', x: counterLeft ? 0.2 : w - 1.0, y: 0.2, w: 0.8, d: d - 3.5, h: 1.0, color: 0x9a9ea4, top: 0xb8bcc0 });
  add({ kind: 'counter', x: counterLeft ? 2.4 : w - 3.0, y: 0.6, w: 0.6, d: d - 4.4, h: 1.05, color: wood, top: shade(wood, 1.3) });
  const sx = counterLeft ? 1.6 : w - 1.6;
  staff.push({ x: sx, y: (d - 3.5) / 2 }); if (R.chance(0.6)) staff.push({ x: sx, y: (d - 3.5) / 2 + 2 });
  for (let y = 1.0; y < d - 4.2; y += 0.7) add({ kind: 'stool', x: counterLeft ? 3.2 : w - 3.6, y, w: 0.38, d: 0.38, h: 0.7, color: 0x2a2220, block: false });
  const zashiki = R.chance(0.65), zx = counterLeft ? 4.2 : 0.3, zw = w - 4.5;
  if (zashiki && zw > 2.5) {
    add({ kind: 'tatami', x: zx, y: 0.3, w: zw, d: d - 4.5, h: 0.4, color: 0xb8b070, top: 0xc8c078, block: true });
    for (let y = 0.9; y < d - 5; y += 2.0) for (let x = zx + 0.5; x < zx + zw - 1.2; x += 2.2) add({ kind: 'lowtable', x, y, w: 1.3, d: 0.8, h: 0.75, color: shade(wood, 0.9), top: shade(wood, 1.1) });
  } else for (let y = 1.0; y < d - 4.5; y += 2.2) for (let x = zx + 0.3; x < zx + zw - 1.2; x += 2.3) {
    add({ kind: 'table', x, y, w: 1.2, d: 0.8, h: 0.72, color: wood, top: shade(wood, 1.2) });
    for (const sy of [-0.55, 0.95]) add({ kind: 'chair', x: x + 0.4, y: y + sy, w: 0.4, d: 0.4, h: 0.85, color: shade(wood, 0.75), block: false });
  }
  for (let i = 0; i < R.int(2, 4); i++) add({ kind: 'lantern', x: 0.8 + R.r() * (w - 1.6), y: 0.8 + R.r() * (d - 5), w: 0.4, d: 0.4, h: 0.5, color: 0xd8402a, lit: true, block: false });
  menu.forEach((m, i) => signs.push({ text: m, x: 0.6 + i * (w - 1.2) / menu.length, y: 0.12, z: 2.2, color: '#f6eedc' }));
  return { type, name: p.n, w, d, floor: R.pick([0x2e2622, 0x3a2e26, 0x26201c]), floor2: 0x302620, wall: R.pick([0x5a4434, 0x6a5240, 0x4a3a2e]), trim: 0xb8302a, door: { x: doorX, y: d }, pieces, staff, signs, greeting: 'いらっしゃいませー！', menu };
}

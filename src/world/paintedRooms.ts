// Shops with a painted interior. Everything is in the painting's own pixels (1672 x 941): where you can walk, what you
// can walk behind, where the staff and customers are. The cut-outs come from tools/cut_shops.py.
import CUT from './paintedRooms.json';
import type { CrowdKind, Regular } from './crowd';
import type { ShopPoi } from './interiors';

export type Pt = [number, number];
export interface Thing { key: string; at: Pt; /** the line its front stands on, left to right: below it you are in front */ base: Pt[]; /** which way the drawing order falls for people standing still */ depth: number }
export interface Spot { x: number; y: number; flip?: boolean; depth: number }
export interface PaintedRoom {
  art: 'ramen' | 'konbini'; day?: boolean;               // has a daylight painting too (same layout)
  crowd: CrowdKind;
  floor: Pt[]; blocks: Pt[][]; things: Thing[];
  start: Pt; exit: { x: number; y: number; r: number };
  hero: number;                                        // a standing adult's height
  people: (Regular & { spots?: Spot[] })[]; seats?: Spot[];     // people with a fixed place, or free seats anyone takes
  size: number;                                        // painting pixels per pixel of the people sheet
  staff?: { who: string; spot: Spot }; owner?: Spot; counter: { x: number; y: number; r: number };
  light: number;                                       // tint on everyone drawn for the street, so they belong in this light
  ticket?: { x: number; y: number; r: number }; steam: Pt[];
}
export const anchor = (art: string, who: string) => (CUT as unknown as Record<string, { people: Record<string, [number, number, number]> }>)[art].people[who];
const thing = (art: 'ramen' | 'konbini', key: string, base: Pt[], depth: number): Thing => ({ key, at: (CUT as unknown as Record<string, { things: Record<string, Pt> }>)[art].things[key], base, depth });

const RAMEN: PaintedRoom = {
  art: 'ramen', crowd: 'ramen', light: 0xffe2c4, hero: 212, size: 0.62,
  floor: [[205, 612], [395, 536], [520, 516], [640, 468], [712, 506], [1335, 690], [1405, 668], [1455, 640], [1510, 655], [1575, 640], [1120, 912], [1010, 912], [185, 672], [185, 620]],
  blocks: [
    [[425, 700], [470, 660], [690, 575], [755, 625], [752, 685], [645, 755], [575, 758], [462, 726]],
    [[800, 818], [850, 760], [1075, 675], [1172, 735], [1172, 803], [1057, 890], [980, 885], [842, 850]],
  ],
  things: [thing('ramen', 'table1', [[425, 703], [575, 748], [643, 746], [755, 685]], 720), thing('ramen', 'table2', [[800, 822], [980, 873], [1055, 880], [1172, 800]], 850), thing('ramen', 'counter', [[680, 450], [1400, 640]], 430)],
  start: [372, 585], exit: { x: 285, y: 575, r: 62 },
  people: [
    { id: 'salaryman', hours: [[12, 13.5], [18, 24]] }, { id: 'cardigan', hours: [[11, 15], [18, 21]] }, { id: 'builder', hours: [[11.5, 13], [17, 20]] },
    { id: 'student', hours: [[13, 19], [21, 2]] }, { id: 'silver', hours: [[10, 14], [15, 18]] }, { id: 'taxi', hours: [[21, 9]] },
  ],
  seats: [
    ...([[768, 404, 493], [866, 427, 520], [968, 454, 549], [1077, 480, 578], [1190, 509, 609], [1309, 540, 643]] as [number, number, number][]).map(([x, y, depth]) => ({ x, y, depth })),
    { x: 640, y: 652, flip: true, depth: 746 }, { x: 1047, y: 772, flip: true, depth: 881 },
  ],
  owner: { x: 1000, y: 436, flip: true, depth: 400 }, counter: { x: 1000, y: 600, r: 150 }, ticket: { x: 470, y: 530, r: 62 }, steam: [[1085, 262], [1175, 268]],
};
const KONBINI = (clerk: string, people: PaintedRoom['people']): PaintedRoom => ({
  art: 'konbini', day: true, crowd: 'konbini', light: 0xffffff, hero: 215, size: 0.77,
  floor: [[78, 672], [128, 662], [262, 602], [262, 532], [482, 462], [600, 428], [700, 430], [1030, 486], [1590, 584], [1625, 588], [1300, 884], [1062, 908]],
  blocks: [[[424, 712], [690, 540], [842, 588], [842, 600], [568, 770], [430, 736]], [[800, 806], [1034, 616], [1190, 655], [1190, 682], [956, 862], [805, 826]]],
  things: [thing('konbini', 'shelf1', [[424, 730], [562, 760], [842, 594]], 745), thing('konbini', 'shelf2', [[800, 818], [950, 852], [1190, 674]], 835), thing('konbini', 'counter', [[1030, 465], [1592, 560]], 470)],
  start: [380, 560], exit: { x: 322, y: 520, r: 60 },
  people, staff: { who: clerk, spot: { x: 1255, y: 492, depth: 440 } }, counter: { x: 1250, y: 570, r: 120 }, steam: [[1555, 365]],
});
const HOURS: Record<string, [number, number][]> = { trench: [[6.5, 9], [12, 13], [17, 20]], driver: [[5, 9], [13, 17]], reader: [[7, 9], [12, 13], [19, 24]], grandpa: [[5, 7], [9, 17]], nurse: [[7, 10], [20, 24]], musician: [[13, 18], [22, 4]] };
const SPOTS: Record<string, Spot[]> = {
  trench: [{ x: 1140, y: 556, depth: 556 }], driver: [{ x: 905, y: 492, depth: 492 }, { x: 800, y: 474, depth: 474 }], reader: [{ x: 300, y: 652, depth: 652 }],
  grandpa: [{ x: 372, y: 722, depth: 722 }, { x: 1330, y: 720, depth: 720 }], nurse: [{ x: 1300, y: 690, depth: 690 }], musician: [{ x: 715, y: 806, depth: 806 }],
};
const who = (...ids: string[]) => ids.map(id => ({ id, hours: HOURS[id], spots: SPOTS[id] }));
/** Two konbini, with their own clerk and their own regulars: nobody is ever in two places. */
const KONBINI_1 = KONBINI('clerk1', who('trench', 'grandpa', 'musician')), KONBINI_2 = KONBINI('clerk2', who('driver', 'reader', 'nurse'));

/** The painted room for a shop, if it has one yet. */
export function paintedRoom(p: ShopPoi): PaintedRoom | null {
  if (p.n === 'ラーメン 浪花屋') return RAMEN;
  if (p.shop === 'convenience') { const near = (x: number, y: number) => Math.hypot(p.x - x, p.y - y) < 6; if (near(728.4, 526.2)) return KONBINI_1; if (near(894.9, 524.5)) return KONBINI_2; }
  return null;
}
export const PAINTED = { ramen: RAMEN, konbini1: KONBINI_1, konbini2: KONBINI_2 };

/** Which painting to show: daylight through the windows while the sun is up. */
export const paintingOf = (R: PaintedRoom, hour: number) => R.day && hour >= 6.25 && hour < 17.25 ? `${R.art}-day` : R.art;

export const inside = (poly: Pt[], x: number, y: number) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
export const lineAt = (l: Pt[], x: number) => { if (x <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (x <= l[i][0]) { const [a, b] = l[i - 1], [c, d] = l[i]; return b + (d - b) * (x - a) / (c - a); } return l[l.length - 1][1]; };
/** Feet are an oval; people standing in the way block it too. */
export function free(R: PaintedRoom, x: number, y: number, standing: { x: number; y: number }[] = []): boolean {
  if (!inside(R.floor, x, y) || R.blocks.some(b => inside(b, x, y))) return false;
  return !standing.some(s => Math.hypot(x - s.x, (y - s.y) * 1.9) < 62);
}

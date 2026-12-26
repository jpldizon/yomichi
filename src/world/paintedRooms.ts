// Shops with a painted interior. Everything is in the painting's own pixels (1672 x 941): where you can walk, what you
// can walk behind, where the staff and customers are. The cut-outs come from tools/cut_shops.py.
import CUT from './paintedRooms.json';
import type { CrowdKind, Regular } from './crowd';
import type { ShopPoi } from './interiors';

export type Pt = [number, number];
export interface Thing { key: string; at: Pt; /** the line its front stands on, left to right: below it you are in front */ base: Pt[]; /** which way the drawing order falls for people standing still */ depth: number }
export interface Spot { x: number; y: number; flip?: boolean; /** drawing order */ depth: number; /** below this line you stand in front of them (default: depth) */ front?: number }
export type RoomArt = 'ramen' | 'konbini' | 'kushi' | 'teishoku' | 'udon' | 'sweets' | 'boutique' | 'standing' | 'shogi' | 'arcade' | 'coffee' | 'yatai' | 'hakata' | 'market' | 'nightramen' | 'dolls' | 'motsunabe';
export interface PaintedRoom {
  art: RoomArt; day?: boolean;               // has a daylight painting too (same layout)
  crowd: CrowdKind;
  floor: Pt[]; blocks: Pt[][]; things: Thing[];
  start: Pt; /** out of doors: no doorway to walk through, so the way out is always on offer */ open?: boolean; exit: { x: number; y: number; r: number };
  hero: number;                                        // a standing adult's height
  people: (Regular & { spots?: Spot[]; /** plays Warlords (world/challengers.ts): always here, and you can sit down with them from `near` */ /** always here, whatever the hour */ fixed?: boolean; rival?: { near: { x: number; y: number; r: number } } })[]; seats?: Spot[];     // people with a fixed place, or free seats anyone takes
  size: number; staffSize?: number;                    // painting pixels per pixel of the people sheet; staff may come from another sheet
  standing?: boolean;                                  // customers stand (default: they sit when the room has seats)
  staff?: { who: string; spot: Spot; /** out on the floor, not behind a counter */ out?: boolean }; owner?: Spot; counter: { x: number; y: number; r: number };
  light: number;                                       // tint on everyone drawn for the street, so they belong in this light
  ticket?: { x: number; y: number; r: number }; steam: Pt[];
}
export const anchor = (art: string, who: string) => (CUT as unknown as Record<string, { people: Record<string, [number, number, number]> }>)[art].people[who];
const thing = (art: RoomArt, key: string, base: Pt[], depth: number): Thing => ({ key, at: (CUT as unknown as Record<string, { things: Record<string, Pt> }>)[art].things[key], base, depth });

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

const always: [number, number][] = [[0, 24]];
const KUSHI: PaintedRoom = {
  art: 'kushi', crowd: 'izakaya', light: 0xffdcb8, hero: 212, size: 0.54, staffSize: 0.68,
  floor: [[185, 640], [245, 600], [405, 530], [520, 526], [600, 476], [640, 470], [665, 528], [720, 540], [860, 575], [1000, 610], [1145, 645], [1295, 682], [1405, 678], [1470, 645], [1540, 672], [1600, 662], [1130, 915], [870, 893], [400, 775], [110, 692]],
  blocks: [[[395, 745], [405, 705], [600, 640], [738, 705], [742, 748], [645, 797], [470, 768]], [[797, 847], [810, 805], [1000, 740], [1166, 805], [1168, 852], [1078, 910], [875, 882]]],
  things: [thing('kushi', 'counter', [[637, 450], [1410, 658]], 440), thing('kushi', 'table1', [[403, 740], [470, 750], [585, 768], [645, 784], [733, 740]], 762), thing('kushi', 'table2', [[805, 842], [875, 862], [985, 888], [1078, 899], [1160, 846]], 880)],
  start: [440, 610], exit: { x: 315, y: 565, r: 62 },
  people: [{ id: 'regular', hours: always, spots: [{ x: 714, y: 420, depth: 512 }], rival: { near: { x: 700, y: 590, r: 95 } } }, { id: 'denim', hours: [[17, 1]] }, { id: 'glasses', hours: [[11, 15], [18, 23]] }],
  seats: [...([[992, 484, 578], [1138, 518, 612], [1287, 550, 648]] as [number, number, number][]).map(([x, y, depth]) => ({ x, y, depth })), { x: 638, y: 668, flip: true, depth: 763 }, { x: 1064, y: 782, flip: true, depth: 881 }],
  staff: { who: 'cook', spot: { x: 1064, y: 512, depth: 430 } }, counter: { x: 1064, y: 670, r: 130 }, steam: [[1000, 262], [1096, 285]],
};
const TEISHOKU: PaintedRoom = {
  art: 'teishoku', crowd: 'teishoku', light: 0xfff2e0, hero: 212, size: 0.54, staffSize: 0.66,
  floor: [[100, 655], [345, 572], [430, 552], [545, 510], [600, 494], [690, 492], [735, 474], [1480, 658], [1500, 682], [1590, 676], [1040, 870], [860, 922], [780, 912], [100, 672]],
  blocks: [[[422, 655], [450, 620], [615, 575], [722, 640], [700, 668], [645, 706], [543, 706]], [[934, 655], [960, 620], [1125, 580], [1250, 640], [1242, 676], [1180, 713], [1095, 710]], [[662, 865], [690, 810], [865, 770], [1024, 840], [1024, 895], [935, 924], [815, 924]]],
  things: [thing('teishoku', 'counter', [[728, 457], [1480, 641]], 445),
    thing('teishoku', 'table1', [[430, 658], [543, 694], [645, 693], [700, 650]], 680), thing('teishoku', 'chair1', [[600, 690], [645, 693], [700, 650]], 682),
    thing('teishoku', 'table2', [[957, 660], [1095, 697], [1180, 700], [1240, 660]], 684), thing('teishoku', 'chair2', [[1120, 698], [1180, 700], [1240, 660]], 686),
    thing('teishoku', 'table3', [[672, 867], [815, 915], [935, 912], [1010, 885]], 900), thing('teishoku', 'chair3', [[870, 912], [935, 912], [1010, 885]], 902)],
  start: [330, 652], exit: { x: 200, y: 604, r: 60 },
  people: [{ id: 'office', hours: always, spots: [{ x: 1140, y: 588, flip: true, depth: 685, front: 700 }], rival: { near: { x: 1190, y: 745, r: 95 } } }, { id: 'mother', hours: [[11, 16]] }, { id: 'workman', hours: [[6, 11], [16, 22]] }],
  seats: [{ x: 612, y: 588, flip: true, depth: 681, front: 690 }, { x: 905, y: 784, flip: true, depth: 901, front: 908 }],
  staff: { who: 'diner', spot: { x: 905, y: 458, depth: 440 } }, counter: { x: 885, y: 555, r: 120 }, steam: [[1235, 318]],
};
const UDON: PaintedRoom = {
  art: 'udon', crowd: 'udon', light: 0xffecd4, hero: 212, size: 0.54, staffSize: 0.66,
  floor: [[195, 625], [330, 575], [480, 514], [530, 502], [610, 494], [700, 547], [835, 556], [1000, 584], [1195, 617], [1395, 652], [1580, 654], [1615, 640], [1360, 885], [1085, 912], [600, 805], [190, 705]],
  blocks: [[[470, 762], [480, 700], [620, 625], [720, 640], [1215, 700], [1212, 765], [1120, 802], [1050, 852], [940, 882]]],
  things: [thing('udon', 'counter', [[622, 487], [1580, 641]], 470), thing('udon', 'table', [[485, 757], [930, 866], [1035, 838], [1200, 750]], 800)],
  start: [440, 600], exit: { x: 310, y: 592, r: 60 },
  people: [{ id: 'student2', hours: always, spots: [{ x: 767, y: 436, depth: 530 }], rival: { near: { x: 760, y: 595, r: 95 } } }, { id: 'grandma', hours: [[10, 15], [16, 18]] }, { id: 'courier', hours: [[11, 14], [18, 22]] }],
  seats: [{ x: 940, y: 462, depth: 560 }, { x: 1332, y: 520, depth: 628 }, { x: 620, y: 690, depth: 801, front: 789 }, { x: 830, y: 736, depth: 802, front: 841 }],
  staff: { who: 'udonya', spot: { x: 1195, y: 512, depth: 460 } }, counter: { x: 1200, y: 675, r: 120 }, steam: [[845, 270], [995, 285]],
};
const SWEETS: PaintedRoom = {
  art: 'sweets', crowd: 'sweets', light: 0xffeef4, hero: 212, size: 0.54, staffSize: 0.66,
  floor: [[195, 640], [330, 592], [470, 522], [700, 562], [890, 587], [1570, 692], [1612, 660], [1350, 878], [1065, 905], [600, 805], [190, 725]],
  blocks: [[[425, 772], [432, 710], [540, 655], [690, 655], [785, 720], [783, 786], [715, 812], [515, 796]], [[878, 842], [885, 775], [985, 715], [1150, 715], [1256, 780], [1256, 846], [1190, 882], [975, 867]]],
  things: [thing('sweets', 'counter', [[890, 571], [1570, 679]], 560), thing('sweets', 'table1', [[435, 765], [515, 783], [607, 768], [710, 801], [775, 778]], 770), thing('sweets', 'table2', [[888, 835], [975, 853], [1067, 833], [1185, 869], [1247, 842]], 838)],
  start: [440, 606], exit: { x: 305, y: 602, r: 60 },
  people: [{ id: 'lilac', hours: [[12, 18]] }, { id: 'kimono', hours: [[8, 12], [14, 17]] }, { id: 'scarf', hours: [[17, 22]] }],
  seats: [{ x: 505, y: 678, depth: 771, front: 782 }, { x: 706, y: 696, flip: true, depth: 772, front: 800 }, { x: 960, y: 741, depth: 839, front: 853 }, { x: 1176, y: 760, flip: true, depth: 840, front: 868 }],
  staff: { who: 'fuji', spot: { x: 1290, y: 502, depth: 550 } }, counter: { x: 1285, y: 715, r: 130 }, steam: [[1222, 292]],
};
const BOUTIQUE: PaintedRoom = {
  art: 'boutique', crowd: 'boutique', light: 0xf4e8ec, hero: 244, size: 0.78, staffSize: 0.76, standing: true,
  floor: [[165, 605], [400, 514], [470, 477], [610, 442], [680, 420], [760, 425], [950, 462], [1000, 467], [1205, 557], [1560, 620], [1612, 590], [1345, 870], [1070, 900], [600, 790], [170, 690]],
  blocks: [[[645, 592], [665, 550], [900, 590], [915, 632], [890, 642]], [[950, 640], [960, 600], [1215, 640], [1240, 670], [1195, 703], [1030, 675]], [[628, 782], [640, 730], [760, 690], [1105, 745], [1108, 802], [1012, 866]], [[395, 765], [400, 735], [475, 735], [482, 765], [440, 775]], [[508, 780], [512, 750], [590, 750], [598, 780], [555, 790]]],
  things: [thing('boutique', 'counter', [[1205, 541], [1560, 604]], 540), thing('boutique', 'rack1', [[657, 580], [900, 627]], 600), thing('boutique', 'rack2', [[960, 640], [1195, 691], [1228, 668]], 665), thing('boutique', 'form1', [[402, 756], [473, 756]], 756), thing('boutique', 'form2', [[516, 774], [589, 774]], 774), thing('boutique', 'table', [[638, 777], [1012, 852], [1098, 797]], 815)],
  start: [370, 590], exit: { x: 245, y: 572, r: 60 },
  people: [{ id: 'shirt', hours: [[11, 16]], spots: [{ x: 590, y: 585, depth: 585 }] }, { id: 'father', hours: [[16, 20]], spots: [{ x: 500, y: 520, depth: 520 }] }, { id: 'bomber', hours: [[13, 22]], spots: [{ x: 1190, y: 775, depth: 775 }] }],
  staff: { who: 'tailor', spot: { x: 1405, y: 508, depth: 530 } }, counter: { x: 1390, y: 665, r: 130 }, steam: [],
};
// ---------- Shinsekai ----------
const STANDING: PaintedRoom = {
  art: 'standing', crowd: 'izakaya', light: 0xffecd0, hero: 272, size: 0.425, standing: true,
  floor: [[165, 622], [345, 552], [585, 492], [700, 482], [780, 494], [1412, 724], [1440, 706], [960, 924], [860, 924], [165, 638]],
  blocks: [[[484, 654], [500, 632], [545, 622], [592, 632], [606, 654], [588, 676], [545, 684], [500, 676]], [[928, 840], [945, 816], [997, 804], [1050, 816], [1066, 840], [1045, 866], [997, 876], [950, 866]]],
  things: [thing('standing', 'counter', [[780, 472], [1412, 706]], 460), thing('standing', 'barrel1', [[496, 654], [520, 666], [545, 670], [570, 666], [592, 654]], 658), thing('standing', 'barrel2', [[940, 838], [966, 854], [997, 860], [1028, 854], [1053, 838]], 846)],
  start: [405, 590], exit: { x: 285, y: 580, r: 60 },
  people: [{ id: 'porter', hours: always, spots: [{ x: 1128, y: 800, depth: 800 }], rival: { near: { x: 1220, y: 745, r: 100 } } }, { id: 'flatcap', hours: [[11, 17], [20, 23]], spots: [{ x: 445, y: 676, depth: 676 }] }, { id: 'painter', hours: [[16, 1]], spots: [{ x: 872, y: 852, depth: 852 }] }],
  staff: { who: 'okami', spot: { x: 945, y: 492, depth: 450 } }, counter: { x: 930, y: 610, r: 130 }, steam: [[1255, 325], [1355, 350], [975, 232]],
};
const SHOGI: PaintedRoom = {
  art: 'shogi', crowd: 'shogi', light: 0xf4f0dc, hero: 264, size: 0.41,
  floor: [[125, 614], [290, 556], [470, 494], [715, 408], [775, 396], [900, 396], [1185, 492], [1190, 534], [1515, 648], [1545, 630], [880, 924], [775, 924], [130, 632]],
  blocks: [
    [[460, 505], [480, 465], [600, 430], [716, 500], [716, 552], [648, 586], [560, 568], [485, 538]], [[864, 485], [880, 445], [1000, 405], [1130, 475], [1130, 522], [1062, 556], [985, 538], [880, 505]],
    [[383, 728], [400, 690], [540, 630], [686, 745], [686, 802], [602, 844], [505, 818], [408, 772]], [[873, 745], [890, 705], [1030, 645], [1200, 755], [1200, 814], [1118, 860], [1015, 838], [908, 792]],
  ],
  things: [thing('shogi', 'counter', [[1190, 520], [1515, 632]], 500),
    thing('shogi', 'chair1', [[475, 505], [550, 540]], 510), thing('shogi', 'table1', [[480, 508], [500, 524], [572, 552], [645, 568], [702, 548]], 520), thing('shogi', 'chair2', [[875, 485], [945, 505]], 490), thing('shogi', 'table2', [[882, 487], [985, 517], [1060, 536], [1114, 517]], 500),
    thing('shogi', 'chair3', [[400, 725], [470, 772]], 740), thing('shogi', 'table3', [[402, 727], [425, 754], [515, 798], [600, 824]], 760), thing('shogi', 'chair3r', [[540, 805], [600, 826], [668, 800]], 780),
    thing('shogi', 'chair4', [[890, 742], [960, 788]], 750), thing('shogi', 'table4', [[892, 742], [925, 773], [1022, 816], [1115, 839], [1180, 810]], 770)],
  start: [345, 600], exit: { x: 215, y: 594, r: 60 },
  people: [{ id: 'master', hours: always, spots: [{ x: 936, y: 672, depth: 755 }], rival: { near: { x: 1240, y: 735, r: 100 } } }, { id: 'schoolboy', hours: [[16, 21]], spots: [{ x: 446, y: 658, depth: 745 }] }, { id: 'dispatcher', hours: [[12, 15], [21, 24]], spots: [{ x: 600, y: 732, depth: 770, front: 826 }] }], seats: [],
  staff: { who: 'keeper', spot: { x: 1338, y: 526, depth: 490 } }, counter: { x: 1290, y: 630, r: 125 }, steam: [[1272, 292]],
};
const ARCADE: PaintedRoom = {
  art: 'arcade', crowd: 'arcade', light: 0xf0e2e8, hero: 268, size: 0.415, seats: [],
  floor: [[112, 642], [300, 576], [365, 556], [440, 580], [530, 545], [625, 510], [725, 480], [815, 450], [905, 424], [960, 462], [1045, 486], [1300, 576], [1325, 632], [1410, 660], [1545, 604], [905, 908], [880, 908], [122, 652]],
  blocks: [[[412, 712], [425, 675], [480, 640], [600, 600], [720, 628], [788, 655], [772, 684], [700, 692], [595, 728], [500, 698], [492, 726], [424, 730]], [[829, 830], [845, 790], [900, 765], [1020, 715], [1130, 735], [1213, 755], [1198, 786], [1130, 800], [1015, 850], [922, 822], [907, 848], [846, 850]]],
  things: [thing('arcade', 'stool1r', [[703, 662], [737, 669], [770, 662]], 660), thing('arcade', 'table1', [[470, 658], [595, 708], [703, 665]], 690), thing('arcade', 'stool1', [[426, 708], [458, 717], [492, 708]], 700),
    thing('arcade', 'stool2r', [[1130, 764], [1161, 770], [1195, 764]], 770), thing('arcade', 'table2', [[890, 780], [1015, 828], [1128, 778]], 800), thing('arcade', 'stool2', [[843, 826], [877, 836], [910, 826]], 815)],
  start: [345, 625], exit: { x: 212, y: 624, r: 58 },
  people: [{ id: 'hoodie', hours: always, spots: [{ x: 1268, y: 668, flip: true, depth: 668 }], rival: { near: { x: 1170, y: 610, r: 110 } } }, { id: 'bob', hours: [[12, 13], [18, 23]], spots: [{ x: 460, y: 612, depth: 705, front: 712 }] }, { id: 'angler', hours: [[9, 12], [13, 18]], spots: [{ x: 800, y: 512, depth: 512 }] }],
  staff: { who: 'mullet', spot: { x: 1000, y: 512, depth: 512 }, out: true }, counter: { x: 985, y: 590, r: 115 }, steam: [],
};
const COFFEE: PaintedRoom = {
  art: 'coffee', crowd: 'coffee', light: 0xffe8c8, hero: 264, size: 0.41, seats: [],
  floor: [[112, 668], [330, 596], [480, 556], [560, 526], [655, 502], [700, 520], [832, 502], [850, 462], [875, 450], [945, 450], [952, 545], [985, 602], [1030, 608], [1145, 635], [1268, 674], [1330, 664], [1420, 682], [1500, 672], [1545, 638], [985, 918], [800, 918], [112, 680]],
  blocks: [[[356, 665], [375, 620], [500, 560], [640, 560], [747, 600], [752, 655], [668, 697], [610, 724], [555, 734], [490, 720], [433, 710]], [[848, 812], [866, 767], [993, 708], [1135, 708], [1242, 752], [1248, 806], [1166, 850], [1105, 876], [1050, 886], [985, 872], [926, 858]]],
  things: [thing('coffee', 'counter', [[955, 520], [1395, 650], [1590, 610]], 500),
    thing('coffee', 'chair1', [[374, 665], [440, 690], [500, 705]], 660), thing('coffee', 'chair1r', [[600, 705], [665, 677], [735, 650]], 661), thing('coffee', 'table1', [[430, 688], [510, 705], [555, 714], [600, 705], [680, 672]], 700),
    thing('coffee', 'chair2', [[865, 812], [931, 837], [995, 857]], 810), thing('coffee', 'chair2r', [[1098, 860], [1163, 834], [1233, 807]], 811), thing('coffee', 'table2', [[925, 838], [1005, 857], [1050, 866], [1095, 857], [1178, 826]], 845)],
  start: [310, 705], exit: { x: 225, y: 648, r: 60 },
  people: [{ id: 'novelist', hours: always, spots: [{ x: 1168, y: 756, depth: 820, front: 850 }], rival: { near: { x: 795, y: 790, r: 100 } } }, { id: 'beret', hours: [[9, 12], [14, 17]], spots: [{ x: 440, y: 608, depth: 670, front: 700 }] }, { id: 'bookworm', hours: [[7, 9], [12, 14], [17, 20]], spots: [{ x: 668, y: 600, flip: true, depth: 671, front: 700 }] }],
  staff: { who: 'barista', spot: { x: 1268, y: 496, depth: 490 } }, counter: { x: 1330, y: 725, r: 120 }, steam: [[1097, 248], [1155, 260]],
};
// ---------- Nakasu & Hakata ----------
const seats = (...xs: [number, number, number][]): Spot[] => xs.map(([x, y, depth]) => ({ x, y, depth }));
const YATAI: PaintedRoom = {
  art: 'yatai', crowd: 'izakaya', light: 0xffdcb4, hero: 236, size: 0.4,
  floor: [[60, 655], [440, 530], [600, 486], [645, 600], [690, 655], [1090, 735], [1205, 728], [1260, 690], [1410, 662], [1480, 645], [1600, 606], [1655, 612], [1378, 886], [656, 886], [36, 680]],
  blocks: [[[292, 765], [308, 725], [420, 676], [560, 690], [680, 718], [682, 762], [565, 806], [500, 830], [428, 812]]],
  things: [thing('yatai', 'counter', [[710, 560], [1200, 650]], 440), thing('yatai', 'table', [[310, 752], [440, 800], [545, 806], [665, 742]], 780)],
  start: [900, 800], open: true, exit: { x: 1500, y: 690, r: 66 },
  people: [{ id: 'mama', hours: always, spots: [{ x: 1141, y: 603, depth: 712 }], rival: { near: { x: 1160, y: 770, r: 100 } } }, { id: 'otsukare', hours: [[18, 24]], spots: [{ x: 702, y: 527, depth: 625 }] }, { id: 'ryoshi', hours: [[4, 10], [17, 22]], spots: [{ x: 916, y: 563, depth: 667 }] }], seats: seats([362, 678, 775]),
  staff: { who: 'chiyo', spot: { x: 965, y: 548, depth: 420 } }, counter: { x: 850, y: 745, r: 130 }, steam: [[1090, 385], [1130, 372]],
};
const HAKATA: PaintedRoom = {
  art: 'hakata', crowd: 'ramen', light: 0xffe0c0, hero: 236, size: 0.4,
  floor: [[180, 648], [330, 604], [450, 566], [560, 545], [650, 552], [690, 588], [1440, 684], [1590, 676], [1640, 652], [1386, 896], [1015, 914], [62, 700]],
  blocks: [[[452, 775], [468, 730], [590, 698], [772, 735], [778, 790], [660, 812], [530, 818]], [[893, 838], [912, 798], [1035, 756], [1238, 800], [1238, 856], [1115, 882], [1000, 888]]],
  things: [thing('hakata', 'counter', [[636, 535], [1580, 668]], 520), thing('hakata', 'table1', [[470, 768], [548, 806], [650, 798], [762, 780]], 790), thing('hakata', 'table2', [[916, 835], [1003, 877], [1112, 868], [1222, 848]], 860)],
  start: [420, 672], exit: { x: 300, y: 642, r: 60 },
  people: [{ id: 'courier2', hours: always, spots: [{ x: 1389, y: 558, depth: 668 }], rival: { near: { x: 1390, y: 730, r: 95 } } }, { id: 'yamakasa', hours: [[11, 14], [18, 24]], spots: [{ x: 975, y: 505, depth: 607 }] }, { id: 'obaa', hours: [[10, 15], [17, 20]], spots: [{ x: 724, y: 470, depth: 570 }] }], seats: [],
  staff: { who: 'cook2', spot: { x: 1175, y: 566, depth: 500 } }, counter: { x: 1165, y: 712, r: 125 }, ticket: { x: 500, y: 582, r: 58 }, steam: [[855, 292], [1010, 312]],
};
const MARKET: PaintedRoom = {
  art: 'market', crowd: 'ramen', light: 0xf4e6d4, hero: 236, size: 0.4,
  floor: [[92, 668], [232, 608], [452, 532], [600, 522], [640, 512], [900, 540], [1255, 585], [1575, 628], [1640, 628], [1322, 878], [1030, 904], [56, 692]],
  blocks: [[[672, 572], [690, 500], [1250, 570], [1242, 622], [1130, 662], [1078, 676], [860, 626]], [[412, 768], [452, 742], [545, 716], [1078, 756], [1082, 782], [945, 832], [858, 844], [640, 806]]],
  things: [thing('market', 'counter', [[945, 545], [1575, 612]], 540), thing('market', 'table1', [[680, 575], [1075, 682], [1130, 670], [1240, 632]], 662), thing('market', 'table2', [[418, 762], [850, 842], [945, 828], [1082, 772]], 820)],
  start: [380, 640], exit: { x: 262, y: 646, r: 60 },
  people: [{ id: 'seri', hours: always, spots: [{ x: 620, y: 712, depth: 825 }], rival: { near: { x: 480, y: 660, r: 95 } } }, { id: 'crane', hours: [[4, 11], [19, 24]], spots: [{ x: 960, y: 592, depth: 668 }] }], seats: [],
  staff: { who: 'hamakichi', spot: { x: 1235, y: 575, depth: 500 } }, counter: { x: 1300, y: 690, r: 130 }, steam: [[1355, 285], [1410, 292]],
};
const NIGHTRAMEN: PaintedRoom = {
  art: 'nightramen', crowd: 'coffee', light: 0xffd8c0, hero: 236, size: 0.4,
  floor: [[60, 738], [172, 702], [430, 610], [470, 672], [600, 718], [750, 744], [900, 774], [1050, 804], [1300, 822], [1420, 812], [1610, 690], [1640, 668], [1356, 884], [950, 906]],
  blocks: [], things: [thing('nightramen', 'counter', [[565, 625], [1260, 772], [1618, 630]], 600)],
  start: [420, 720], exit: { x: 300, y: 684, r: 58 },
  people: [{ id: 'diva', hours: [[19, 24], [0, 4]], spots: [{ x: 790, y: 573, depth: 730 }] }, { id: 'critic', hours: always, spots: [{ x: 1363, y: 630, depth: 798 }] }], seats: [],
  staff: { who: 'tsukishiro', spot: { x: 1120, y: 604, depth: 560 } }, counter: { x: 1010, y: 838, r: 125 }, steam: [[965, 340]],
};
const DOLLS: PaintedRoom = {
  art: 'dolls', crowd: 'boutique', light: 0xffe2c0, hero: 236, size: 0.4, standing: true,
  floor: [[72, 722], [172, 684], [452, 578], [572, 584], [704, 530], [950, 560], [1118, 578], [1128, 656], [1548, 704], [1640, 652], [1340, 892], [1052, 920], [60, 738]],
  blocks: [[[348, 772], [555, 652], [640, 606], [1036, 648], [1232, 690], [1232, 722], [1008, 880], [352, 776]]],
  things: [thing('dolls', 'counter', [[1128, 640], [1548, 690]], 600)],
  start: [420, 650], exit: { x: 305, y: 652, r: 58 },
  people: [{ id: 'collector', hours: always, spots: [{ x: 1430, y: 778, depth: 778 }], rival: { near: { x: 1330, y: 810, r: 95 } } }, { id: 'master2', fixed: true, hours: always, spots: [{ x: 1052, y: 712, depth: 700 }] }, { id: 'brazil', fixed: true, hours: always, spots: [{ x: 724, y: 796, depth: 796 }] }], seats: [],
  staff: { who: 'apprentice', spot: { x: 1385, y: 610, depth: 560 } }, counter: { x: 1330, y: 740, r: 115 }, steam: [],
};
const MOTSUNABE: PaintedRoom = {
  art: 'motsunabe', crowd: 'izakaya', light: 0xffdcb8, hero: 236, size: 0.4,
  floor: [[212, 694], [430, 592], [500, 566], [620, 588], [655, 580], [456, 678], [466, 714], [820, 742], [694, 804], [700, 852], [62, 746], [112, 738]],
  blocks: [], things: [thing('motsunabe', 'counter', [[490, 550], [625, 575], [790, 500]], 480)],
  start: [420, 720], exit: { x: 318, y: 652, r: 58 },
  people: [{ id: 'trumpet', hours: [[17, 24]], spots: [{ x: 805, y: 598, depth: 598 }] }, { id: 'happy', hours: [[18, 24]], spots: [{ x: 1280, y: 664, depth: 664 }] }, { id: 'sumo', hours: [[12, 15], [17, 23]], spots: [{ x: 1064, y: 834, depth: 834 }] }], seats: [],
  staff: { who: 'okami2', spot: { x: 672, y: 500, depth: 440 } }, counter: { x: 545, y: 632, r: 85 }, steam: [[955, 392], [1075, 590], [1402, 455], [920, 270]],
};
const BY_NAME: Record<string, PaintedRoom> = { 'ラーメン 浪花屋': RAMEN, '串カツ 天馬': KUSHI, '定食 ひなた': TEISHOKU, 'うどん 道頓': UDON, '甘味処 ふじ': SWEETS, 'ブティック 銀糸': BOUTIQUE,
  '立ち飲み 千成': STANDING, '将棋クラブ 王手': SHOGI, 'ゲームセンター 銀河': ARCADE, '純喫茶 すみれ': COFFEE,
  '屋台 ちよ': YATAI, '博多ラーメン あかり': HAKATA, '港食堂 はまきち': MARKET, '夜麺 つきしろ': NIGHTRAMEN, '博多人形 いずみ工房': DOLLS, 'もつ鍋 つくし': MOTSUNABE };

/** The painted room for a shop, if it has one yet. */
export function paintedRoom(p: ShopPoi): PaintedRoom | null {
  if (BY_NAME[p.n]) return BY_NAME[p.n];
  if (p.shop === 'convenience') { const near = (x: number, y: number) => Math.hypot(p.x - x, p.y - y) < 6; if (near(728.4, 526.2)) return KONBINI_1; if (near(894.9, 524.5)) return KONBINI_2; }
  return null;
}
export const PAINTED = { kushi: KUSHI, teishoku: TEISHOKU, udon: UDON, sweets: SWEETS, boutique: BOUTIQUE, ramen: RAMEN, konbini1: KONBINI_1, konbini2: KONBINI_2, standing: STANDING, shogi: SHOGI, arcade: ARCADE, coffee: COFFEE, yatai: YATAI, hakata: HAKATA, market: MARKET, nightramen: NIGHTRAMEN, dolls: DOLLS, motsunabe: MOTSUNABE };

/** Which painting to show: daylight through the windows while the sun is up. */
export const paintingOf = (R: PaintedRoom, hour: number) => R.day && hour >= 6.25 && hour < 17.25 ? `${R.art}-day` : R.art;

/** How far you are from the doorway: it runs along the left wall, not just one spot in it. */
export function fromDoor(R: PaintedRoom, x: number, y: number): number { const e = R.exit, k = R.open ? 0 : Math.max(-75, Math.min(75, ((x - e.x) * 0.935 - (y - e.y) * 0.355))); return Math.hypot(x - e.x - k * 0.935, (y - e.y + k * 0.355) * 1.5); }
export const inside = (poly: Pt[], x: number, y: number) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
export const lineAt = (l: Pt[], x: number) => { if (x <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (x <= l[i][0]) { const [a, b] = l[i - 1], [c, d] = l[i]; return b + (d - b) * (x - a) / (c - a); } return l[l.length - 1][1]; };
/** Feet are an oval; people standing in the way block it too. */
export function free(R: PaintedRoom, x: number, y: number, standing: { x: number; y: number }[] = []): boolean {
  if (!inside(R.floor, x, y) || R.blocks.some(b => inside(b, x, y))) return false;
  return !standing.some(s => Math.hypot(x - s.x, (y - s.y) * 1.9) < 62);
}

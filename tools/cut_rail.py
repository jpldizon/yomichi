"""The station and the train -> public/art/rail. Paintings: tools/data/art3/v6_*.png. Until a painting has been saved there, a small
preview from /tmp/art stands in (never committed). Run: python3 tools/cut_rail.py"""
import cv2, os, sys, numpy as np
sys.argv = ['x']; A, O = 'tools/data/art3', 'public/art/rail'; os.makedirs(O, exist_ok=True)
src = open('tools/cut_yokai.py').read().split('SPLIT =')[0]; exec(src.split('"""', 2)[2])      # cut(): a figure off flat white
def load(n, W, H, prev, crop):
    f = f'{A}/v6_{n}.png'
    if os.path.exists(f): im = cv2.imread(f); return im if im.shape[:2] == (H, W) else cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA)
    print('PREVIEW', n); im = cv2.imread(prev); k = im.shape[1] / 1024; y0, y1 = [int(v * k) for v in crop]; return cv2.resize(im[y0:y1], (W, H), interpolation=cv2.INTER_CUBIC)
def save(name, bgra, q=90): cv2.imwrite(f'{O}/{name}.webp', bgra, [cv2.IMWRITE_WEBP_QUALITY, q])
def poly(im, pts, name, holes=()):
    m = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(m, [np.int32(p) for p in (pts if isinstance(pts[0][0], (list, tuple)) else [pts])], 255, cv2.LINE_AA)
    for h in holes: cv2.fillPoly(m, [np.int32(h)], 0, cv2.LINE_AA)
    x, y, w, h = cv2.boundingRect(m); save(name, np.dstack([im, m])[y:y+h, x:x+w]); return [x, y]
at = {}
BIG = f'{A}/v7_hall_large.png'      # v7_hall.png enlarged with tools/sharpen.py to 3475 wide, so it is as fine as the other rooms
hall = cv2.imread(BIG if os.path.exists(BIG) else '/tmp/art/longhall_sr.png'); os.path.exists(BIG) or print('PREVIEW hall'); save('hall', hall)
G = [((812, 446), (868, 432), (916, 440), (915, 508), (838, 535), (812, 523)), ((866, 490), (922, 474), (978, 484), (976, 551), (892, 581), (866, 568)), ((920, 532), (976, 516), (1033, 526), (1031, 595), (946, 625), (920, 613)), ((972, 578), (1032, 562), (1090, 572), (1089, 639), (1000, 667), (972, 653)), ((1039, 630), (1100, 612), (1152, 622), (1184, 640), (1184, 711), (1086, 717), (1039, 701))]
for i, g in enumerate(G): at[f'hall-gate{i}'] = poly(hall, g, f'hall-gate{i}')
plat = load('platform', 1672, 941, '/tmp/art/plat.jpg', (96, 672))
save('platform', plat)
T = [[(556, 112), (1002, 236), (1002, 404), (962, 394), (962, 386), (908, 381), (906, 388), (790, 352), (790, 344), (742, 334), (740, 340), (625, 306), (608, 300), (608, 290), (556, 276)],
     [(1126, 262), (1619, 384), (1619, 572), (1556, 560), (1554, 568), (1414, 530), (1414, 514), (1356, 504), (1352, 510), (1180, 464), (1178, 448), (1126, 436)]]
KEEP = [[(674, 182), (709, 190), (709, 104), (721, 108), (721, 193), (925, 240), (925, 152), (937, 156), (937, 243), (967, 250), (967, 307), (955, 307), (674, 238)], [(607, 122), (702, 144), (707, 158), (701, 160), (607, 139)], [(753, 160), (849, 180), (852, 193), (753, 177)], [(1178, 259), (1292, 288), (1296, 302), (1180, 278)], [(1340, 300), (1456, 328), (1459, 342), (1342, 319)], [(1507, 341), (1619, 370), (1619, 385), (1508, 359)]]
hole = np.zeros(plat.shape[:2], np.uint8)
for t in T: cv2.fillPoly(hole, [np.int32(t)], 255, cv2.LINE_AA)
for k in KEEP: cv2.fillPoly(hole, [np.int32(k)], 0, cv2.LINE_AA)
save('platform-front', np.dstack([plat, 255 - hole]))
at['platform-bench1'] = poly(plat, [(192, 440), (222, 396), (374, 438), (375, 496), (350, 500), (349, 530), (330, 530), (330, 503), (272, 487), (270, 503), (258, 502), (258, 484), (222, 472), (220, 486), (206, 484), (205, 468), (192, 452)], 'platform-bench1')
at['platform-bench2'] = poly(plat, [(692, 612), (726, 566), (918, 618), (920, 690), (893, 696), (893, 728), (876, 728), (876, 697), (795, 676), (794, 692), (779, 692), (779, 671), (727, 655), (726, 670), (710, 669), (709, 648), (692, 634)], 'platform-bench2')
at['platform-machines'] = poly(plat, [(393, 276), (425, 266), (486, 283), (486, 290), (556, 296), (561, 302), (561, 456), (518, 468), (462, 456), (460, 446), (393, 428)], 'platform-machines')
at['platform-pillar'] = poly(plat, [(1003, 215), (1126, 246), (1128, 612), (1068, 636), (1064, 642), (1044, 648), (978, 630), (978, 542), (1003, 528)], 'platform-pillar')
car = load('train', 1774, 887, '/tmp/art/car.jpg', (128, 640)); save('train', car)
for i, b in enumerate([[(26, 440), (32, 432), (52, 434), (266, 490), (290, 492), (298, 526), (314, 532), (314, 546), (280, 548), (26, 482)], [(362, 530), (368, 520), (392, 522), (648, 594), (672, 594), (682, 628), (696, 632), (694, 646), (660, 650), (362, 570)], [(758, 634), (764, 626), (788, 628), (1046, 700), (1074, 702), (1080, 732), (1094, 738), (1092, 752), (1056, 754), (758, 674)], [(1168, 742), (1176, 732), (1198, 734), (1446, 802), (1474, 804), (1480, 834), (1492, 840), (1490, 854), (1456, 856), (1168, 782)]]): at[f'train-bench{i}'] = poly(car, b, f'train-bench{i}')
for i, (x, y0, y1) in enumerate([(344, 178, 556), (681, 212, 650), (837, 330, 581), (1166, 332, 776)]): at[f'train-pole{i}'] = poly(car, [(x - 5, y0), (x + 5, y0), (x + 5, y1), (x - 5, y1)], f'train-pole{i}')
# the train outside: one carriage, roof to door sill
ext = load('trainside', 1774, 591, '/tmp/art/ext.jpg', (210, 555)); c, a = cut(ext); xs = np.nonzero((a > 60).sum(0) > 120)[0]; body = np.dstack([c, a])[:, xs[0]:xs[-1]+1]; save('trainside', body); print('carriage', body.shape)
pax = load('people', 1672, 941, '/tmp/art/pax.jpg', (96, 672)); c, a = cut(pax); n, lab, st, cen = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8)); big = sorted(sorted(range(1, n), key=lambda j: -st[j][4])[:10], key=lambda j: (cen[j][1] > 470, cen[j][0]))
for j, name in zip(big, ('ekiin', 'beige', 'backpacker', 'gakuran', 'grandpa2', 'sleeper', 'mother2', 'headphones', 'lilac2', 'towel')):
    x, y, w, h = st[j][:4]; al = np.where(cv2.dilate((lab == j).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0, a, 0); save(f'p-{name}', np.dstack([c, al])[max(0, y-3):y+h+3, max(0, x-3):x+w+3], 92); print(name, w, h)
import json; json.dump(at, open('src/world/railCuts.json', 'w'))

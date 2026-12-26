#!/usr/bin/env python3
"""Superseded by shinsekai_fan.py, which starts from this layout (kept in tools/data/towns/shinsekai_grid.json). Shinsekai (public/towns/shinsekai.json): Ebisuchō Station, the main street to Tsūtenkaku, the street south of the tower and
Janjan Yokochō, in their real order (street names © OpenStreetMap contributors), with distances shortened so the walk is
small. Around them the whole district is filled with streets and buildings you can see but not walk into.
  python3 tools/shinsekai.py          World units are metres, x east, y south, like osm_town.py."""
import json, random, re, numpy as np
W, H = 520, 560; R = random.Random(23)
CELL = {'out': 'A', 'ground': 'B', 'road': 'C', 'walk': 'D', 'water': 'E', 'promenade': 'F', 'bridge': 'G', 'building': 'H', 'green': 'I', 'arcade': 'J', 'stairs': 'K'}
CODE = {k: ord(v) - 65 for k, v in CELL.items()}
g = np.full((H, W), CODE['building'], np.uint8)
def fill(x0, y0, x1, y1, k): g[max(0, round(y0)):round(y1), max(0, round(x0)):round(x1)] = CODE[k]
MX0, MX1 = 254, 266                                   # the main street
TX, TY = 260, 262                                     # the tower stands over the street
PLAZA = (244, 247, 276, 277)
NS = [(-2, 4), (38, 44), (84, 90), (132, 138), (184, 190), (MX0, MX1), (330, 336), (378, 390), (432, 438), (478, 484)]          # streets running north-south
EW = [(-2, 4), (40, 46), (88, 94), (136, 142), (160, 170), (318, 326), (408, 418), (462, 468), (508, 514)]                    # and east-west
ALLEY = (190, 364, 254, 369)                          # Janjan Yokochō, a narrow lane off the main street
for x0, x1 in NS: fill(x0, 0, x1, H, 'walk')
for y0, y1 in EW: fill(0, y0, W, y1, 'walk')
for x0, x1 in ((378, 390),): fill(x0 + 2.5, 0, x1 - 2.5, H, 'road')
for y0, y1 in ((160, 170), (408, 418)): fill(0, y0 + 2, W, y1 - 2, 'road')
fill(MX0, 160, MX1, 170, 'walk'); fill(MX0, 408, MX1, 418, 'walk')
fill(*PLAZA, 'walk'); fill(*ALLEY, 'walk')
# ---- buildings: every gap between streets becomes rows of lots, small and narrow like the real ones
B = []; nid = [-1]
def lot(x0, y0, x1, y1, k=None, h=None, **kw):
    b = {'id': nid[0], 'p': [[round(x0, 1), round(y0, 1)], [round(x1, 1), round(y0, 1)], [round(x1, 1), round(y1, 1)], [round(x0, 1), round(y1, 1)]], 'h': round(6.8 * (h or R.choice([2, 2, 2, 3, 3, 4])), 1), 'k': k or R.choice(['food', 'shop', 'other', 'other', 'other', 'house']), **kw}
    nid[0] -= 1; B.append(b); return b
def cuts(a, b, lo, hi):
    out = [a]
    while b - out[-1] > hi: out.append(round(out[-1] + R.uniform(lo, hi), 1))
    if b - out[-1] < lo * .6 and len(out) > 1: out[-1] = b
    else: out.append(b)
    return list(zip(out, out[1:]))
def block(x0, y0, x1, y1):
    if x1 - x0 < 3 or y1 - y0 < 3: return
    rows = max(1, round((y1 - y0) / 11))
    for r in range(rows):
        ya, yb = y0 + (y1 - y0) * r / rows, y0 + (y1 - y0) * (r + 1) / rows
        for xa, xb in cuts(x0, x1, 7, 12): lot(xa, ya, xb, yb)
FACADES = []
def pick_front():
    """Shopfronts in shuffled rounds, so the same one never stands beside itself."""
    if not FACADES:
        n = list(range(8)); R.shuffle(n); FACADES.extend(n)
    return FACADES.pop()
def street_row(xw, y0, y1, depth, west):
    """Lots facing the main street."""
    for ya, yb in cuts(y0, y1, 5.4, 6.4):
        if west: lot(xw - depth, ya, xw, yb, k='shop' if R.random() < .72 else 'other', h=R.choice([2, 2, 3]), f='e')
        else: lot(xw, ya, xw + depth, yb, k='shop', h=R.choice([2, 2, 3]), f='s')
xs = [(a1, b0) for (_, a1), (b0, _) in zip(NS, NS[1:])] + [(484, W)]; ys = [(a1, b0) for (_, a1), (b0, _) in zip(EW, EW[1:])] + [(514, H)]
D = 11
for x0, x1 in xs:
    for y0, y1 in ys:
        holes = []
        if x1 == MX0:                                 # the block west of the main street
            spans = [(y0, y1)]
            if y0 < PLAZA[1] < y1: spans = [(y0, PLAZA[1]), (PLAZA[3], y1)]
            if y0 < ALLEY[1] < y1: spans = [(y0, ALLEY[1]), (ALLEY[3], y1)]
            for ya, yb in spans: street_row(MX0, ya, yb, D, True)
            if y0 < PLAZA[1] < y1:
                block(x0, y0, x1 - D, PLAZA[1]); block(x0, PLAZA[1], PLAZA[0], PLAZA[3]); block(x0, PLAZA[3], x1 - D, y1)
            elif y0 < ALLEY[1] < y1:
                block(x0, y0, x1 - D, ALLEY[1] - 9)
                for xa, xb in cuts(x0, x1 - D, 5.4, 6.4): lot(xa, ALLEY[1] - 9, xb, ALLEY[1], k='shop', h=2, f='s')     # the lane's north side, shopfronts facing you
                for xa, xb in cuts(x0, x1 - D, 8, 11): lot(xa, ALLEY[3], xb, ALLEY[3] + 9, k='other', h=1)              # its south side is low, so you can see in
                block(x0, ALLEY[3] + 9, x1 - D, y1)
            else: block(x0, y0, x1 - D, y1)
        elif x0 == MX1:
            spans = [(y0, PLAZA[1]), (PLAZA[3], y1)] if y0 < PLAZA[1] < y1 else [(y0, y1)]
            for ya, yb in spans: street_row(MX1, ya, yb, D, False)
            if y0 < PLAZA[1] < y1: block(x0 + D, y0, x1, PLAZA[1]); block(PLAZA[2], PLAZA[1], x1, PLAZA[3]); block(x0 + D, PLAZA[3], x1, y1)
            else: block(x0 + D, y0, x1, y1)
        else: block(x0, y0, x1, y1)
def at(x, y): return next(b for b in B if b['p'][0][0] <= x < b['p'][1][0] and b['p'][0][1] <= y < b['p'][2][1])
# fronts that face you across the plaza and the cross street are narrow shopfronts of their own
def resplit(cond, along, f):
    for b in [b for b in B if cond(*b['p'][0], *b['p'][2]) and 's' not in b]:
        x0, y0, x1, y1 = *b['p'][0], *b['p'][2]; B.remove(b)
        for a, c in cuts(x0 if along == 'x' else y0, x1 if along == 'x' else y1, 5.2, 6.6): lot(*((a, y0, c, y1) if along == 'x' else (x0, a, x1, c)), k='shop', h=2, f=f)
resplit(lambda x0, y0, x1, y1: abs(y1 - PLAZA[1]) < .6 and x1 > PLAZA[0] - 8 and x0 < PLAZA[2] + 8 and not (x1 <= MX0 and x0 >= MX0 - D - .1 and False), 'x', 's')
resplit(lambda x0, y0, x1, y1: abs(x1 - PLAZA[0]) < .6 and y1 > PLAZA[1] + 1 and y0 < PLAZA[3] - 1, 'y', 'e')
resplit(lambda x0, y0, x1, y1: abs(y1 - 318) < .6 and 196 < x0 < 326, 'x', 's')
for b in B:
    if b.get('f') and b['k'] == 'shop': b['s'] = pick_front()
# ---- the station: its own lot on the main street's west side, flush with the shops
ST_W, ST_D = 3.2, 3.4; b = at(MX0 - 1, 184); (X0, Y0), (_, Y1) = b['p'][0], b['p'][2]
b['p'] = [[X0, Y0], [MX0, Y0], [MX0, round(Y1 - ST_W, 1)], [X0, round(Y1 - ST_W, 1)]]
lot(X0, Y1 - ST_W, MX0 - ST_D, Y1, k='house', h=2); fill(MX0 - ST_D, Y1 - ST_W, MX0, Y1, 'walk'); station = [round(MX0 - ST_D, 1), round(Y1 - ST_W, 1), MX0, Y1]
# ---- the shrine: on the cross street's north side, facing you, with a stone path in through the torii
SX = 222; old = [b for b in B if abs(b['p'][2][1] - 318) < .6 and b['p'][0][0] < SX + 7 and b['p'][1][0] > SX - 7]
x0, x1 = min(b['p'][0][0] for b in old), max(b['p'][1][0] for b in old); yn = max(b['p'][0][1] for b in old)
for b in old: B.remove(b)
sid = lot(SX - 6.5, yn, SX + 6.5, 318, k='shrine', h=2, shrine=True); sid['h'] = 9
if SX - 6.5 - x0 > 2: lot(x0, yn, SX - 6.5, 318, k='shop', h=2, f='s', s=4)
if x1 - SX - 6.5 > 2: lot(SX + 6.5, yn, x1, 318, k='shop', h=2, f='s', s=7)
fill(SX - 1.5, 313.5, SX + 1.5, 318, 'walk')
shrine = {'x': SX, 'y': 314, 'door': [SX, 314.4], 'name': '今宮戎神社', 'en': 'Imamiya Ebisu Shrine', 'building': sid['id'], 'path': [SX - 1.5, 313.5, SX + 1.5, 318]}
# ---- things in the street: kind, x, y (the point its front stands on), width in metres; solid ones block the way
obj = []; solid = []
def put(k, x, y, w, r=.5, flip=False): obj.append([k, x, y, w, 1 if flip else 0]); solid.append((x, y, r))
for y in (182, 200, 218, 236, 300, 338, 356, 384, 400): put('lamp', 265 if (y // 2) % 2 else 255.2, y, 1.9, .35)
for x in (208, 240, 282, 304): put('lamp', x, 325, 1.9, .35)
for x, y in ((246.5, 274.5), (273.5, 250), (246.5, 254), (268, 275)): put('planter', x, y, 3.0, 1.1)
put('cat', 273, 271, 3.0, 1.3)
for x, y in ((270, 248.2), (212, 319), (243, 365)): put('capsule', x, y, 2.0, .7)
for x, y in ((249, 248.2), (236, 319), (292, 319), (221, 365), (205, 365)): put('bike', x, y, 2.0, .5)
for x, y in ((247, 268), (252.5, 274.5), (247, 261)): put('shogi', x, y, 2.4, .9)
for x, y in ((256, 330), (264.4, 391), (273.5, 258)): put('cart', x, y, 2.9, 1.1)
FEET = [(-3.7, 3.7), (3.7, -3.7), (-4.47, -.53), (-.53, -4.47)]
for dx, dy in FEET: solid.append((TX + dx, TY + dy, 1.3))
for x, y, r in solid:
    for yy in range(int(y - r), int(y + r) + 1):
        for xx in range(int(x - r), int(x + r) + 1):
            if abs(xx + .5 - x) <= r + .3 and abs(yy + .5 - y) <= r + .3 and g[yy, xx] != CODE['building']: g[yy, xx] = CODE['building']
strings = [[MX0, y, MX1] for y in range(176, 246, 7)] + [[MX0, y, MX1] for y in range(283, 316, 7)] + [[MX0, y, MX1] for y in range(332, 406, 7)]
# shopfronts in shuffled rounds along each row of fronts: none of the last three is used again, also inside a wide lot
rows = {}
for b in B:
    if b.get('f') and b['k'] == 'shop': rows.setdefault((b['f'], b['p'][2][0 if b['f'] == 'e' else 1]), []).append(b)
for (f, _), r in sorted(rows.items()):
    ax = 1 if f == 'e' else 0; last = []
    for b in sorted(r, key=lambda b: b['p'][0][ax]):
        n = max(1, round((b['p'][2][ax] - b['p'][0][ax]) / 5.5)); run = lambda s: [(s + 3 * i) % 8 for i in range(n)]
        b['s'] = min(range(8), key=lambda s: (sum(x in last[-3:] for x in run(s)), R.random())); last += run(b['s'])
play = [[MX0, 174, MX1, 406], [*PLAZA], [204, 318, 312, 326], [196, 364, 254, 369], [SX - 1.5, 313.5, SX + 1.5, 319]]
# ---- heights: a skyline that goes up and down (JP, 25 Dec), but a building between you and the camera is never tall enough to hide the middle of a street
def room(b):
    """How tall b may be, in metres: a building d metres in front of you, straight down the screen, hides you once it is about d metres tall."""
    x0, y0, x1, y1 = *b['p'][0], *b['p'][2]; best = 99
    for px, py in [(x0, y0 + (y1 - y0) * k / 6) for k in range(7)] + [(x0 + (x1 - x0) * k / 6, y0) for k in range(7)]:
        for x, y, X, Y in play:
            t = [k / 2 for k in range(70) if x <= px - k / 2 <= X and y <= py - k / 2 <= Y]
            if t and len(t) > 3: best = min(best, t[0] + .5 * (t[-1] - t[0]))
    return best
HR = random.Random(11); byrow = {}
for b in sorted(B, key=lambda b: (b['p'][2][1], b['p'][0][0])):
    if b.get('shrine'): continue
    m = room(b); top = max(1, min(5, int((m + .6) / 3.4))); lo = 2 if b.get('f') and top >= 2 else 1
    near = [o for o in byrow.values() if abs(o[0] - b['p'][0][0]) < 14 and abs(o[1] - b['p'][0][1]) < 14 and (abs(o[0] - b['p'][2][0]) < .6 or abs(o[2] - b['p'][0][0]) < .6 or abs(o[1] - b['p'][2][1]) < .6 or abs(o[3] - b['p'][0][1]) < .6)]
    opts = [n for n in range(lo, top + 1)]; w = [{1: 2, 2: 5, 3: 5, 4: 3, 5: 1.5}[n] * (.12 if any(o[4] == n for o in near) else 1) for n in opts]
    n = HR.choices(opts, w)[0]; b['h'] = round(6.8 * n, 1); byrow[b['id']] = (*b['p'][0], *b['p'][2], n)
from collections import Counter
print('floors near the streets', sorted(Counter(round(b['h'] / 6.8) for b in B if 180 < b['p'][0][0] < 330 and 165 < b['p'][0][1] < 420).items()))
# ---- shops you can walk into: each on a front that already looks the part (0 skewers, 2 arcade, 3 shogi, 4 cafe)
pois = []
def shop(n, en, x, y, s):
    b = min((b for b in B if b.get('s') == s and b.get('f')), key=lambda b: abs((b['p'][0][0] + b['p'][2][0]) / 2 - x) + abs((b['p'][0][1] + b['p'][2][1]) / 2 - y)); (x0, y0), (x1, y1) = b['p'][0], b['p'][2]
    door = [round(x1 + .7, 2), round((y0 + y1) / 2, 2)] if b['f'] == 'e' else [round((x0 + x1) / 2, 2), round(y1 + .7, 2)]
    b['n'] = n; b['in'] = [len(pois)]; b['h'] = max(b['h'], 13.6); pois.append({'n': n, 'en': en, 'k': 'food', 'x': round((x0 + x1) / 2, 1), 'y': round((y0 + y1) / 2, 1), 'door': door, 'play': True, 'painted': True}); print(n, 'door', door)
shop('立ち飲み 千成', 'Standing bar Sennari', 248, 291, 0); shop('将棋クラブ 王手', 'Shogi club Ote', 210, 360, 3); shop('ゲームセンター 銀河', 'Arcade Ginga', 248, 238, 2); shop('純喫茶 すみれ', 'Coffee house Sumire', 248, 377, 4)
g[:2, :] = g[-2:, :] = CODE['out']; g[:, :2] = g[:, -2:] = CODE['out']
labels = [{'n': n, 'x': x, 'y': y} for n, x, y in (('通天閣本通', 260, 206), ('通天閣南本通', 260, 300), ('新世界本通', 260, 376), ('合邦通', 292, 322), ('ジャンジャン横丁', 226, 366.5))]
rle = lambda r: re.sub(r'(.)\1*', lambda m: m[1] + (str(len(m[0])) if len(m[0]) > 1 else ''), ''.join(chr(65 + int(v)) for v in r))
out = {'v': 1, 'id': 'shinsekai', 'source': 'Street names © OpenStreetMap contributors (ODbL)', 'w': W, 'h': H, 'cell': CELL, 'grid': [rle(r) for r in g], 'buildings': B, 'pois': pois, 'labels': labels, 'spawn': [260, 300], 'shrine': shrine,
       'flame': [260, 340], 'station': station, 'play': play, 'kit': 'shin', 'objects': obj, 'strings': strings, 'tower': [TX, TY], 'lane': [196, ALLEY[1], MX0, ALLEY[3]]}
json.dump(out, open('public/towns/shinsekai.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(B), 'buildings; station', station, 'shrine', shrine['door'])
import cv2
col = {0: (20, 18, 24), 2: (45, 45, 50), 3: (150, 140, 130), 7: (110, 80, 140)}; im = np.zeros((H, W, 3), np.uint8)
for k, c in col.items(): im[g == k] = c
for b in B: cv2.rectangle(im, tuple(int(v) for v in b['p'][0]), tuple(int(v) for v in b['p'][2]), (60, 200, 255) if b.get('f') else (90, 60, 110), 1)
for x0, y0, x1, y1 in play: cv2.rectangle(im, (int(x0), int(y0)), (int(x1), int(y1)), (0, 255, 0), 1)
cv2.imwrite('/tmp/shin.png', cv2.resize(im[150:430, 170:350], None, fx=5, fy=5, interpolation=0))

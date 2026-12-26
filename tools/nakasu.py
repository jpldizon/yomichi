#!/usr/bin/env python3
"""Nakasu & Hakata (public/towns/nakasu.json): the subway stairs, the main street down to the Naka River with its yatai and
stone bridge, the covered Kawabata arcade and Kushida Shrine, with distances shortened so the walk is small. Around them the
whole district is filled with streets and buildings you can see but not walk into.
  python3 tools/nakasu.py          World units are metres, x east, y south. The river is in front, so the water is always in view."""
import json, random, re, numpy as np
from collections import Counter
W, H = 420, 340; R = random.Random(41)
CELL = {'out': 'A', 'ground': 'B', 'road': 'C', 'walk': 'D', 'water': 'E', 'promenade': 'F', 'bridge': 'G', 'building': 'H', 'green': 'I', 'arcade': 'J', 'stairs': 'K'}
CODE = {k: ord(v) - 65 for k, v in CELL.items()}
g = np.full((H, W), CODE['building'], np.uint8)
def fill(x0, y0, x1, y1, k): g[max(0, round(y0)):round(y1), max(0, round(x0)):round(x1)] = CODE[k]
MX0, MX1 = 200, 212                                   # the main street
CY0, CY1 = 150, 158                                   # the cross street, with the shrine
WALK0, BANK, FAR = 216, 230, 258                      # the riverside walk, the river wall, the far bank
LANE = (142, 180, MX0, 185)                           # Kawabata arcade, a covered lane off the main street
NS = [(-2, 4), (40, 46), (92, 98), (136, 142), (MX0, MX1), (286, 292), (338, 344), (390, 396)]
EW = [(-2, 4), (40, 46), (90, 96), (CY0, CY1)]
for x0, x1 in NS: fill(x0, 0, x1, WALK0, 'walk')
for y0, y1 in EW: fill(0, y0, W, y1, 'walk')
fill(0, 92, W, 94, 'road'); fill(MX0, 90, MX1, 96, 'walk')
fill(*LANE, 'walk'); fill(0, WALK0, W, BANK, 'walk'); fill(0, BANK, W, FAR, 'water'); fill(0, FAR, W, FAR + 6, 'walk'); fill(MX0, BANK, MX1, FAR, 'bridge')
for x0, x1 in NS: fill(x0, FAR + 6, x1, H, 'walk')
fill(0, 304, W, 310, 'walk')
B = []; nid = [-1]
def lot(x0, y0, x1, y1, k=None, h=2, **kw):
    b = {'id': nid[0], 'p': [[round(x0, 1), round(y0, 1)], [round(x1, 1), round(y0, 1)], [round(x1, 1), round(y1, 1)], [round(x0, 1), round(y1, 1)]], 'h': round(6.8 * h, 1), 'k': k or R.choice(['food', 'shop', 'other', 'other']), **kw}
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
        for xa, xb in cuts(x0, x1, 7, 12): lot(xa, y0 + (y1 - y0) * r / rows, xb, y0 + (y1 - y0) * (r + 1) / rows)
D = 11; LO, HI = 6.4, 8.2                             # shopfronts here are a little wider than Shinsekai's
def south(x0, x1, y1, d=D):
    for a, b in cuts(x0, x1, LO, HI): lot(a, y1 - d, b, y1, k='shop' if R.random() < .85 else 'other', f='s')
def east(x1, y0, y1):
    for a, b in cuts(y0, y1, LO, HI): lot(x1 - D, a, x1, b, k='shop' if R.random() < .85 else 'other', f='e')
xs = [(a1, b0) for (_, a1), (b0, _) in zip(NS, NS[1:])] + [(396, W)]
for x0, x1 in xs:
    w = x1 == MX0; e = x0 == MX1
    block(x0, 4, x1, 40); block(x0, 46, x1, 90)
    # between the avenue and the cross street
    if w: east(x1, 96, CY0 - D); block(x0, 96, x1 - D, CY0 - D); south(x0, x1, CY0)
    else: block(x0, 96, x1, CY0 - D); south(x0, x1, CY0)
    # between the cross street and the river
    if w:
        east(x1, CY1, LANE[1]); block(x0, CY1, x1 - D, LANE[1] - 9)
        for a, b in cuts(x0, x1 - D, LO, HI): lot(a, LANE[1] - 9, b, LANE[1], k='shop', f='s')             # the arcade's north side faces you
        for a, b in cuts(x0, x1 - D, 8, 11): lot(a, LANE[3], b, LANE[3] + 9, k='other', h=1)              # its south side is low, so you can see in
        east(x1, LANE[3], WALK0 - D); block(x0, LANE[3] + 9, x1 - D, WALK0 - D)
    else: block(x0, CY1, x1, WALK0 - D)
    south(x0, x1, WALK0)
    block(x0, FAR + 6, x1, 304); block(x0, 310, x1, H)
def at(x, y): return next(b for b in B if b['p'][0][0] <= x < b['p'][1][0] and b['p'][0][1] <= y < b['p'][2][1])
# ---- the subway stairs: their own lot on the main street's west side, flush with the shops
ST_W, ST_D = 3.2, 3.4; b = at(MX0 - 1, 112); (X0, Y0), (_, Y1) = b['p'][0], b['p'][2]
b['p'] = [[X0, Y0], [MX0, Y0], [MX0, round(Y1 - ST_W, 1)], [X0, round(Y1 - ST_W, 1)]]
lot(X0, Y1 - ST_W, MX0 - ST_D, Y1, k='house'); fill(MX0 - ST_D, Y1 - ST_W, MX0, Y1, 'walk'); station = [round(MX0 - ST_D, 1), round(Y1 - ST_W, 1), MX0, Y1]
# ---- Kushida Shrine: on the cross street's north side, facing you, with a stone path in through the torii
SX = 250; old = [b for b in B if abs(b['p'][2][1] - CY0) < .6 and b['p'][0][0] < SX + 7 and b['p'][1][0] > SX - 7]
x0, x1 = min(b['p'][0][0] for b in old), max(b['p'][1][0] for b in old)
for b in old: B.remove(b)
sid = lot(SX - 6.5, CY0 - D, SX + 6.5, CY0, k='shrine', shrine=True); sid['h'] = 9
if SX - 6.5 - x0 > 2: lot(x0, CY0 - D, SX - 6.5, CY0, k='shop', f='s')
if x1 - SX - 6.5 > 2: lot(SX + 6.5, CY0 - D, x1, CY0, k='shop', f='s')
fill(SX - 1.5, CY0 - 4.5, SX + 1.5, CY0, 'walk')
# beside it, off the road: the open bay where the shrine's kazariyama float stands on show (at the real one, all year but June)
bay = next(b for b in B if b.get('f') == 's' and abs(b['p'][2][1] - CY0) < .6 and b['p'][1][0] <= SX - 6 and b['p'][1][0] > SX - 9); BX = bay['p'][0][0]; bay['p'] = [[BX, CY0 - D], [SX - 6.5, CY0 - D], [SX - 6.5, CY0 - 5.6], [BX, CY0 - 5.6]]; bay['k'] = 'other'; bay.pop('f'); fill(BX, CY0 - 5.6, SX - 6.5, CY0, 'walk')
shrine = {'x': SX, 'y': CY0 - 4, 'door': [SX, CY0 - 3.6], 'name': '櫛田神社', 'en': 'Kushida Shrine', 'building': sid['id'], 'path': [SX - 1.5, CY0 - 4.5, SX + 1.5, CY0]}
# ---- things in the street: kind, x, y (the point its front stands on), width in metres; solid ones block the way
obj = []; solid = []
def put(k, x, y, w, r=.5, flip=False): obj.append([k, x, y, w, 1 if flip else 0]); solid.append((x, y, r))
YATAI = [158, 168, 178, 190, 222, 233, 244, 256, 267]                # the row of stalls along the river
CHIYO = 190                                                          # the one you can sit down at
for i, x in enumerate(YATAI): put('yatai' if x == CHIYO or i % 2 else 'yatai2', x, 223.4, 4.6, 1.7, i % 3 == 1 and x != CHIYO)
for x in [q + .8 for q in YATAI] + [148, 278]: put('lamp', x, 229, 1.5, .3)
for x in (146, 216.5, 280): put('willow', x, 221.5, 4.6, 1.2)
for y in (104, 122, 138, 166, 196): put('lamp', 211.2 if (y // 2) % 2 else 201, y, 1.5, .3)
for x in (150, 176, 226, 238, 262, 280): put('lamp', x, 157.2, 1.5, .3)
put('float', (BX + SX - 6.5) / 2, 148.6, 4.4, 1.7)
for x, y in ((211, 146), (201.3, 173), (170, 184.2), (222, 218.2), (268, 151.2), (180, 218)): put('scooter', x, y, 1.9, .5)
for x, y, r in solid:
    for yy in range(int(y - r), int(y + r) + 1):
        for xx in range(int(x - r), int(x + r) + 1):
            if abs(xx + .5 - x) <= r + .3 and abs(yy + .5 - y) <= r + .3 and g[yy, xx] == CODE['walk']: g[yy, xx] = CODE['building']
strings = [[MX0, y, MX1] for y in range(164, 212, 8)]
play = [[MX0, 98, MX1, FAR - 3], [150, CY0, 284, CY1], [LANE[0] + 2, LANE[1], MX0, LANE[3]], [142, WALK0, 284, BANK], [SX - 1.5, CY0 - 4.5, SX + 1.5, CY0 + 1], [BX, CY0 - 5.6, SX - 6.5, CY0 + 1]]
# ---- which shopfront where: 0 ramen, 1 dolls, 2 mentaiko, 3 motsunabe, 4 bar, 5 zenzai, 6 gyoza, 7 festival goods; none of the last three again
rows = {}
for b in B:
    if b.get('f') and b['k'] == 'shop': rows.setdefault((b['f'], b['p'][2][0 if b['f'] == 'e' else 1]), []).append(b)
RAT = [6.56, 7.9, 7.88, 6.76, 8.07, 8.25, 7.5, 8.3]
for (f, _), r in sorted(rows.items()):
    ax = 1 if f == 'e' else 0; last = []
    for b in sorted(r, key=lambda b: b['p'][0][ax]):
        b['s'] = min(range(8), key=lambda s: ((s in last[-3:]) * 3 + abs(RAT[s] - (b['p'][2][ax] - b['p'][0][ax])) * .15, R.random())); last.append(b['s'])
# ---- heights: up and down, but a building between you and the camera is never tall enough to hide the middle of a street
def room(b):
    x0, y0, x1, y1 = *b['p'][0], *b['p'][2]; best = 99
    for px, py in [(x0, y0 + (y1 - y0) * k / 6) for k in range(7)] + [(x0 + (x1 - x0) * k / 6, y0) for k in range(7)]:
        for x, y, X, Y in play:
            t = [k / 2 for k in range(90) if x <= px - k / 2 <= X and y <= py - k / 2 <= Y]
            if t and len(t) > 3: best = min(best, t[0] + .5 * (t[-1] - t[0]))
    return best
HR = random.Random(17); done = {}
for b in sorted(B, key=lambda b: (b['p'][2][1], b['p'][0][0])):
    if b.get('shrine'): continue
    m = room(b); top = max(1, min(5, int((m + .6) / 3.4))); lo = 2 if b.get('f') and top >= 2 else 1; p, q = b['p'][0], b['p'][2]
    near = [o for o in done.values() if abs(o[0] - p[0]) < 14 and abs(o[1] - p[1]) < 14]
    opts = list(range(lo, top + 1)); w = [{1: 2, 2: 4, 3: 5, 4: 4, 5: 2.5}[n] * (.15 if any(o[4] == n for o in near[-3:]) else 1) for n in opts]
    n = HR.choices(opts, w)[0]; b['h'] = round(6.8 * n, 1); done[b['id']] = (*p, *q, n)
print('floors near the streets', sorted(Counter(round(b['h'] / 6.8) for b in B if 130 < b['p'][0][0] < 290 and 90 < b['p'][0][1] < 230).items()))
# ---- places you can go into, each on a front that already looks the part
pois = []
def shop(n, en, x, y, s):
    b = min((b for b in B if b.get('f') and b['k'] == 'shop' and 'in' not in b), key=lambda b: abs((b['p'][0][0] + b['p'][2][0]) / 2 - x) + abs((b['p'][0][1] + b['p'][2][1]) / 2 - y)); (x0, y0), (x1, y1) = b['p'][0], b['p'][2]
    door = [round(x1 + .7, 2), round((y0 + y1) / 2, 2)] if b['f'] == 'e' else [round((x0 + x1) / 2, 2), round(y1 + .7, 2)]; b['s'] = s
    b['n'] = n; b['in'] = [len(pois)]; b['h'] = max(b['h'], 13.6); pois.append({'n': n, 'en': en, 'k': 'food', 'x': round((x0 + x1) / 2, 1), 'y': round((y0 + y1) / 2, 1), 'door': door, 'play': True, 'painted': True}); print(n, 'door', door)
NAMES = json.load(open('tools/data/towns/nakasu_names.json'))
shop(*NAMES['hakata'], 195, 172, 0); shop(*NAMES['dolls'], 172, 175, 1); shop(*NAMES['motsunabe'], 232, 145, 3); shop(*NAMES['nightramen'], 195, 132, 4); shop(*NAMES['market'], 262, 211, 0)
pois.append({'n': NAMES['yatai'][0], 'en': NAMES['yatai'][1], 'k': 'food', 'x': CHIYO, 'y': 222, 'door': [CHIYO + .4, 226.2], 'play': True, 'painted': True})
# the station's glass side is on show: the shop beside it stands back behind a little open pavement
sx0, sy0, sx1, sy1 = station; c = next(q for q in B if q.get('f') == 'e' and abs(q['p'][0][1] - sy1) < .1 and q['p'][1][0] == sx1); assert 'n' not in c; BK = round(sx0 - 1, 1); yc = c['p'][2][1]
c['p'] = [[c['p'][0][0], sy1], [BK, sy1], [BK, yc], [c['p'][0][0], yc]]; fill(int(BK) + 1, round(sy1), sx1, int(yc), 'walk'); play.append([BK + .3, sy1, sx1 + .5, yc]); print('beside the station', c['p'])
g[:2, :] = g[-2:, :] = CODE['out']; g[:, :2] = g[:, -2:] = CODE['out']
labels = [{'n': n, 'x': x, 'y': y} for n, x, y in ((NAMES['main'], 206, 134), (NAMES['cross'], 226, 154), (NAMES['arcade'], 172, 182.5), (NAMES['river'], 206, 222), (NAMES['bridge'], 206, 244))]
rle = lambda r: re.sub(r'(.)\1*', lambda m: m[1] + (str(len(m[0])) if len(m[0]) > 1 else ''), ''.join(chr(65 + int(v)) for v in r))
out = {'v': 1, 'id': 'nakasu', 'source': 'Street names © OpenStreetMap contributors (ODbL)', 'w': W, 'h': H, 'cell': CELL, 'grid': [rle(r) for r in g], 'buildings': B, 'pois': pois, 'labels': labels, 'spawn': [206, 128], 'shrine': shrine,
       'flame': [206, 170], 'station': station, 'play': play, 'kit': 'fuk', 'objects': obj, 'strings': strings, 'lane': [LANE[0] + 2, LANE[1], MX0, LANE[3]], 'river': {'y0': BANK, 'y1': FAR, 'bridge': [MX0, MX1]}}
json.dump(out, open('public/towns/nakasu.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(B), 'buildings; station', station, 'shrine', shrine['door'])
import cv2
col = {0: (20, 18, 24), 2: (45, 45, 50), 3: (150, 140, 130), 4: (140, 70, 30), 6: (110, 130, 150), 7: (110, 80, 140)}; im = np.zeros((H, W, 3), np.uint8)
for k, c in col.items(): im[g == k] = c
for b in B: cv2.rectangle(im, tuple(int(v) for v in b['p'][0]), tuple(int(v) for v in b['p'][2]), (60, 200, 255) if b.get('f') else (90, 60, 110), 1)
for x0, y0, x1, y1 in play: cv2.rectangle(im, (int(x0), int(y0)), (int(x1), int(y1)), (0, 255, 0), 1)
cv2.imwrite('/tmp/nak.png', cv2.resize(im[88:270, 125:300], None, fx=5, fy=5, interpolation=0))

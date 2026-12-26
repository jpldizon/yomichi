#!/usr/bin/env python3
"""Shinsekai as it really is: the southern half a grid (tools/shinsekai.py, kept exactly as it was in tools/data/towns/shinsekai_grid.json),
the northern half three streets fanning out from Tsūtenkaku: Tsūtenkaku Hondōri, Kasuga-dōri and Gappō-dōri. Directions measured on
OpenStreetMap (26 Dec 2026) with the southern grid turned upright: 32° west, straight, 27° east. The western one is drawn at 20°, because
at 32° its shopfronts would be edge-on to the camera. The station moves to the south end, by Janjan Yokochō, where Dōbutsuen-mae really is.
  python3 tools/shinsekai_fan.py"""
import json, math, random, re, numpy as np
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import affinity
T = json.load(open('tools/data/towns/shinsekai_grid.json')); W, H = T['w'], T['h']; R = random.Random(5); B = T['buildings']
cells = [[c for m in re.finditer(r'([A-Z])(\d*)', r) for c in m[1] * int(m[2] or 1)] for r in T['grid']]; g = np.array(cells)
poly = lambda b: Polygon(b['p'])
# ---- the streets
def ray(x, y, deg, hw, a, b):
    """A street through (x, y), deg east of north, hw half its width, from a metres behind the point to b metres on."""
    dx, dy = math.sin(math.radians(deg)), -math.cos(math.radians(deg)); nx, ny = -dy, dx
    return Polygon([(x + dx * s + nx * w, y + dy * s + ny * w) for s, w in ((a, hw), (b, hw), (b, -hw), (a, -hw))]), (dx, dy), (nx, ny)
HW = 5.8                                              # half the width of a slanted street
L_, Ld, Ln = ray(240, 247, -20, HW, -40, 110); Rr, Rd, Rn = ray(277.5, 247, 27, HW, -30, 110)
L_ = L_.intersection(box(150, 170, 262, 274)); Rr = Rr.intersection(box(262, 170, 330, 263))
C_ = box(254, 170, 266, 248); PLAZA = box(244, 247, 276, 277); CY0, CY1 = 186, 192
wL = lambda y: 240 - math.tan(math.radians(20)) * (247 - y); eR = lambda y: 277.5 + math.tan(math.radians(27)) * (247 - y)
X_ = box(wL(189), CY0, eR(189), CY1); streets = unary_union([L_, Rr, C_, PLAZA, X_]).buffer(0)
region = unary_union([box(190, 170, 330, 247), box(222, 247, 244, 277), box(276, 247, 292, 277)])
def ring(p):
    p = p.simplify(.04); q = [(round(x, 2), round(y, 2)) for x, y in p.exterior.coords[:-1]]
    a = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(q, q[1:] + q[:1])); return [list(c) for c in (q if a > 0 else q[::-1])]
# ---- what stays: every building outside the fan, and the two rows on the straight street where they still fit
keep, gone = [], []
for b in B:
    p = poly(b); cx, cy = p.centroid.x, p.centroid.y
    if not region.contains(Point(cx, cy)): keep.append(b); assert p.intersection(streets).area < 1, b; continue
    if b.get('n'): b['p'] = ring(p.difference(streets)); keep.append(b); continue            # the arcade keeps its front; only its back corner makes way
    row = b.get('f') == 'e' and abs(b['p'][1][0] - 254) < .1 and p.intersection(streets).area < .05 and b['p'][0][1] >= CY1 - .1 and 'fan' not in b
    (keep if row else gone).append(b)
top = min((b for b in keep if b.get('f') == 'e' and b['p'][1][0] == 254 and CY1 - 1 < b['p'][0][1] < 200), key=lambda b: b['p'][0][1]); top['p'][0][1] = top['p'][1][1] = CY1
free = unary_union([poly(b) for b in gone] + [box(250, 184, 254, 188)]).buffer(.02).buffer(-.02).difference(streets).difference(unary_union([poly(b) for b in keep]))
nid = min(b['id'] for b in B); new = []
def place(p, least=9, **kw):
    """Put a lot on whatever is still free inside p (the biggest piece of it)."""
    global free, nid
    q = p.intersection(free); q = max(q.geoms, key=lambda s: s.area) if q.geom_type != 'Polygon' and not q.is_empty else q
    if q.is_empty or q.area < least: return None
    q = q.buffer(-.02, join_style=2).buffer(.02, join_style=2); q = max(q.geoms, key=lambda s: s.area) if q.geom_type == 'MultiPolygon' else q
    nid -= 1; b = {'id': nid, 'p': ring(q), 'h': 13.6, **kw}; b['_'] = q; new.append(b); free = free.difference(q.buffer(.01, join_style=2)); return b
def fronts(x, y, d, n, a, b, depth, lo, hi):
    """Shopfronts along a slanted street: from a to b metres along d from (x, y), standing back along n."""
    cut = [a]
    while b - cut[-1] > hi: cut.append(cut[-1] + R.uniform(lo, hi))
    cut[-1:] = [b] if b - cut[-1] < lo * .6 and len(cut) > 1 else [cut[-1], b]
    for s, t in zip(cut, cut[1:]):
        P = lambda u, v: (x + d[0] * u - n[0] * v, y + d[1] * u - n[1] * v)
        q = place(Polygon([P(s, 0), P(t, 0), P(t, depth), P(s, depth)]), 16, k='shop' if R.random() < .85 else 'other'); m = P((s + t) / 2, 0)
        if q: q['w'] = [round(m[0], 2), round(m[1], 2)]; q['row'] = 'L' if n[1] < 0 else 'R'; q['at'] = s
# the plaza's two sharp corners, facing the tower
for x0, x1 in ((243, 254), (266, 277)): b = place(box(x0, 240.9, x1, 247), 6, k='shop', f='s', s=3 if x0 < 260 else 0)
# west side of Tsūtenkaku Hondōri, looking across the street at you; its wall runs on down into the plaza
wx, wy = 240 - Ln[0] * HW, 247 - Ln[1] * HW; fronts(wx, wy, Ld, Ln, -26.6, 88, 14, 5.2, 6.0)
# the north side of the cross street
for a, b in ((wL(186) + 6.2, 254), (266, eR(186) - 6.5)):
    n = max(1, round((b - a) / 6)); [place(box(a + (b - a) * i / n - (3 if i == 0 else 0), 178 if a == 266 and i == n - 1 else 170, a + (b - a) * (i + 1) / n + (12 if a == 266 and i == n - 1 else 4 if i == n - 1 else 0), CY0), 16, k='shop', f='s') for i in range(n)]
# west side of Gappō-dōri
gx, gy = 277.5 - Rn[0] * HW, 247 - Rn[1] * HW; top = lambda y: (gy - y) / math.cos(math.radians(27)); fronts(gx, gy, Rd, Rn, 4, top(CY1), 10, 5.4, 6.6); fronts(gx, gy, Rd, Rn, top(178), 92, 10, 5.4, 8)
# everything behind: lots cut on the old lines, slivers given to a neighbour
xs = [190 + 140 / 15 * i for i in range(16)]; ys = [170 + 107 / 11 * i for i in range(11)]; CW, CH_ = 140 / 15, 107 / 11
for y0 in ys:
    for x0 in xs:
        q = free.intersection(box(x0, y0, x0 + CW, y0 + CH_))
        for s in (q.geoms if hasattr(q, 'geoms') else [q]):
            if s.geom_type == 'Polygon' and s.area >= 22: place(s, 9, k=R.choice(['food', 'shop', 'other', 'other', 'other', 'house']))
left = [s for y0 in ys for x0 in xs for q in [free.intersection(box(x0, y0, x0 + CW, y0 + CH_))] for s in (q.geoms if hasattr(q, 'geoms') else [q]) if s.geom_type == 'Polygon' and s.area > .15]
plain = [b for b in new if 'w' not in b and not b.get('f')]
for s in sorted(left, key=lambda s: -s.area):
    best = max(new, key=lambda b: b['_'].buffer(.06).intersection(s).area - (0 if b in plain else .02 * s.length)); u = unary_union([best['_'].buffer(.03, join_style=2), s.buffer(.03, join_style=2)]).buffer(-.03, join_style=2)
    if u.geom_type == 'Polygon' and not u.interiors: best['_'] = u; best['p'] = ring(u)
    elif s.area > 6: free = unary_union([free, s]); place(s, 5, k='other')
    else: print('left over', round(s.area, 1), s.centroid)
# ---- shopfronts in turn: none of the last three again, side by side
for r in ('L', 'R'):
    last = []
    for b in sorted((b for b in new if b.get('row') == r), key=lambda b: b['at']): b['s'] = min(range(8), key=lambda s: (s in last[-3:], R.random())); last.append(b['s'])
last = []
for b in sorted((b for b in new if b.get('f') == 's' and 's' not in b), key=lambda b: b['p'][0][0]): b['s'] = min(range(8), key=lambda s: (s in last[-3:], R.random())); last.append(b['s'])
B = keep + new
# ---- the station: at the south end of the main street, its own lot, flush with the shops
a, b = (next(q for q in B if q.get('f') == 'e' and abs(q['p'][0][1] - y) < .1 and q['p'][1][0] == 254) for y in (392.2, 398.2)); Y1 = b['p'][2][1]; S0 = round(Y1 - 3.2, 1); X0 = b['p'][0][0]
a['p'] = [[X0, 392.2], [254, 392.2], [254, S0], [X0, S0]]; b['p'] = [[X0, S0], [250.6, S0], [250.6, Y1], [X0, Y1]]; b.pop('f'); b['k'] = 'house'; b['h'] = 13.6; station = [250.6, S0, 254, Y1]
# its glass side is on show, so the corner beside it is open pavement and the building there stands back
c = next(q for q in B if q.get('f') == 'e' and abs(q['p'][0][1] - Y1) < .1 and q['p'][1][0] == 254); YC = c['p'][2][1]; B.remove(c); b['p'] = [[X0, S0], [249.6, S0], [249.6, YC], [X0, YC]]; b['k'] = 'other'; b['h'] = c['h']
# ---- where you can walk
walk = g.copy(); ends = unary_union([streets, box(254, 276, 266, 290), L_.union(affinity.translate(L_, 0, -1)).intersection(box(150, 160, 400, 172)), box(150, 160, 400, 170)]); slant = [LineString([(x + d[0] * a + n[0] * v, y + d[1] * a + n[1] * v) for a in (lo, 100)]) for x, y, d, n, lo in ((240, 247, Ld, Ln, -30), (277.5, 247, Rd, Rn, -18)) for v in (-HW, HW)]
for y in range(170, 280):
    for x in range(190, 335):
        c = box(x, y, x + 1, y + 1)
        if region.contains(c) or PLAZA.contains(c): walk[y, x] = 'D' if c.difference(ends).area < .02 and all(s.distance(c) > .12 or (y >= 247 and c.intersection(PLAZA).area > .9) or (CY0 <= y < CY1 and wL(y) - 4 < x < eR(y) + 4) for s in slant) else 'H'
solidcells = lambda x, y, r: [(yy, xx) for yy in range(int(y - r), int(y + r) + 1) for xx in range(int(x - r), int(x + r) + 1) if abs(xx + .5 - x) <= r + .3 and abs(yy + .5 - y) <= r + .3]
walk[400:408, 250:254] = 'D'
obj = [o for o in T['objects'] if not (o[0] == 'planter' and o[1:3] in ([246.5, 254], [273.5, 250])) and not (o[0] == 'cart' and o[1] == 273.5) and not (o[0] == 'lamp' and o[2] in (182, 400)) and not (o[0] == 'bike' and o[1] == 249)]
RAD = {'lamp': .35, 'planter': 1.1, 'cat': 1.3, 'capsule': .7, 'bike': .5, 'shogi': .9, 'cart': 1.1}
def beside(k, w, street, along, side, off):
    """Something standing off metres from the edge of a slanted street."""
    (x, y), d, n = {'L': ((240, 247), Ld, Ln), 'R': ((277.5, 247), Rd, Rn)}[street]; v = (HW - off) * side; obj.append([k, round(x + d[0] * along + n[0] * v, 2), round(y + d[1] * along + n[1] * v, 2), w, 0])
for i, s in enumerate((12, 26, 40, 54)): beside('lamp', 1.9, 'L', s, 1 if i % 2 else -1, 1.0); beside('lamp', 1.9, 'R', s + 4, -1 if i % 2 else 1, 1.0)
beside('bike', 2.0, 'L', 20, -1, 1.2); beside('capsule', 2.0, 'L', 46, -1, 1.3); beside('bike', 2.0, 'R', 24, -1, 1.2); beside('capsule', 2.0, 'R', 38, -1, 1.3)
obj += [['cart', 273.2, 266, 2.9, 0], ['planter', 247.4, 255, 3.0, 0], ['lamp', 255.2, 394, 1.9, 0], ['lamp', 240, 191.2, 1.9, 0], ['lamp', 284, 191.2, 1.9, 0], ['cart', 268.5, 191, 2.9, 0]]
FEET = [(-3.7, 3.7), (3.7, -3.7), (-4.47, -.53), (-.53, -4.47)]
for y in range(170, 280):                             # things in the street block the way (the old ones too: their squares were redrawn above)
    pass
for o in obj:
    for yy, xx in solidcells(o[1], o[2], RAD[o[0]]): walk[yy, xx] = 'H'
for dx, dy in FEET:
    for yy, xx in solidcells(260 + dx, 262 + dy, 1.3): walk[yy, xx] = 'H'
for yy, xx in solidcells(255.2, 400, .35): walk[yy, xx] = 'D'
play = [[254, 186, 266, 406], [250, 403.7, 254, 406], *T['play'][1:], [round(wL(189) + 1, 1), CY0, round(eR(189) - 1, 1), CY1]]
for y in range(CY0, 274):                             # the slanted streets, a metre at a time
    for S in (L_, Rr):
        q = S.intersection(box(0, y, W, y + 1))
        if q.area > 1: play.append([round(q.bounds[0], 1), y, round(q.bounds[2], 1), y + 1])
# lanterns straight across each street
strings = [s for s in T['strings'] if not CY0 - 1 < s[1] < CY1 + 1 and s[1] > 172]
for (x, y), d, n, ss in (((240, 247), Ld, Ln, range(9, 78, 7)), ((277.5, 247), Rd, Rn, range(9, 82, 7))):
    for s in ss:
        cx, cy = x + d[0] * s, y + d[1] * s
        if CY0 - 4 < cy < CY1 + 4: continue
        strings.append([round(cx - n[0] * HW, 2), round(cy - n[1] * HW, 2), round(cx + n[0] * HW, 2), round(cy + n[1] * HW, 2)])
# ---- heights as before: low between you and the camera, up and down everywhere else
def room(q):
    best = 99; x0, y0, x1, y1 = q.bounds; e = q.exterior; pts = [e.interpolate(i / 28, normalized=True) for i in range(28)]
    for p in pts:
        t = [k / 2 for k in range(1, 70) if any(x <= p.x - k / 2 <= X and y <= p.y - k / 2 <= Y for x, y, X, Y in near)]
        if len(t) > 3 and not q.contains(Point(p.x - .6, p.y - .6)): best = min(best, t[0] + .5 * (t[-1] - t[0]))
    return best
near = [q for q in play if q[1] < 280]; HR = random.Random(3); done = []
for b in B:
    if 'w' not in b and b not in new and not (180 < b['p'][0][0] < 350 and 165 < b['p'][0][1] < 285): continue
    q = b.get('_') or poly(b); m = room(q); east = q.centroid.x > eR(q.centroid.y); top = max(1, min(5, int((m + .6) / (6.4 if east else 3.4)))); was = round(b['h'] / 6.8)
    if b in new:
        lo = 2 if (b.get('f') or b.get('w')) and top >= 2 else 1; o = list(range(lo, top + 1)); c = q.centroid; by = [n for x, y, n in done if math.hypot(x - c.x, y - c.y) < 13]
        w = [{1: 2, 2: 5, 3: 5, 4: 3, 5: 1.5}[n] * (.12 if n in by[-3:] else 1) for n in o]; n = HR.choices(o, w)[0]; b['h'] = 3.4 if m < 5.4 else round(6.8 * n, 1); done.append((c.x, c.y, n))
    elif was > top: b['h'] = max(13.6 if b.get('n') else 6.8, round(6.8 * top, 1)); print('lowered', b['id'], was, '->', top, b.get('n', ''))
for s in strings:                                     # a lantern line is tied to a wall: lower down where the building on that side is low
    if len(s) > 3:
        q = min(B, key=lambda b: poly(b).distance(Point(s[2], s[3])) if abs(b['p'][0][0] - s[2]) < 25 and abs(b['p'][0][1] - s[3]) < 25 else 99); s.append(5.6 if q['h'] > 6 else 3.3)
for b in new: b.pop('_', 0); b.pop('row', 0); b.pop('at', 0)
labels = [q for q in T['labels'] if q['n'] not in ('通天閣本通', '合邦通')] + [{'n': '公園本通', 'x': 292, 'y': 322}, {'n': '春日通', 'x': 260, 'y': 212}, {'n': '通天閣本通', 'x': round(wL(214), 1), 'y': 214}, {'n': '合邦通', 'x': round(eR(214), 1), 'y': 214}]
rle = lambda r: re.sub(r'(.)\1*', lambda m: m[1] + (str(len(m[0])) if len(m[0]) > 1 else ''), ''.join(r))
T.update(grid=[rle(r) for r in walk], buildings=B, objects=obj, strings=strings, play=play, station=station, labels=labels)
json.dump(T, open('public/towns/shinsekai.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
# ---- checks
import itertools; from shapely.strtree import STRtree
ps = [Polygon(b['p']) for b in B]; tr = STRtree(ps); bad = 0
for i, p in enumerate(ps):
    if not p.is_valid: print('invalid', B[i]); bad += 1
    if region.buffer(8).intersects(p):
        if p.intersection(streets).area > .3: print('in the street', B[i]['id'], round(p.intersection(streets).area, 2)); bad += 1
        for j in tr.query(p):
            if j > i and p.intersection(ps[j]).area > .3: print('overlap', B[i]['id'], B[j]['id'], round(p.intersection(ps[j]).area, 2)); bad += 1
hole = region.difference(streets).difference(unary_union(ps).buffer(.05)); print(len(new), 'new lots; gaps between buildings', round(hole.area, 1), [(round(s.area, 1), round(s.centroid.x), round(s.centroid.y)) for s in getattr(hole, 'geoms', [hole]) if s.area > .5][:12], 'problems', bad)
from collections import Counter; thin = []
for b in new:
    p = Polygon(b['p']); t = p.difference(p.buffer(-.45, join_style=2).buffer(.5, join_style=2)); thin += [(b['id'], round(s.area, 2), round(s.centroid.x, 1), round(s.centroid.y, 1)) for s in getattr(t, 'geoms', [t]) if s.area > .25]
print('thin tails', thin)
print('new heights', sorted(Counter(b['h'] for b in new).items()))
import cv2; im = np.zeros((H * 6, W * 6, 3), np.uint8)
for y in range(150, 420):
    for x in range(180, 345): im[y*6:y*6+6, x*6:x*6+6] = {'D': (150, 140, 130), 'C': (60, 60, 66), 'H': (60, 40, 70)}.get(walk[y, x], (20, 20, 20))
for b in B: cv2.polylines(im, [(np.array(b['p']) * 6).astype(int)], True, (60, 200, 255) if b.get('f') or b.get('w') else (150, 110, 170), 2); 
for b in B:
    c = np.array(b['p']).mean(0); cv2.putText(im, str(round(b['h'] / 6.8)), (int(c[0] * 6) - 6, int(c[1] * 6) + 6), 0, .5, (255, 255, 255), 1)
for o in obj: cv2.circle(im, (int(o[1] * 6), int(o[2] * 6)), 6, (0, 0, 255), -1)
for s in strings: cv2.line(im, (int(s[0]*6), int(s[1]*6)), (int(s[2]*6), int((s[3] if len(s) > 3 else s[1])*6)), (0, 255, 0), 1)
cv2.imwrite('/tmp/shin.png', im[165*6:285*6, 185*6:335*6])

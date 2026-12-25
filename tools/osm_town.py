#!/usr/bin/env python3
"""
OpenStreetMap extract -> Yomichi town file (public/towns/<id>.json).

  python tools/osm_town.py tools/data/osm/osm_dotonbori.json dotonbori

World units are metres: x runs east, y runs south from the extract's north-west corner. The town file holds
  grid      1 m cells, one character per cell, run-length encoded per row (see CELL below)
  buildings footprints (simplified polygons, 0.1 m), height in metres, what is inside (shop / food / ...)
  pois      named places (shops, restaurants, stations, landmarks) with the walkable spot in front of them
  labels    street names for signs
  shrine    the town's shrine (its real location), spawn, encounter spot
Map data © OpenStreetMap contributors, ODbL.
"""
import json, math, sys, os, random
import numpy as np, cv2

src, town = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding='utf8'))
W0, S0, E0, N0 = d['bbox']
LAT0 = (S0 + N0) / 2
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110574
def m(lon, lat): return ((lon - W0) * KX, (N0 - lat) * KY)
WID, HEI = int(math.ceil((E0 - W0) * KX)), int(math.ceil((N0 - S0) * KY))

# cell codes (one character each in the file)
CELL = {'out': 'A', 'ground': 'B', 'road': 'C', 'walk': 'D', 'water': 'E', 'promenade': 'F', 'bridge': 'G', 'building': 'H', 'green': 'I', 'arcade': 'J', 'stairs': 'K'}
CODE = {k: ord(v) - 65 for k, v in CELL.items()}
g = np.full((HEI, WID), CODE['ground'], np.uint8)

ways = d['ways']; byid = {w['id']: w for w in ways}
def pts(w): return np.array([m(*p) for p in w['p']], np.float32)
def poly(arr, code):
    cv2.fillPoly(g, [np.round(arr).astype(np.int32)], code)
def line(arr, width, code, caps=True):
    """A street as quads (square ends); round joins at inner vertices so corners are filled."""
    a = np.asarray(arr, np.float32); hw = width / 2
    for (x0, y0), (x1, y1) in zip(a[:-1], a[1:]):
        L = math.hypot(x1 - x0, y1 - y0)
        if L < 1e-3: continue
        nx, ny = -(y1 - y0) / L * hw, (x1 - x0) / L * hw
        q = np.array([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]])
        cv2.fillPoly(g, [np.round(q).astype(np.int32)], code)
    inner = a[1:-1] if not caps else a
    for x, y in np.round(inner).astype(np.int32): cv2.circle(g, (int(x), int(y)), max(0, int(round(hw))), code, -1)

# ---- land use and parks (under everything) ----
for w in ways:
    t = w['t']
    if w['p'][0] == w['p'][-1] and (t.get('leisure') in ('park', 'garden', 'playground') or t.get('landuse') in ('grass', 'forest')):
        poly(pts(w), CODE['green'])

# ---- water: closed ways and multipolygon relations ----
for w in ways:
    if w['p'][0] == w['p'][-1] and (w['t'].get('natural') == 'water' or w['t'].get('waterway') == 'riverbank'):
        poly(pts(w), CODE['water'])
for r in d['rels']:
    if r['t'].get('natural') == 'water':
        # stitch outer members into rings
        segs = [pts(byid[i]) for i, role in r['m'] if role == 'outer' and i in byid]
        rings = []
        while segs:
            ring = list(segs.pop(0))
            changed = True
            while changed:
                changed = False
                for i, s in enumerate(segs):
                    if np.allclose(ring[-1], s[0], atol=0.5): ring += list(s[1:]); segs.pop(i); changed = True; break
                    if np.allclose(ring[-1], s[-1], atol=0.5): ring += list(s[::-1][1:]); segs.pop(i); changed = True; break
            rings.append(np.array(ring))
        for ring in rings: poly(ring, CODE['water'])
# canals drawn only as lines get a width
for w in ways:
    if w['t'].get('waterway') in ('canal', 'river') and not (w['p'][0] == w['p'][-1]):
        if not (g[np.clip(np.round(pts(w)[:, 1]).astype(int), 0, HEI - 1), np.clip(np.round(pts(w)[:, 0]).astype(int), 0, WID - 1)] == CODE['water']).all():
            line(pts(w), float(w['t'].get('width', 30)), CODE['water'])

# ---- streets ----
WIDTH = {'motorway': 0, 'motorway_link': 0, 'trunk': 30, 'trunk_link': 10, 'primary': 36, 'primary_link': 10, 'secondary': 18, 'tertiary': 12,
         'unclassified': 7, 'residential': 6, 'living_street': 5, 'service': 4, 'pedestrian': 7, 'footway': 3, 'steps': 3, 'cycleway': 2.5, 'path': 2, 'track': 3}
WALKY = {'pedestrian', 'footway', 'steps', 'path', 'cycleway', 'living_street'}
roads = []
for w in ways:
    t = w['t']; hw = t.get('highway')
    if not hw or hw == 'corridor' or t.get('tunnel') or t.get('indoor') or t.get('location') == 'underground': continue
    if t.get('layer', '0').lstrip('-').isdigit() and int(t.get('layer', '0')) < 0: continue
    wd = WIDTH.get(hw)
    if wd is None or wd == 0: continue
    try: wd = float(t['width']) if 'width' in t else wd
    except ValueError: pass
    roads.append((w, hw, wd))
# wide streets first, so narrower lanes draw over them where they meet
for w, hw, wd in sorted(roads, key=lambda r: -r[2]):
    if w['t'].get('bridge'): continue
    a = pts(w)
    closed = w['p'][0] == w['p'][-1] and w['t'].get('area') == 'yes'
    name = w['t'].get('name', '')
    code = CODE['promenade'] if 'リバーウォーク' in name else CODE['arcade'] if (w['t'].get('covered') == 'yes' or '商店街' in name or '筋' in name and hw == 'pedestrian') else CODE['walk'] if hw in WALKY else CODE['road']
    if closed: poly(a, code)
    else: line(a, wd, code)
    # sidewalks along car streets
    if code == CODE['road'] and wd >= 10:
        pass
# river walk: keep it on the water's edge, a little wider
for w, hw, wd in roads:
    if 'リバーウォーク' in w['t'].get('name', '') and not w['t'].get('bridge'): line(pts(w), max(wd, 4.5), CODE['promenade'])
# bridges over the water
for w, hw, wd in roads:
    # narrow footbridges are the red-railed kind; wide road bridges keep the road surface
    if w['t'].get('bridge'): line(pts(w), max(wd, 4), CODE['bridge'] if wd < 12 else CODE['road'], caps=False)

# ---- buildings ----
POIS = [p for p in d['pois'] if p['t'].get('name')]
# named outlines (a shrine, a temple, a department store) count as places too, at their middle
for w in ways:
    t = w['t']
    if t.get('name') and w['p'][0] == w['p'][-1] and (t.get('amenity') or t.get('religion') or t.get('tourism') or t.get('shop') or t.get('historic')):
        c = np.array(w['p'][:-1]).mean(axis=0); POIS.append({'id': w['id'], 't': t, 'p': [float(c[0]), float(c[1])]})
poi_xy = np.array([m(*p['p']) for p in POIS], np.float32) if POIS else np.zeros((0, 2), np.float32)
rng = random.Random(7)
buildings = []
KIND = lambda t: ('shrine' if t.get('religion') == 'shinto' or t.get('amenity') == 'place_of_worship' and t.get('religion') == 'shinto' else
                  'temple' if t.get('religion') == 'buddhist' else
                  'food' if t.get('amenity') in ('restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'izakaya', 'food_court') else
                  'shop' if t.get('shop') else 'hotel' if t.get('tourism') in ('hotel', 'hostel', 'guest_house') else
                  'station' if t.get('railway') or t.get('public_transport') else 'other')
for w in ways:
    t = w['t']; b = t.get('building')
    if not b or b in ('roof', 'canopy', 'carport') or t.get('building:part') or w['p'][0] != w['p'][-1]: continue
    if t.get('min_level') or t.get('layer', '0') not in ('0', '1') and t.get('layer'): continue
    a = pts(w)
    if cv2.contourArea(a) < 8: continue
    simp = cv2.approxPolyDP(a.reshape(-1, 1, 2), 0.35, True).reshape(-1, 2)
    if len(simp) < 3: continue
    poly(simp, CODE['building'])
    area = cv2.contourArea(simp)
    try: lv = float(t.get('building:levels', 0))
    except ValueError: lv = 0
    try: h = float(str(t.get('height', '0')).replace('m', '').strip())
    except ValueError: h = 0
    # untagged buildings: whole floors at Japanese scale (most of Minami is 3-6 storeys; only big lots go higher)
    if not h: h = lv * 3.4 if lv else 3.4 * (rng.choice([2, 2, 3, 3, 4]) if area < 50 else rng.choice([3, 3, 4, 4, 5, 6]) if area < 150 else rng.choice([4, 5, 5, 6, 7]) if area < 400 else rng.choice([5, 6, 7, 8, 9]))
    # what is inside: named places within the footprint
    inside = [i for i in range(len(POIS)) if cv2.pointPolygonTest(simp.reshape(-1, 1, 2), (float(poi_xy[i][0]), float(poi_xy[i][1])), False) >= 0] if len(POIS) else []
    kinds = [KIND(POIS[i]['t']) for i in inside]
    kind = KIND(t) if KIND(t) != 'other' else (max(set(kinds), key=kinds.count) if kinds else ('shrine' if b == 'shrine' else 'temple' if b == 'temple' else 'house' if b in ('house', 'residential', 'apartments') else 'other'))
    buildings.append({'id': w['id'], 'p': [[round(float(x), 1), round(float(y), 1)] for x, y in simp], 'h': round(h, 1), 'k': kind,
                      **({'n': t['name']} if t.get('name') else {}), **({'in': inside} if inside else {})})

# ---- Dōtonbori canal: one straight corridor (water down the middle, a river walk 3.5 m below the street on each
# side), with the real bridges as decks you can cross on top or walk underneath, and stairs down beside them ----
canal = None; bridges_out = []; stairs_out = []; arc_pois = []
if town == 'dotonbori':
    CX0, CX1 = 330.0, 1255.0                     # west (Minatomachi) to east (Nipponbashi)
    yc = lambda x: 554.0 - (x - 460.0) * 0.0103  # centre line: the canal runs very slightly up toward the east
    HW, PW = 9.0, 9.0                            # half the water width (room for two boats abreast), river-walk width
    OUT = HW + PW
    canal = {'x0': CX0, 'x1': CX1, 'y460': 554.0, 'slope': -0.0103, 'water': HW, 'walk': PW}
    for x in range(int(CX0), int(CX1) + 1):
        c = yc(x + 0.5)
        for y in range(int(c - OUT - 1), int(c + OUT + 2)):
            if not (0 <= y < HEI): continue
            d = abs(y + 0.5 - c)
            if d <= HW: g[y, x] = CODE['water']
            elif d <= OUT: g[y, x] = CODE['promenade']
    # the old raster bridges at the corridor edges become plain pavement (the new bridges are decks)
    for x in range(int(CX0), int(CX1) + 1):
        c = yc(x + 0.5)
        for y in range(int(c - OUT - 6), int(c + OUT + 7)):
            if 0 <= y < HEI and g[y, x] == CODE['bridge']: g[y, x] = CODE['walk']
    # buildings: anything reaching into the corridor is pulled back to its edge; slivers left over are dropped
    keep = []
    for b in buildings:
        # a building straddling the canal (corners on both banks, or its middle over the water) is a mapping leftover
        inside = [px for px, py in b['p'] if CX0 <= px <= CX1]
        sides = {np.sign(py - yc(px)) for px, py in b['p'] if CX0 <= px <= CX1 and abs(py - yc(px)) < OUT + 20}
        mx = sum(p[0] for p in b['p']) / len(b['p']); my = sum(p[1] for p in b['p']) / len(b['p'])
        if inside and (len(sides) > 1 or (CX0 <= mx <= CX1 and abs(my - yc(mx)) < OUT)): continue
        pts2 = []
        for px, py in b['p']:
            if CX0 <= px <= CX1:
                c = yc(px); d = py - c
                if abs(d) < OUT: py = c + (OUT if d >= 0 else -OUT)
            pts2.append([round(px, 1), round(py, 1)])
        a = cv2.contourArea(np.array(pts2, np.float32))
        if a >= 8: b['p'] = pts2; keep.append(b)
    buildings[:] = keep
    # the real bridges (west → east): name, centre x, width along the canal, look
    for name, bx, bw, style in [('大国橋', 429, 9, 'stone'), ('新戎橋', 583, 8, 'stone'), ('道頓堀橋', 673, 34, 'road'),
                                ('戎橋', 760, 16, 'stone'), ('太左衛門橋', 940, 6, 'wood'), ('相合橋', 1033, 8, 'wood'), ('日本橋', 1192, 22, 'road')]:
        x0, x1 = bx - bw / 2, bx + bw / 2
        bridges_out.append({'n': name, 'x0': x0, 'x1': x1, 'style': style})
        # the street at both ends of the deck must be walkable
        for x in range(int(x0), int(math.ceil(x1))):
            c = yc(x + 0.5)
            for y in list(range(int(c - OUT - 3), int(c - OUT))) + list(range(int(c + OUT + 1), int(c + OUT + 4))):
                if 0 <= y < HEI and g[y, x] not in (CODE['road'], CODE['walk'], CODE['arcade']): g[y, x] = CODE['walk']
        # stairs from the river walk up to the street: on both banks, one flight each side of a footbridge
        # (four in all), one flight beside Midōsuji's road bridge
        sides = ['east', 'west']   # every bridge, the big road bridges too, has a flight each way on both banks
        for bank in (-1, 1):
            for side in sides:
                # the flight starts clear of the deck (which swells to ~1.2x its width at the bank), so its mouth is in the open
                gap = 0.0   # the flight meets the deck edge (the deck only swells out over the water, not over the stairs)
                sx0, sx1 = (float(math.floor(x1 + gap)), math.floor(x1 + gap) + 7.0) if side == 'east' else (math.ceil(x0 - gap) - 7.0, float(math.ceil(x0 - gap)))
                stairs_out.append({'x0': sx0, 'x1': sx1, 'bank': bank, 'top': 'west' if side == 'east' else 'east'})
                for x in range(int(sx0), int(math.ceil(sx1))):
                    c = yc(x + 0.5)
                    for y in range(int(c + bank * (OUT - 2.5)) if bank > 0 else int(c - OUT), int(c + OUT + 1) if bank > 0 else int(c - OUT + 2.5) + 1):
                        if 0 <= y < HEI and abs(y + 0.5 - c) > HW: g[y, x] = CODE['stairs']
                    # the street at the top of the flight
                    yt = int(c + bank * (OUT + 1))
                    for y in range(yt, yt + bank * 3, bank):
                        if 0 <= y < HEI and g[y, x] == CODE['building']: g[y, x] = CODE['walk']
                # and a strip of pavement along the bank from the top of the flight to the end of the deck
                for x in (range(int(x1) - 1, int(math.ceil(sx1)) + 1) if side == 'east' else range(int(sx0) - 1, int(math.ceil(x0)) + 1)):
                    c = yc(x + 0.5); yt = int(c + bank * (OUT + 1))
                    for y in range(yt, yt + bank * 3, bank):
                        if 0 <= y < HEI and g[y, x] not in (CODE['road'], CODE['walk'], CODE['arcade'], CODE['stairs'], CODE['promenade'], CODE['water']): g[y, x] = CODE['walk']

if canal:
    # a building standing on a stair flight or the landing at its top is a leftover: drop it (it floated over the stairs)
    sm = cv2.dilate((g == CODE['stairs']).astype(np.uint8), np.ones((7, 3), np.uint8))
    keep2 = []
    for b in buildings:
        bm1 = np.zeros(g.shape, np.uint8); cv2.fillPoly(bm1, [np.round(np.array(b['p'], np.float32)).astype(np.int32)], 1)
        if (bm1 & sm).sum() > 2: print('dropping building over stairs at', b['p'][0]); continue
        keep2.append(b)
    buildings[:] = keep2
    # old river-walk cells outside the straight corridor (from the mapped, bending canal) are street now
    py_, px_ = np.where(g == CODE['promenade'])
    nprom = 0
    for x_, y_ in zip(px_, py_):
        if not (CX0 <= x_ <= CX1 and abs(y_ + 0.5 - yc(x_ + 0.5)) <= OUT + 0.01): g[y_, x_] = CODE['walk']; nprom += 1
    print('stray promenade cells ->', nprom)
    wy_, wx_ = np.where(g == CODE['water'])
    outside = [(x_, y_) for x_, y_ in zip(wx_, wy_) if not (CX0 <= x_ <= CX1 and abs(y_ + 0.5 - yc(x_ + 0.5)) <= HW + 0.6)]
    if outside:
        xs_ = [o[0] for o in outside]; ys_ = [o[1] for o in outside]
        print('water outside corridor', len(outside), 'x', min(xs_), max(xs_), 'y', min(ys_), max(ys_))
        near = [(x_, y_) for x_, y_ in outside if CX0 - 5 <= x_ <= CX1 + 5 and abs(y_ + 0.5 - yc(x_ + 0.5)) < OUT + 25]
        print('  of which next to the corridor', len(near))
        for x_, y_ in near: g[y_, x_] = CODE['walk']
# ---- a clean street grid around the canal (JP's plan): streets run straight out from both ends of every bridge to the
# edge of the map, two streets run parallel to the river on each side, a pavement runs along the top of the river wall,
# and the blocks in between are filled with lots of buildings. At both ends of the canal a road crosses with cars. ----
if canal:
    gr = random.Random(11)
    RW = 4.0                                    # riverside pavement at street level, along the top of the wall
    BLK, ST = 26.0, 8.0                         # block depth (two rows of lots back to back), parallel street width
    P1 = OUT + RW + BLK; P2 = P1 + ST + BLK; DB = P2 + ST + BLK
    EW = 16.0                                   # the end roads (2 m pavement, 12 m road, 2 m pavement)
    GX0, GX1 = CX0 - EW, CX1 + EW
    # streets across the river's line: (centre x, width, kind) — bridge streets, the two end roads, and lanes between
    cross = [((b['x0'] + b['x1']) / 2, b['x1'] - b['x0'], 'arcade' if b['n'] == '道頓堀橋' else 'road' if b['style'] == 'road' else 'ped' if b['n'] in ('新戎橋', '戎橋') else 'foot') for b in bridges_out]
    cross += [(CX0 - EW / 2, EW, 'end'), (CX1 + EW / 2, EW, 'end')]
    cross.sort()
    lanes = []
    for (a, wa, _), (b2, wb, _) in zip(cross, cross[1:]):
        xa, xb = a + wa / 2, b2 - wb / 2; L = xb - xa; n = int(round(L / 55.0)) - 1
        for k in range(max(0, n)): lanes.append((xa + L * (k + 1) / (n + 1), 4.0, 'lane'))
    cross += lanes; cross.sort()
    def dcell(x, y):
        c = yc(x + 0.5); dd = y + 0.5 - c; return abs(dd), (1 if dd >= 0 else -1)
    # what a cell of a parallel band is: riverside pavement / block / street (pavement-road-pavement)
    def band(d):
        if d <= OUT: return None
        if d <= OUT + RW: return 'walk'
        for p0 in (P1, P2):
            if p0 < d <= p0 + ST: return 'walk' if (d - p0 < 1.5 or p0 + ST - d < 1.5) else 'road'
        if d <= DB: return 'block'
        return None
    def crosscell(x, d, sgn=1):
        for cx, w, kind in cross:
            if abs(x + 0.5 - cx) <= w / 2:
                if kind == 'lane': return 'walk' if d <= DB else None
                if kind == 'ped':
                    # a pedestrian street of paving all the way out (street lights down the middle); cars only on the side streets
                    if d > OUT: return 'road' if band(d) == 'road' and GX0 <= x + 0.5 <= GX1 else 'walk'
                if kind == 'arcade':
                    if d > OUT:
                        # Midōsuji is the covered arcade (both sides, all the way out); the side streets still cross it
                        return 'road' if band(d) == 'road' and GX0 <= x + 0.5 <= GX1 else 'arcade'
                edge = w / 2 - abs(x + 0.5 - cx)
                side = 2.0 if kind in ('end', 'road') else 1.5
                if kind == 'foot' and d <= P1: return 'walk'          # paving near the bridge…
                if kind == 'foot' and w < 7: return 'road' if abs(x + 0.5 - cx) < 2.5 else 'walk'   # a narrow street: just the road and a kerb
                return 'walk' if edge < side else 'road'              # …asphalt further out
        return None
    # drop every mapped building inside the grid band, or standing on a street that runs out to the map edge
    def on_cross(px, py):
        d, _ = dcell(px, py)
        for cx, w, kind in cross:
            if kind != 'lane' and abs(px - cx) <= w / 2 + 0.5 and (kind == 'end' or d > OUT): return True
        return False
    kept = []
    for b in buildings:
        if b.get('shrine'): kept.append(b); continue
        inband = any(GX0 - 1 <= px <= GX1 + 1 and dcell(px, py)[0] <= DB + 1 for px, py in b['p'])
        bx = [px for px, _ in b['p']]; by = [py for _, py in b['p']]
        cut = any(on_cross(px, py) for px, py in b['p']) or any(cx - w / 2 < max(bx) and min(bx) < cx + w / 2 and (k == 'end' or dcell((min(bx) + max(bx)) / 2, (min(by) + max(by)) / 2)[0] > OUT) for cx, w, k in cross if k != 'lane')
        if not inband and not cut: kept.append(b)
    print('grid: dropped', len(buildings) - len(kept), 'mapped buildings')
    buildings[:] = kept
    # paint the grid
    for y in range(2, HEI - 2):
        for x in range(2, WID - 2):
            d, sgn = dcell(x, y)
            if d <= OUT and CX0 <= x + 0.5 <= CX1: continue          # the canal corridor stays as it is
            cc = crosscell(x, d, sgn)
            inb = GX0 <= x + 0.5 <= GX1 and d <= DB
            if cc and (inb or any(k != 'lane' and abs(x + 0.5 - cx) <= w / 2 for cx, w, k in cross)):
                g[y, x] = CODE[cc]; continue
            if inb:
                bnd = band(d)
                g[y, x] = CODE['building'] if bnd == 'block' else CODE[bnd] if bnd else g[y, x]
    # past each end road the map ends: a 3 m pavement, then rows of buildings across the whole view
    EDGE = 70.0
    for xs0, xs1, inward in ((GX0 - EDGE, GX0, -1), (GX1, GX1 + EDGE, 1)):
        for y in range(2, HEI - 2):
            for x in range(max(2, int(xs0)), min(WID - 2, int(math.ceil(xs1)))):
                d, _ = dcell(x, y)
                if d > DB + 60: continue
                g[y, x] = CODE['walk'] if abs(x + 0.5 - (GX0 if inward < 0 else GX1)) < 3 else CODE['building']
    buildings[:] = [b for b in buildings if b.get('shrine') or not any((GX0 - EDGE - 1 <= px <= GX0 or GX1 <= px <= GX1 + EDGE + 1) and dcell(px, py)[0] <= DB + 61 for px, py in b['p'])]
    # lots: each block is two rows deep, cut into frontages of 6–13 m; heights in whole floors
    edges = sorted([(cx - w / 2, cx + w / 2) for cx, w, k in cross])
    gaps = [(a[1], b2[0]) for a, b2 in zip(edges, edges[1:]) if b2[0] - a[1] > 3]
    KINDS = ['food'] * 7 + ['shop'] * 5 + ['other'] * 6 + ['hotel', 'house']
    ARC = [(cx - w / 2, cx + w / 2) for cx, w, k in cross if k == 'arcade']
    B_ = {'shop': 'clothes'}
    ARC_SHOPS = [('ブティック 銀糸', B_, 'shop'), ('呉服 紫苑', B_, 'shop'), ('セレクトショップ 灯', B_, 'shop'), ('宝飾 月光', {'shop': 'jewelry'}, 'shop'),
                 ('鞄 匠屋', {'shop': 'bag'}, 'shop'), ('時計 刻舟', {'shop': 'watches'}, 'shop'), ('ブティック 白鷺', B_, 'shop'), ('帽子 山茶花', {'shop': 'fashion_accessories'}, 'shop'),
                 ('靴 桜坂', {'shop': 'shoes'}, 'shop'), ('ブティック 夜想', B_, 'shop'),
                 ('抹茶カフェ 静', {'amenity': 'cafe'}, 'food'), ('和菓子 月見堂', {'shop': 'confectionery'}, 'food'), ('たい焼き 浪花', {'shop': 'confectionery'}, 'food'),
                 ('パフェ 雪華', {'amenity': 'cafe'}, 'food'), ('甘味処 ふじ', {'amenity': 'cafe'}, 'food'),
                 ('ラーメン 浪花屋', {'cuisine': 'ramen'}, 'food'), ('うどん 道頓', {'cuisine': 'udon'}, 'food'), ('定食 ひなた', {}, 'food'), ('串カツ 天馬', {}, 'food')]
    nid = -1; made = 0
    for sgn in (-1, 1):
        for da, db in ((OUT + RW, P1), (P1 + ST, P2), (P2 + ST, DB)):
            for r0, r1 in ((da, (da + db) / 2), ((da + db) / 2, db)):
                for xa, xb in gaps:
                    x = xa
                    while xb - x > 3.5:
                        w = gr.uniform(6, 13); x2 = xb if xb - (x + w) < 5 else x + w
                        poly = [[x, yc(x) + sgn * r0], [x2, yc(x2) + sgn * r0], [x2, yc(x2) + sgn * r1], [x, yc(x) + sgn * r1]]
                        poly = [[round(px, 1), round(py, 1)] for px, py in poly]
                        arr = np.array(poly, np.float32).reshape(-1, 1, 2)
                        inside = [i for i in range(len(POIS)) if cv2.pointPolygonTest(arr, (float(poi_xy[i][0]), float(poi_xy[i][1])), False) >= 0] if len(POIS) else []
                        kinds = [KIND(POIS[i]['t']) for i in inside]
                        kind = max(set(kinds), key=kinds.count) if kinds and max(set(kinds), key=kinds.count) != 'other' else gr.choice(KINDS)
                        h = 3.4 * gr.choice([4, 5, 5, 6, 6, 6, 7, 8, 9])
                        nb = {'id': nid, 'p': poly, 'h': round(h, 1), 'k': kind}
                        if inside: nb['in'] = inside; nb['n'] = POIS[inside[0]]['t']['name']
                        # shops facing the covered arcade get a name and a door onto it (high-end shops, cafés, food)
                        for aw, ae in ARC:
                            face = aw if abs(x2 - aw) < 0.01 else ae if abs(x - ae) < 0.01 else None
                            if face is None or inside: continue
                            nm, tags, kk = gr.choice(ARC_SHOPS)
                            dx_ = face + (0.6 if face == aw else -0.6); dy_ = yc(face) + sgn * (r0 + r1) / 2
                            nb['n'] = nm; nb['k'] = kk; arc_pois.append((nb, {'n': nm, 'k': kk, 'x': round(dx_ - (0.6 if face == aw else -0.6) * 4, 1), 'y': round(dy_, 1), 'door': [round(dx_, 1), round(dy_, 1)], **tags}))
                        buildings.append(nb); nid -= 1; made += 1; x = x2
    # the shops you can go into, all at street level and facing the camera: along the north bank (fronts facing the
    # river) and on the west side of the two side streets (fronts facing the street)
    PLAY = [('ローソン 道頓堀店', {'shop': 'convenience', 'brand': 'LAWSON'}, 'shop'), ('ラーメン 浪花屋', {'cuisine': 'ramen'}, 'food'),
            ('串カツ 天馬', {}, 'food'), ('甘味処 ふじ', {'amenity': 'cafe'}, 'food'), ('定食 ひなた', {}, 'food'),
            ('セブン-イレブン 戎橋店', {'shop': 'convenience', 'brand': '7-ELEVEN'}, 'shop'), ('うどん 道頓', {'cuisine': 'udon'}, 'food'), ('ブティック 銀糸', {'shop': 'clothes'}, 'shop')]
    play_shops = []
    north = sorted([b for b in buildings if b['id'] < 0 and len(b['p']) == 4 and 712 < b['p'][0][0] < 980 and abs(b['p'][0][1] - (yc(b['p'][0][0]) - (OUT + RW))) < 0.2 and b['p'][1][0] - b['p'][0][0] >= 6], key=lambda b: b['p'][0][0])
    picks = [north[i] for i in range(1, len(north), 3)][:6]
    for b in picks:
        xm = (b['p'][0][0] + b['p'][1][0]) / 2; wall = yc(xm) - (OUT + RW)
        play_shops.append((b, xm, wall - 3.0, xm, wall + 1.0))
    for sx0, sg_ in ((752, -1), (752, 1)):   # Ebisubashi-suji north and south: the lot on the street's west edge nearest the river
        side = sorted([b for b in buildings if b['id'] < 0 and len(b['p']) == 4 and abs(b['p'][1][0] - sx0) < 0.2 and (b['p'][0][1] - yc(sx0)) * sg_ > OUT], key=lambda b: abs(b['p'][0][1] - yc(sx0)))
        if side:
            b = side[0]; ym = (b['p'][1][1] + b['p'][2][1]) / 2
            play_shops.append((b, sx0 - 3.0, ym, sx0 + 1.0, ym))
    for (b, px, py, dx_, dy_), (nm, tags, kk) in zip(play_shops, PLAY):
        b['n'] = nm; b['k'] = kk; b['h'] = max(b['h'], 3.4 * 4)
        arc_pois.append((b, {'n': nm, 'k': kk, 'x': round(px, 1), 'y': round(py, 1), 'door': [round(dx_, 2), round(dy_, 2)], 'play': True, **tags}))
    print('grid: play-area shops', len(play_shops))
    for xs0, xs1, inward in ((GX0 - EDGE, GX0 - 3, -1), (GX1 + 3, GX1 + EDGE, 1)):
        cols = [(xs1 - 14, xs1), (xs1 - 28, xs1 - 14), (xs1 - 42, xs1 - 28)] if inward < 0 else [(xs0, xs0 + 14), (xs0 + 14, xs0 + 28), (xs0 + 28, xs0 + 42)]
        cols += [(xs0, xs1 - 42)] if inward < 0 else [(xs0 + 42, xs1)]
        for ca, cb in cols:
            y = yc((ca + cb) / 2) - DB - 60
            while y < yc((ca + cb) / 2) + DB + 60:
                hgt = gr.uniform(8, 14); y2 = y + hgt
                poly = [[round(ca, 1), round(y, 1)], [round(cb, 1), round(y, 1)], [round(cb, 1), round(y2, 1)], [round(ca, 1), round(y2, 1)]]
                buildings.append({'id': nid, 'p': poly, 'h': round(3.4 * gr.choice([4, 5, 6, 6, 7]), 1), 'k': gr.choice(KINDS)}); nid -= 1; made += 1; y = y2
    for cx, w, k in cross:
        if k != 'arcade': continue
        for xa_, xb_ in ((cx - w / 2 - 24, cx - w / 2), (cx + w / 2, cx + w / 2 + 24)):
            for sgn in (-1, 1):
                d0, d1 = DB, DB + 220
                strip = [[xa_, yc(xa_) + sgn * d0], [xb_, yc(xb_) + sgn * d0], [xb_, yc(xb_) + sgn * d1], [xa_, yc(xa_) + sgn * d1]]
                sp = np.array(strip, np.float32).reshape(-1, 1, 2)
                buildings[:] = [b for b in buildings if b.get('shrine') or not any(cv2.pointPolygonTest(sp, (float(px), float(py)), False) >= 0 for px, py in b['p'])]
                d = d0
                while d < d1:
                    hgt = gr.uniform(6, 13); yA, yB = sorted((sgn * d, sgn * (d + hgt)))
                    poly = [[round(xa_, 1), round(yc(xa_) + yA, 1)], [round(xb_, 1), round(yc(xb_) + yA, 1)], [round(xb_, 1), round(yc(xb_) + yB, 1)], [round(xa_, 1), round(yc(xa_) + yB, 1)]]
                    if not (4 < poly[0][1] < HEI - 4 and 4 < poly[2][1] < HEI - 4): break
                    buildings.append({'id': nid, 'p': poly, 'h': round(3.4 * gr.choice([4, 5, 6, 6, 7]), 1), 'k': gr.choice(KINDS)}); nid -= 1; made += 1
                    for yy_ in range(int(min(poly[0][1], poly[2][1])), int(max(poly[0][1], poly[2][1])) + 1):
                        for xx_ in range(int(xa_), int(math.ceil(xb_))): g[yy_, xx_] = CODE['building']
                    d += hgt
    print('grid: made', made, 'lots;', len(cross), 'cross streets (', len(lanes), 'lanes )')
    # stairs at both ends of the canal, up from the river walk to the end roads' pavement
    for bank in (-1, 1):
        for sx0, sx1, top in ((CX0, CX0 + 7.0, 'west'), (CX1 - 7.0, CX1, 'east')):
            stairs_out.append({'x0': sx0, 'x1': sx1, 'bank': bank, 'top': top})
            for x in range(int(sx0), int(math.ceil(sx1))):
                c = yc(x + 0.5)
                for y in range(int(c + bank * (OUT - 2.5)) if bank > 0 else int(c - OUT), int(c + OUT + 1) if bank > 0 else int(c - OUT + 2.5) + 1):
                    if 0 <= y < HEI and abs(y + 0.5 - c) > HW: g[y, x] = CODE['stairs']
    # big empty open areas left in the mapped city (car parks, unmapped lots, holes where buildings were dropped):
    # fill them with blocks of low buildings and 3 m alleys, leaving every street of normal width alone
    cs = np.zeros(g.shape, np.uint8)
    for cx, w, k in cross:
        if k != 'lane': cs[:, max(0, int(cx - w / 2) - 2):min(WID, int(math.ceil(cx + w / 2)) + 2)] = 1
    yy_, xx_ = np.mgrid[0:HEI, 0:WID]
    dband = np.abs(yy_ + 0.5 - (554.0 - (xx_ + 0.5 - 460.0) * 0.0103))
    inband = (xx_ >= GX0 - 2) & (xx_ <= GX1 + 2) & (dband <= DB + 2)
    M = np.isin(g, [CODE['road'], CODE['walk'], CODE['ground']]) & (cs == 0) & ~inband
    Dm = cv2.distanceTransform(M.astype(np.uint8), cv2.DIST_L2, 5)
    R = cv2.dilate((Dm > 14).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (23, 23))) & M.astype(np.uint8)
    nfill = 0
    for by0 in range(0, HEI - 12, 14):
        for bx0 in range(0, WID - 12, 14):
            w_ = gr.choice([10, 11, 11]); h_ = gr.choice([10, 11, 11])
            if R[by0:by0 + h_, bx0:bx0 + w_].all():
                poly = [[bx0, by0], [bx0 + w_, by0], [bx0 + w_, by0 + h_], [bx0, by0 + h_]]
                arr = np.array(poly, np.float32).reshape(-1, 1, 2)
                inside = [i for i in range(len(POIS)) if cv2.pointPolygonTest(arr, (float(poi_xy[i][0]), float(poi_xy[i][1])), False) >= 0] if len(POIS) else []
                nb = {'id': nid, 'p': [[float(a), float(b2)] for a, b2 in poly], 'h': round(3.4 * gr.choice([4, 4, 5, 6, 6, 7]), 1), 'k': gr.choice(KINDS)}
                if inside: nb['in'] = inside; nb['n'] = POIS[inside[0]]['t']['name']
                buildings.append(nb); nid -= 1; nfill += 1
                g[by0:by0 + h_, bx0:bx0 + w_] = CODE['building']
    print('grid: filled', nfill, 'buildings into empty areas')
    # a few yatai scattered down the west side of the arcade (counters facing into it), never near a crossing;
    # the east side gets smaller things (bikes, vending machines, menu boards)
    stalls = []; arc_props = []
    near_cross = lambda d: any(p0 - 8 < d < p0 + ST + 8 for p0 in (P1, P2)) or d < OUT + RW + 4
    for cx, w, k in cross:
        if k != 'arcade': continue
        for sgn in (-1, 1):
            d = OUT + RW + gr.uniform(6, 14)
            while d < DB + 190:
                sw, sd = gr.choice([2.6, 3.0, 3.4]), 2.2
                sx = cx - w / 2 + gr.uniform(4.2, 6.0)
                yy = yc(sx) + sgn * d
                if not (6 < yy < HEI - 8): break
                if near_cross(d) or near_cross(d + sw): d += 4; continue
                x0s, y0s = sx - sd / 2, min(yy, yy + sgn * sw)
                stalls.append([round(x0s, 1), round(y0s, 1), sd, sw, gr.randrange(16), 1])
                for cy_ in range(int(y0s), int(math.ceil(y0s + sw))):
                    for cx_ in range(int(x0s), int(math.ceil(x0s + sd))): g[cy_, cx_] = CODE['building']
                d += sw + gr.uniform(16, 32)
            # east side: a few stalls too, turned to face down the street toward you (counter readable, sign the right way round)
            d = OUT + RW + gr.uniform(14, 26)
            while d < DB + 190:
                sw, sd = 2.2, gr.choice([2.6, 3.0, 3.4])
                sx = cx + w / 2 - gr.uniform(4.2, 6.0)
                yy = yc(sx) + sgn * d
                if not (6 < yy < HEI - 8): break
                if near_cross(d) or near_cross(d + sw): d += 4; continue
                x0s, y0s = sx - sd / 2, min(yy, yy + sgn * sw)
                stalls.append([round(x0s, 1), round(y0s, 1), sd, sw, gr.randrange(16), -1])
                for cy_ in range(int(y0s), int(math.ceil(y0s + sw))):
                    for cx_ in range(int(x0s), int(math.ceil(x0s + sd))): g[cy_, cx_] = CODE['building']
                d += sw + gr.uniform(18, 34)
            d = OUT + RW + gr.uniform(10, 20)
            while d < DB + 190:
                fx = cx + w / 2 - 1.0; yy = yc(fx) + sgn * d
                if not (6 < yy < HEI - 8): break
                if near_cross(d): d += 4; continue
                kind = gr.choice([2, 2, 3, 4])
                if kind == 3: kind = 2      # (east side: see the vending machine note below)
                arc_props.append([round(fx, 1), round(yy, 1), kind, 1])
                if kind == 3:
                    for cy_ in range(int(yy - 0.5), int(yy + 1)): g[cy_, int(fx)] = CODE['building']
                d += gr.uniform(12, 24)
    lamps = []
    for cx, w, k in cross:
        if k != 'ped': continue
        for sgn in (-1, 1):
            d = OUT + RW + 7.0
            while d < DB + 160:
                yy = yc(cx) + sgn * d
                if not (6 < yy < HEI - 6): break
                if any(band(d + t) == 'road' for t in (-3, 0, 3)): d += 4; continue
                lamps.append([round(cx, 1), round(yy, 1)])
                for cy_ in range(int(yy - 1), int(yy + 1)):
                    for cx_ in range(int(cx - 1), int(cx + 1)): g[cy_, cx_] = CODE['building']
                d += 16.0
    # along the pedestrian streets: bikes parked by the shops, vending machines, A-frame menu boards
    furn = []
    for cx, w, k in cross:
        if k != 'ped': continue
        for side in (-1, 1):
            fx = cx + side * (w / 2 - 0.9)
            for sgn in (-1, 1):
                d = OUT + RW + 5.0
                while d < DB + 160:
                    yy = yc(fx) + sgn * d
                    if not (6 < yy < HEI - 6): break
                    if any(band(d + t) in ('road', 'walk') and band(d + t) != band(OUT + RW + 6) or (P1 - 6 < d + t < P1 + ST + 6) or (P2 - 6 < d + t < P2 + ST + 6) for t in (-3, 0, 3)) or gr.random() < 0.3: d += 8; continue
                    if any(math.hypot(fx - ddx, yy - ddy) < 5 for _b, _px, _py, ddx, ddy in play_shops): d += 6; continue   # keep shop doors clear
                    kind = gr.choice([2, 2, 3, 4, 4])
                    if kind == 3 and side > 0: kind = 2      # the painted machine shows its front: against an east-side wall it would face down the street
                    furn.append([round(fx, 1), round(yy, 1), kind, side])
                    if kind == 3:
                        for cy_ in range(int(yy - 0.5), int(yy + 1)): g[cy_, int(fx)] = CODE['building']
                    d += 8.0
    canal['grid'] = {'rw': RW, 'p1': P1, 'p2': P2, 'st': ST, 'db': DB, 'ew': EW, 'cross': [[round(cx, 2), w, k] for cx, w, k in cross], 'stalls': stalls, 'lamps': lamps, 'furn': furn + arc_props}
# building cells no kept building stands on any more (dropped or pulled back) become pavement, not a flat dark slab
if canal:
    bm = np.zeros(g.shape, np.uint8)
    for b in buildings: cv2.fillPoly(bm, [np.round(np.array(b['p'], np.float32)).astype(np.int32)], 1)
    bm = cv2.dilate(bm, np.ones((3, 3), np.uint8))
    gd_ = canal.get('grid', {}) if canal else {}
    for sx_, sy_, sd_, sw_, *_ in gd_.get('stalls', []): bm[int(sy_):int(math.ceil(sy_ + sw_)), int(sx_):int(math.ceil(sx_ + sd_))] = 1
    for lx_, ly_ in gd_.get('lamps', []): bm[int(ly_ - 1):int(ly_ + 1), int(lx_ - 1):int(lx_ + 1)] = 1
    for fx_, fy_, k_, _s in gd_.get('furn', []):
        if k_ == 3: bm[int(fy_ - 0.5):int(fy_ + 1), int(fx_)] = 1
    orphan = (g == CODE['building']) & (bm == 0)
    print('orphan building cells ->', int(orphan.sum()))
    g[orphan] = CODE['walk']

# outside the extract edge is not walkable; keep a 2 m border
g[:2, :] = g[-2:, :] = CODE['out']; g[:, :2] = g[:, -2:] = CODE['out']
walkable = np.isin(g, [CODE[k] for k in ('ground', 'road', 'walk', 'promenade', 'bridge', 'green', 'arcade', 'stairs')])

# nearest walkable cell to a point (for doors and spawn points)
dist, lab = cv2.distanceTransformWithLabels((~walkable).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
wy, wx = np.where(walkable)
lab_to_xy = {}
idx = lab[walkable]
for i, (yy, xx) in enumerate(zip(wy, wx)): lab_to_xy.setdefault(int(idx[i]), (int(xx), int(yy)))
def near_walk(x, y):
    xi, yi = int(np.clip(x, 0, WID - 1)), int(np.clip(y, 0, HEI - 1))
    if walkable[yi, xi]: return (xi + 0.5, yi + 0.5)
    q = lab_to_xy.get(int(lab[yi, xi]))
    return (q[0] + 0.5, q[1] + 0.5) if q else (xi + 0.5, yi + 0.5)

pois = []
for i, p in enumerate(POIS):
    x, y = m(*p['p'])
    if not (0 <= x < WID and 0 <= y < HEI): continue
    t = p['t']; dx, dy = near_walk(x, y)
    pois.append({'n': t['name'], **({'en': t['name:en']} if t.get('name:en') else {}), 'k': KIND(t), 'x': round(x, 1), 'y': round(y, 1), 'door': [round(dx, 1), round(dy, 1)],
                 **{k: t[k] for k in ('shop', 'amenity', 'cuisine', 'tourism', 'brand') if t.get(k)}})

# the arcade's shops: their own places, each linked to its building
for nb, pp in arc_pois:
    nb['in'] = [len(pois)]; pois.append(pp)

# street-name labels: one per named way, at its middle
labels = []
seen = set()
for w, hw, wd in roads:
    n = w['t'].get('name')
    if not n or (n, hw) in seen or hw in ('footway', 'steps'): continue
    seen.add((n, hw)); a = pts(w); mid = a[len(a) // 2]
    labels.append({'n': n, 'x': round(float(mid[0]), 1), 'y': round(float(mid[1]), 1)})

def find(name):
    for p in pois:
        if name in p['n']: return p
    return None
shrine_poi = find('御津八幡宮'); bridge = find('戎橋')
sx, sy = near_walk(*m(135.501405, 34.668983)) if not bridge else bridge['door']
# the town's shrine: the building at the real shrine (or the nearest one), its door on the nearest walkable cell
sh = None
if shrine_poi:
    best = min(buildings, key=lambda b: min(math.hypot(px - shrine_poi['x'], py - shrine_poi['y']) for px, py in b['p']))
    best['k'] = 'shrine'; best['shrine'] = True; sh = {'x': shrine_poi['x'], 'y': shrine_poi['y'], 'door': shrine_poi['door'], 'name': '御津八幡宮', 'en': 'Mitsu Hachiman-gū', 'building': best['id']}
# small Dōtonbori: the shrine stands in the play area, on the east side of Ebisubashi-suji just south of the river
if canal:
    # the shrine picture faces the camera (south), so it goes on the north bank facing the river walk, just east of
    # Ebisubashi, on a lot that is not one of the enterable shops
    used = {id(t[0]) for t in play_shops}
    cand = sorted([b for b in buildings if b['id'] < 0 and len(b['p']) == 4 and id(b) not in used and 772 < b['p'][0][0] < 830 and abs(b['p'][0][1] - (yc(b['p'][0][0]) - (OUT + RW))) < 0.3 and b['p'][1][0] - b['p'][0][0] >= 7], key=lambda b: b['p'][0][0])
    if cand:
        for b in buildings: b.pop('shrine', None)
        b = cand[0]; xm = (b['p'][0][0] + b['p'][1][0]) / 2; wall = yc(xm) - (OUT + RW)
        b['k'] = 'shrine'; b['shrine'] = True; b.pop('n', None); b.pop('in', None)
        # a stone path in through the torii: you walk a few metres in before the shrine opens
        for yy_ in range(int(wall - 4.5), int(math.ceil(wall)) + 1):
            for xx_ in range(int(xm - 1.5), int(math.ceil(xm + 1.5))): g[yy_, xx_] = CODE['walk']
        sh = {'x': round(xm, 1), 'y': round(wall - 4, 1), 'door': [round(xm, 1), round(wall - 3.6, 1)], 'name': '御津八幡宮', 'en': 'Mitsu Hachiman-gū', 'building': b['id'], 'path': [round(xm - 1.5, 1), round(wall - 4.5, 1), round(xm + 1.5, 1), round(wall, 1)]}
        keep_f = []
        for fx_, fy_, k_, sd_ in canal['grid']['furn']:
            if math.hypot(fx_ - sh['door'][0], fy_ - sh['door'][1]) < 9:
                if k_ == 3:
                    for cy_ in range(int(fy_ - 0.5), int(fy_ + 1)): g[cy_, int(fx_)] = CODE['walk']
                continue
            keep_f.append([fx_, fy_, k_, sd_])
        canal['grid']['furn'] = keep_f
        print('shrine at', sh['door'])
# encounter: on the river walk east of Ebisubashi
prom = np.argwhere(g == CODE['promenade'])
fx, fy = (sx + 40, sy + 8)
if len(prom):
    k = np.argmin(np.hypot(prom[:, 1] - (sx + 45), prom[:, 0] - (sy + 10))); fy, fx = prom[k][0] + 0.5, prom[k][1] + 0.5

def rle(row):
    out, i = [], 0
    s = ''.join(chr(65 + int(v)) for v in row)   # cell code as a letter (A = 0), then its run length
    while i < len(s):
        j = i
        while j < len(s) and s[j] == s[i]: j += 1
        n = j - i; out.append(s[i] + (str(n) if n > 1 else '')); i = j
    return ''.join(out)

out = {'v': 1, 'id': town, 'source': 'Map data © OpenStreetMap contributors (ODbL)', 'origin': [W0, N0], 'w': WID, 'h': HEI, 'cell': CELL,
       'grid': [rle(r) for r in g], 'buildings': buildings, 'pois': pois, 'labels': labels,
       'spawn': [round(sx, 1), round(sy, 1)], 'shrine': sh, 'flame': [round(float(fx), 1), round(float(fy), 1)],
       **({'canal': canal, 'bridges': bridges_out, 'stairs': stairs_out} if canal else {})}
os.makedirs('public/towns', exist_ok=True)
path = f'public/towns/{town}.json'
json.dump(out, open(path, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
cnt = {k: int((g == v).sum()) for k, v in CODE.items()}
print(f'{path}: {WID}x{HEI} m, {len(buildings)} buildings, {len(pois)} places, {len(labels)} street names, {os.path.getsize(path) / 1e6:.2f} MB')
print('cells', cnt); print('spawn', out['spawn'], 'shrine', sh and sh['door'], 'flame', out['flame'])
# a top-down preview for checking
col = {10: (0, 200, 255), 0: (20, 18, 24), 1: (70, 66, 72), 2: (45, 45, 50), 3: (110, 104, 100), 4: (120, 60, 30), 5: (150, 140, 120), 6: (40, 60, 170), 7: (150, 120, 200), 8: (60, 120, 60), 9: (90, 170, 210)}
img = np.zeros((HEI, WID, 3), np.uint8)
for k, c in col.items(): img[g == k] = c
for x, y in [out['spawn'], out['flame']] + ([sh['door']] if sh else []): cv2.circle(img, (int(x), int(y)), 6, (0, 0, 255), -1)
cv2.imwrite(f'/tmp/{town}_map.png', img)

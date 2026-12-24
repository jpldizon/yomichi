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
CELL = {'out': 'A', 'ground': 'B', 'road': 'C', 'walk': 'D', 'water': 'E', 'promenade': 'F', 'bridge': 'G', 'building': 'H', 'green': 'I', 'arcade': 'J'}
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

# outside the extract edge is not walkable; keep a 2 m border
g[:2, :] = g[-2:, :] = CODE['out']; g[:, :2] = g[:, -2:] = CODE['out']
walkable = np.isin(g, [CODE[k] for k in ('ground', 'road', 'walk', 'promenade', 'bridge', 'green', 'arcade')])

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
       'spawn': [round(sx, 1), round(sy, 1)], 'shrine': sh, 'flame': [round(float(fx), 1), round(float(fy), 1)]}
os.makedirs('public/towns', exist_ok=True)
path = f'public/towns/{town}.json'
json.dump(out, open(path, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
cnt = {k: int((g == v).sum()) for k, v in CODE.items()}
print(f'{path}: {WID}x{HEI} m, {len(buildings)} buildings, {len(pois)} places, {len(labels)} street names, {os.path.getsize(path) / 1e6:.2f} MB')
print('cells', cnt); print('spawn', out['spawn'], 'shrine', sh and sh['door'], 'flame', out['flame'])
# a top-down preview for checking
col = {0: (20, 18, 24), 1: (70, 66, 72), 2: (45, 45, 50), 3: (110, 104, 100), 4: (120, 60, 30), 5: (150, 140, 120), 6: (40, 60, 170), 7: (150, 120, 200), 8: (60, 120, 60), 9: (90, 170, 210)}
img = np.zeros((HEI, WID, 3), np.uint8)
for k, c in col.items(): img[g == k] = c
for x, y in [out['spawn'], out['flame']] + ([sh['door']] if sh else []): cv2.circle(img, (int(x), int(y)), 6, (0, 0, 255), -1)
cv2.imwrite(f'/tmp/{town}_map.png', img)

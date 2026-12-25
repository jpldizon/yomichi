"""More room along Dotonbori's river walls (JP, 25 Dec): the first row of buildings on each bank steps back, and on the south
bank, where they stand between you and the camera, the first two rows are low. Run once, after osm_town.py and station_lot.py."""
import json, re, random
path = 'public/towns/dotonbori.json'; t = json.load(open(path, encoding='utf8')); C = t['canal']; G = C['grid']; assert 'rwS' not in G, 'already widened'
OUT = C['water'] + C['walk']; cy = lambda x: C['y460'] + (x - 460) * C['slope']; N, S = 8.0, 12.0; dn, ds = N - G['rw'], S - G['rw']; R = random.Random(7)
moved = {}
for i, b in enumerate(t['buildings']):
    xs, ys = [p[0] for p in b['p']], [p[1] for p in b['p']]; mx = (min(xs) + max(xs)) / 2
    if len(b['p']) != 4 or not C['x0'] - 2 < mx < C['x1'] + 2: continue
    n, s = cy(mx) - max(ys), min(ys) - cy(mx)
    if abs(n - OUT - G['rw']) < 1.2: y = max(ys); b['p'] = [[p[0], round(p[1] - dn, 1) if abs(p[1] - y) < 1 else p[1]] for p in b['p']]; moved[i] = -dn
    elif abs(s - OUT - G['rw']) < 1.2: y = min(ys); b['p'] = [[p[0], round(p[1] + ds, 1) if abs(p[1] - y) < 1 else p[1]] for p in b['p']]; moved[i] = ds; b['h'] = R.choice([6.8, 6.8, 13.6])
    elif OUT + G['rw'] < s < OUT + G['p2'] and s < OUT + 24: b['h'] = min(b['h'], R.choice([13.6, 20.4]))      # the row behind
home = {j: i for i, b in enumerate(t['buildings']) for j in b.get('in', [])}
for j, p in enumerate(t['pois']):
    k = moved.get(home.get(j)); d = p['door'][1] - cy(p['door'][0])
    if k is not None and 19 < abs(d) < 24 and (d > 0) == (k > 0): p['door'][1] = round(p['door'][1] + k, 2)
    if p['n'] == 'ブティック 銀糸': p['door'][1] = 583.5
sh = t['shrine']; sh['y'] = round(sh['y'] - dn, 1); sh['door'][1] = round(sh['door'][1] - dn, 1); sh['path'][1] = round(sh['path'][1] - dn, 1); sh['path'][3] = round(sh['path'][3] - dn, 1)
rows = [list(''.join(c * int(n or 1) for c, n in re.findall(r'([A-Z])(\d*)', r))) for r in t['grid']]; K = t['cell']
for x in range(int(C['x0']), int(C['x1'])):
    for y in list(range(int(cy(x) - OUT - N - 1), int(cy(x)))) + list(range(int(cy(x)), int(cy(x) + OUT + S + 1))):
        a = abs(y + .5 - cy(x)) - OUT
        if 0 < a < (N if y < cy(x) else S) and rows[y][x] == K['building']: rows[y][x] = K['walk']
x0, y0, x1, y1 = sh['path']
for y in range(int(y0), int(y1) + 1):
    for x in range(int(x0), int(x1) + 1):
        if rows[y][x] == K['building']: rows[y][x] = K['walk']
t['grid'] = [re.sub(r'(.)\1*', lambda m: m[1] + (str(len(m[0])) if len(m[0]) > 1 else ''), ''.join(r)) for r in rows]
G['rw'], G['rwS'] = N, S; json.dump(t, open(path, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print('moved', len(moved), 'shrine', sh)

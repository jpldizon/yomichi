"""Give a town's station a corner lot of its own, flush with the shopfronts (JP, 25 Dec). Run after osm_town.py:
  python3 tools/station_lot.py dotonbori"""
import json, re, sys
LOTS = {'dotonbori': dict(face=752.0, near=(625, 640), w=3.2, d=3.4)}      # the shopfront line on the street's west side; which building's corner; lot along and back from the street
town = sys.argv[1]; L = LOTS[town]; path = f'public/towns/{town}.json'; d = json.load(open(path, encoding='utf8')); assert 'station' not in d, 'already has its lot'
bs = d['buildings']; b = max((b for b in bs if abs(max(x for x, _ in b['p']) - L['face']) < .6 and L['near'][0] < max(y for _, y in b['p']) < L['near'][1]), key=lambda b: max(y for _, y in b['p']))
xs, ys = [x for x, _ in b['p']], [y for _, y in b['p']]; X0, Y0, Y1, F = min(xs), min(ys), max(ys), L['face']; X1, T = round(F - L['d'], 1), round(Y1 - L['w'], 1)
b['p'] = [[X0, Y0], [F, Y0], [F, T], [X0, T]]
if X1 - X0 > 1.5: bs.append({'id': -9001, 'p': [[X0, T], [X1, T], [X1, Y1], [X0, Y1]], 'h': b['h'], 'k': 'house'})
rows = [''.join(c * int(n or 1) for c, n in re.findall(r'([A-Z])(\d*)', r)) for r in d['grid']]; walk = d['cell']['walk']
for y in range(round(T), round(Y1)): r = rows[y]; rows[y] = r[:round(X1)] + walk * (int(F) - round(X1)) + r[int(F):]
d['grid'] = [re.sub(r'(.)\1*', lambda m: m[1] + (str(len(m[0])) if len(m[0]) > 1 else ''), r) for r in rows]
d['station'] = [X1, T, F, Y1]; json.dump(d, open(path, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print('station lot', d['station'])

#!/usr/bin/env python3
"""
Facade kit sheets (ChatGPT) -> one atlas per kit for the town renderer.

  python tools/build_kit.py neon shop:SHEET1.png upper:SHEET2.png wall:SHEET3.png roof:SHEET4.png

Each sheet holds pieces on white, in rows. Pieces are found by white gaps (rows first, then columns in each row),
cut out (white connected to the edge becomes transparent), scaled to a common panel height (512 px = one 3.4 m storey;
roof pieces keep their aspect), and packed into public/art/facade/kit-<name>.webp with a JSON of UV rectangles:
  { "shop": [ {u0,v0,u1,v1, w, h}, ... ], "upper": [...], "wall": [...], "roof": [...], "_size": [W, H] }
"""
import sys, os, json
import numpy as np, cv2

name, specs = sys.argv[1], sys.argv[2:]
PANEL = 512

def runs(mask, min_len, min_gap):
    out, i, n = [], 0, len(mask)
    while i < n:
        if mask[i]:
            s = i
            while i < n and mask[i]: i += 1
            out.append([s, i])
        i += 1
    merged = []
    for r in out:
        if merged and r[0] - merged[-1][1] < min_gap: merged[-1][1] = r[1]
        else: merged.append(r)
    return [r for r in merged if r[1] - r[0] >= min_len]

def cut(sheet):
    im = cv2.imread(sheet, cv2.IMREAD_COLOR); h, w = im.shape[:2]
    fg = (im.min(axis=2) < 236).astype(np.uint8)
    pieces = []
    for y0, y1 in runs(fg.sum(axis=1) > 3, h * 0.08, h * 0.015):
        band = fg[y0:y1]
        for x0, x1 in runs(band.sum(axis=0) > 2, w * 0.03, w * 0.003):
            ys = np.where(band[:, x0:x1].sum(axis=1) > 1)[0]
            c = im[y0 + ys[0]: y0 + ys[-1] + 1, x0:x1]
            near = (c.min(axis=2) > 236).astype(np.uint8)
            _, lab = cv2.connectedComponents(near, connectivity=4)
            border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
            alpha = np.where(np.isin(lab, list(border)), 0, 255).astype(np.uint8)
            pieces.append(np.dstack([c, alpha]))
    return pieces

groups = {}
for spec in specs:
    kind, path = spec.split(':', 1)
    ps = cut(path)
    print(f'{kind}: {len(ps)} pieces from {os.path.basename(path)}')
    groups[kind] = ps

# pack: every piece scaled to PANEL px tall (roof pieces to PANEL/2), shelf packing into rows of max 4096 px
items = []
for kind, ps in groups.items():
    for p in ps:
        hh = PANEL // 2 if kind == 'roof' else PANEL
        s = hh / p.shape[0]
        items.append((kind, cv2.resize(p, (max(1, int(p.shape[1] * s)), hh), interpolation=cv2.INTER_AREA)))
MAXW = 4096
x = y = rowh = 0; place = []
for kind, p in items:
    if x + p.shape[1] > MAXW: x = 0; y += rowh + 4; rowh = 0
    place.append((kind, p, x, y)); x += p.shape[1] + 4; rowh = max(rowh, p.shape[0])
W, H = MAXW, y + rowh
atlas = np.zeros((H, W, 4), np.uint8)
meta = {'_size': [W, H]}
for kind, p, px, py in place:
    atlas[py:py + p.shape[0], px:px + p.shape[1]] = p
    meta.setdefault(kind, []).append({'u0': (px + 1) / W, 'v0': (py + 1) / H, 'u1': (px + p.shape[1] - 1) / W, 'v1': (py + p.shape[0] - 1) / H, 'w': p.shape[1], 'h': p.shape[0]})
os.makedirs('public/art/facade', exist_ok=True)
cv2.imwrite(f'public/art/facade/kit-{name}.webp', atlas, [cv2.IMWRITE_WEBP_QUALITY, 86])
json.dump(meta, open(f'public/art/facade/kit-{name}.json', 'w'), indent=1)
print(f'public/art/facade/kit-{name}.webp {W}x{H}', {k: len(v) for k, v in meta.items() if k != '_size'})

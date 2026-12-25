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

def cut(sheet, expect=None):
    """Pieces of a sheet, as a list per row. expect: pieces per row; a row with fewer gaps is split evenly."""
    im = cv2.imread(sheet, cv2.IMREAD_COLOR); h, w = im.shape[:2]
    fg = (im.min(axis=2) < 236).astype(np.uint8)
    rows = []
    bands = runs(fg.sum(axis=1) > 3, h * 0.08, h * 0.015)
    if expect and len(bands) < len(expect):   # rows touching (shadows overlap): split at the emptiest lines
        prof = fg.sum(axis=1).astype(float); a, b = bands[0][0], bands[-1][1]; n = len(expect); cuts = [a]
        for i in range(1, n):
            m = a + (b - a) * i // n, ; m = m[0]; lo, hi = m - (b - a) // (3 * n), m + (b - a) // (3 * n)
            cuts.append(lo + int(np.argmin(prof[lo:hi])))
        cuts.append(b); bands = [[cuts[i], cuts[i + 1]] for i in range(n)]
    for y0, y1 in bands:
        pieces = []; rows.append(pieces)
        band = fg[y0:y1]
        cols = runs(band.sum(axis=0) > 2, w * 0.03, w * 0.003)
        want = expect[len(rows) - 1] if expect and len(rows) - 1 < len(expect) else None
        if want and len(cols) < want:   # pieces drawn touching: cut the row into equal widths
            a, b = cols[0][0], cols[-1][1]; cols = [[a + (b - a) * i // want, a + (b - a) * (i + 1) // want] for i in range(want)]
        for x0, x1 in cols:
            ys = np.where(band[:, x0:x1].sum(axis=1) > 1)[0]
            c = im[y0 + ys[0]: y0 + ys[-1] + 1, x0:x1]
            near = (c.min(axis=2) > 236).astype(np.uint8)
            _, lab = cv2.connectedComponents(near, connectivity=4)
            border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
            # white touching the edge is background; so are enclosed pure-white pockets (sky between branches,
            # gaps inside railings) once they are big enough not to be a highlight
            ids, counts = np.unique(lab, return_counts=True)
            pure = (c.min(axis=2) > 238)
            holes = {int(i) for i, n in zip(ids, counts) if i and n > 20 and pure[lab == i].mean() > 0.6}
            alpha = np.where(np.isin(lab, list(border | holes)), 0, 255).astype(np.uint8)
            # defringe: pixels near the cut edge were painted against white paper; un-mix the white
            # ("colour to alpha") so thin twigs and railings don't carry a pale halo on the dark street
            edge = cv2.dilate((alpha == 0).astype(np.uint8), np.ones((5, 5), np.uint8)) & (alpha > 0)
            cf = c.astype(np.float32)
            a = np.clip((255.0 - cf.min(axis=2)) / 255.0 * 1.6, 0, 1)           # how far from white
            a = np.where(edge > 0, a, 1.0)
            unmixed = np.clip((cf - 255.0 * (1 - a[..., None])) / np.maximum(a[..., None], 1e-3), 0, 255)
            c = np.where(edge[..., None] > 0, unmixed, cf).astype(np.uint8)
            alpha = np.where(edge > 0, (a * 255).astype(np.uint8), alpha)
            pieces.append(np.dstack([c, alpha]))
    return rows

groups = {}
for spec in specs:
    kind, path = spec.split(':', 1)
    expect = None
    if '@' in path: path, e = path.rsplit('@', 1); expect = [int(x) for x in e.split(',')]
    rows = cut(path, expect)
    kinds = kind.split('+')   # 'wall+side' = first row wall pieces, second row side pieces
    for i, ps in enumerate(rows):
        k = kinds[min(i, len(kinds) - 1)]
        if k == '_': continue   # '_' skips that row
        groups.setdefault(k, []).extend(ps)
    print(f'{kind}: {sum(len(r) for r in rows)} pieces in {len(rows)} rows from {os.path.basename(path)}')

# pack: every piece scaled to PANEL px tall (roof pieces to PANEL/2), shelf packing into rows of max 4096 px
items = []
for kind, ps in groups.items():
    for p in ps:
        if kind == 'roof':   # roof textures: drop the painted border so the tiles meet without frames
            m = int(min(p.shape[:2]) * 0.08); p = p[m:-m, m:-m]
        hh = PANEL * 3 // 4 if kind == 'obj' else PANEL // 2 if kind in ('roof', 'rooftop', 'prop', 'canopy', 'hang') else PANEL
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

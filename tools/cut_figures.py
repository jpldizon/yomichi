#!/usr/bin/env python3
"""Cut figures drawn side by side on a plain white background into separate transparent images.
   python tools/cut_figures.py SHEET.png OUTDIR name1,name2,...   (names left to right)"""
import sys, os, numpy as np, cv2
src, out, names = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
im = cv2.imread(src, cv2.IMREAD_COLOR); h, w = im.shape[:2]
# background: near-white and connected to the border (flood fill keeps white clothing inside the figure)
near = (im.min(axis=2) > 232).astype(np.uint8)
mask = np.zeros((h + 2, w + 2), np.uint8); bg = np.zeros((h, w), np.uint8)
n, lab = cv2.connectedComponents(near, connectivity=4)
border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
for b in border: bg |= (lab == b).astype(np.uint8)
fg = 1 - bg
fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
# soft edge: alpha from distance to white inside a thin band
dist = (255 - im.min(axis=2).astype(np.float32)) / (255 - 232)
alpha = np.where(fg > 0, 1.0, 0.0).astype(np.float32)
edge = cv2.dilate(fg, np.ones((3, 3), np.uint8)) - cv2.erode(fg, np.ones((3, 3), np.uint8))
alpha = np.where(edge > 0, np.clip(dist, 0, 1) * 0.5 + alpha * 0.5, alpha)
# split into figures by empty columns
cols = fg.sum(axis=0) > 2
runs, x = [], 0
while x < w:
    if cols[x]:
        s = x
        while x < w and cols[x]: x += 1
        runs.append((s, x))
    x += 1
runs = [r for r in runs if r[1] - r[0] > w * 0.05]
# merge runs separated by tiny gaps (a brush tip, a sleeve)
merged = []
for r in runs:
    if merged and r[0] - merged[-1][1] < w * 0.02: merged[-1] = (merged[-1][0], r[1])
    else: merged.append(r)
if len(merged) < len(names):
    # figures touch (a sleeve, a shawl fringe): cut at the emptiest column near each expected boundary
    cs = fg.sum(axis=0).astype(float); k = len(names); cuts = []
    for i in range(1, k):
        lo, hi = int(w * (i / k - 0.12)), int(w * (i / k + 0.12)); cuts.append(lo + int(np.argmin(cs[lo:hi])))
    edges = [0] + cuts + [w]; merged = [(edges[i], edges[i + 1]) for i in range(k)]
print('figures found:', len(merged), merged)
os.makedirs(out, exist_ok=True)
rgba = np.dstack([im, (alpha * 255).astype(np.uint8)])
for (a, b), name in zip(merged, names):
    sub = rgba[:, a:b].copy()
    n2, lab2, st, _ = cv2.connectedComponentsWithStats((sub[:, :, 3] > 20).astype(np.uint8), connectivity=8)
    if n2 > 2:
        big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])); keep = np.isin(lab2, [i for i in range(1, n2) if i == big or st[i, cv2.CC_STAT_AREA] > st[big, cv2.CC_STAT_AREA] * 0.02 and abs(st[i, 0] + st[i, 2] / 2 - (b - a) / 2) < (b - a) * 0.35])
        sub[:, :, 3] = np.where(keep, sub[:, :, 3], 0)
    xs = np.where(sub[:, :, 3].max(axis=0) > 10)[0]; sub = sub[:, xs[0]:xs[-1] + 1]
    ys = np.where(sub[:, :, 3].max(axis=1) > 10)[0]
    sub = sub[max(0, ys[0] - 4): ys[-1] + 5]
    pad = 6; sub = cv2.copyMakeBorder(sub, 0, 0, pad, pad, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
    scale = min(1.0, 900 / sub.shape[0]); sub = cv2.resize(sub, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(out, name + '.webp'), sub, [cv2.IMWRITE_WEBP_QUALITY, 90]); print(name, sub.shape)

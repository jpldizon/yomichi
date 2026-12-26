#!/usr/bin/env python3
"""Get a repainted sheet ready for build_kit.py: a clean white line between pieces that nearly touch, and no pure white
inside a piece (build_kit would cut it out as a hole).   python3 tools/prep_sheet.py sheet.png 4,4"""
import sys, cv2, numpy as np
p, n = sys.argv[1], [int(v) for v in sys.argv[2].split(',')]; im = cv2.imread(p); H, W = im.shape[:2]; ink = im.min(2) < 225
prof = ink.sum(1); ys = [0] + [int(H * i / len(n) - H * .1) + int(np.argmin(prof[int(H * i / len(n) - H * .1):int(H * i / len(n) + H * .1)])) for i in range(1, len(n))] + [H]
for (a, b), k in zip(zip(ys, ys[1:]), n):
    col = np.convolve(ink[a:b].sum(0), np.ones(5) / 5, 'same'); xs = np.flatnonzero(col > 2); x0, x1 = xs[0], xs[-1]
    for i in range(1, k):
        m = x0 + (x1 - x0) * i // k; r = int((x1 - x0) / k * .16); c = m - r + int(np.argmin(col[m - r:m + r])); im[a:b, c - 3:c + 4] = 255; print(a, i, c, round(float(col[c]), 1))
w = (im.min(2) > 228).astype(np.uint8); _, lab = cv2.connectedComponents(w, connectivity=4); edge = set(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]) - {0}
v = im.min(2); inside = np.zeros(w.shape, bool)
for j in range(1, lab.max() + 1):                    # paper seen through a loop of pipe stays open; a glint on glass is filled
    m = lab == j
    if j not in edge and (m.sum() < 60 or np.median(v[m]) < 250): inside |= m 
im[inside] = np.minimum(im[inside], 226); cv2.imwrite(p, im)

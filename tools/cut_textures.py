#!/usr/bin/env python3
"""Cut a grid of painted texture tiles (white gaps between) into seamless 512 px webp textures.
  python tools/cut_textures.py SHEET.png name1 name2 ...   (row by row; writes public/art/world/<name>.webp)"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]); names = sys.argv[2:]; h, w = im.shape[:2]
fg = im.min(axis=2) < 236
def runs(mask, minlen, mingap):
    out = []; i = 0; n = len(mask)
    while i < n:
        if mask[i]:
            j = i
            while j < n and mask[j]: j += 1
            if out and i - out[-1][1] < mingap: out[-1][1] = j
            else: out.append([i, j])
            i = j
        else: i += 1
    return [r for r in out if r[1] - r[0] >= minlen]
k = 0
for y0, y1 in runs(fg.sum(axis=1) > w * 0.2, h * 0.15, 4):
    for x0, x1 in runs(fg[y0:y1].sum(axis=0) > (y1 - y0) * 0.2, w * 0.1, 4):
        if k >= len(names): break
        t = im[y0 + 4:y1 - 4, x0 + 4:x1 - 4]; s = min(t.shape[:2])
        cy, cx = (t.shape[0] - s) // 2, (t.shape[1] - s) // 2; t = t[cy:cy + s, cx:cx + s]   # square crop from the middle
        t = cv2.resize(t, (512, 512), interpolation=cv2.INTER_AREA)
        # seamless: cross-fade the borders with a half-offset copy
        sh = np.roll(np.roll(t, 256, 0), 256, 1).astype(np.float32)
        yy, xx = np.mgrid[0:512, 0:512]; d = np.minimum(np.minimum(xx, 511 - xx), np.minimum(yy, 511 - yy)).astype(np.float32)
        wgt = np.clip(d / 56.0, 0, 1)[..., None]
        cv2.imwrite(f'public/art/world/{names[k]}.webp', (t.astype(np.float32) * wgt + sh * (1 - wgt)).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88]); k += 1
print(k, 'textures')

"""Cut the Warlords sheets into one atlas per army (public/art/war/<seat>.webp + atlas.json).
Blue in the art (base, cloth, castle roofs, flags) becomes the army's colour; seat 4 is unowned (grey) land."""
import json, sys
import numpy as np, cv2
SRC, OUT = 'tools/data/art3', 'public/art/war'
KINDS = ['ashi', 'ninja', 'ronin', 'yumi', 'yoroi', 'zutsu']

def cut(path, names, holes=lambda n: True):
    im = cv2.imread(path); H, W = im.shape[:2]
    near = (im.min(2) >= 244).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(near, connectivity=4)
    edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}
    bg = np.isin(lab, list(edge))
    fg = (~bg).astype(np.uint8)
    n2, l2, s2, c2 = cv2.connectedComponentsWithStats(fg, connectivity=8)
    big = [i for i in range(1, n2) if s2[i][4] > 9000]
    assert len(big) == len(names), (path, len(big))
    rows = sorted(big, key=lambda i: c2[i][1]); half = len(names) // 2
    order = sorted(rows[:half], key=lambda i: c2[i][0]) + sorted(rows[half:], key=lambda i: c2[i][0])
    out = {}
    for name, i in zip(names, order):
        m = l2 == i
        if holes(name):               # white seen through a bow or between limbs
            for j in range(1, n):
                if j not in edge and st[j][4] > 90:
                    q = lab == j
                    if im[q].min(1).mean() > 247 and l2[q][0] == i: m &= ~q
        x, y, w, h = cv2.boundingRect(m.astype(np.uint8))
        x -= 3; y -= 3; w += 6; h += 6; x = max(x, 0); y = max(y, 0)
        a = m[y:y+h, x:x+w].astype(np.uint8) * 255
        rgb = im[y:y+h, x:x+w].copy()
        # the rim is mixed with white: pull its colour from just inside, soften the edge
        core = cv2.erode(a, np.ones((3, 3), np.uint8), iterations=2)
        rim = ((a > 0) & (core == 0) | (a == 0)).astype(np.uint8)
        light = rim & (rgb.min(2) > 120)
        rgb = cv2.inpaint(rgb, (light * 255).astype(np.uint8), 3, cv2.INPAINT_TELEA)
        a = cv2.GaussianBlur(cv2.erode(a, np.ones((3, 3), np.uint8)), (0, 0), 0.8)
        out[name] = np.dstack([rgb, a])
    return out

INK = {0: (214, 108, 52), 1: (52, 48, 205), 2: (190, 62, 138), 3: (40, 160, 232), 4: (150, 150, 146)}      # BGR at full brightness of the base

def soft(m, k=0.9): return cv2.GaussianBlur(m.astype(np.float32), (0, 0), k)[..., None]

def army(s, name, seat):
    if name.startswith('rock'): return s
    rgb = s[..., :3].astype(np.float32); hsv = cv2.cvtColor(s[..., :3], cv2.COLOR_BGR2HSV).astype(np.float32); h, sa, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    blue = (h > 98) & (h < 128) & (sa > 55) & (v > 34)
    ref = np.interp(sa, [80, 150], [125., 190.])             # bases and flags are vivid; cloth and armour are darker
    if name == 'taisho': ref[int(len(ref) * .72):] = 170.
    if name.startswith('town'):
        b, r = rgb[..., 0], rgb[..., 2]
        roof = ((b >= r - (26 if name == 'town1' else 9)) & (sa < 78) & (v > 44) & (v < 175)).astype(np.uint8)
        roof = cv2.morphologyEx(cv2.medianBlur(roof, 5), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
        if name == 'town1': roof[int(roof.shape[0] * .5):, int(roof.shape[1] * .84):] = False       # the garden stone
        n, lab, st, _ = cv2.connectedComponentsWithStats(roof.astype(np.uint8)); roof = np.isin(lab, [i for i in range(1, n) if st[i][4] > 260])
        if seat != 4: blue = blue | roof; ref = np.where(roof, 125., ref)
    if seat == 0 and not name.startswith('town') and name != 'taisho': return s
    col = np.array(INK[seat], np.float32); lum = (v / ref)[..., None]
    new = col * np.minimum(lum, 1) + np.maximum(lum - 1, 0) * 110
    m = soft(blue); out = rgb * (1 - m) + new * m
    return np.dstack([out.clip(0, 255).astype(np.uint8), s[..., 3]])

def base(s):
    """Centre and width of the diamond base: widest part of the bottom, and the lowest point."""
    a = s[..., 3] > 128; ys, xs = np.nonzero(a); bot = ys.max(); band = a[int(bot - (bot - ys.min()) * .22):bot + 1]
    c = np.nonzero(band.any(0))[0]; return (c[0] + c[-1]) / 2, c[-1] - c[0], bot

P = cut(f'{SRC}/v3_warlords_pieces.png', KINDS + [k + '_pro' for k in KINDS])
Q = cut(f'{SRC}/v3_warlords_places.png', ['taisho', 'castle', 'town1', 'town2', 'rock1', 'rock2'], lambda n: n in ('taisho', 'town2'))
S = {**P, **Q}
# sizes: a piece's base ends up 124 px wide, a place 190 px (twice what a phone shows)
scaled, meta = {}, {}
for k, s in S.items():
    cx, w, bot = base(s); f = (190 if k in ('castle', 'town1', 'town2', 'rock1', 'rock2') else 124) / w
    pm = s.astype(np.float32); pm[..., :3] *= pm[..., 3:] / 255
    pm = cv2.resize(pm, None, fx=f, fy=f, interpolation=cv2.INTER_AREA); al = np.maximum(pm[..., 3:], 1)
    pm[..., :3] = pm[..., :3] * 255 / al; scaled[k] = pm.clip(0, 255).astype(np.uint8)
    meta[k] = (cx * f, w * f, bot * f)
x = y = rowh = 0; AW = 1000; at = {}
for k, s in scaled.items():
    h, w = s.shape[:2]
    if x + w > AW: x = 0; y += rowh + 2; rowh = 0
    at[k] = (x, y, w, h); x += w + 2; rowh = max(rowh, h)
AH = y + rowh
import os; os.makedirs(OUT, exist_ok=True)
for seat in range(5):
    sheet = np.zeros((AH, AW, 4), np.uint8)
    for k, s in scaled.items():
        x, y, w, h = at[k]; sheet[y:y+h, x:x+w] = army(s, k, seat)
    cv2.imwrite(f'{OUT}/{seat}.webp', sheet, [cv2.IMWRITE_WEBP_QUALITY, 88])
json.dump({k: [*at[k], round(meta[k][0], 1), round(meta[k][1], 1), round(meta[k][2], 1)] for k in at}, open('src/minigames/warlordsAtlas.json', 'w'))
t = cv2.imread(f'{SRC}/v3_warlords_table.png'); cv2.imwrite(f'{OUT}/table.webp', t, [cv2.IMWRITE_WEBP_QUALITY, 82])

"""The station entrance (mirrored so its stairs open toward the street, station name on its sign) and the town's boss in
three poses. Run: python3 tools/cut_town_extras.py"""
import cv2, os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
A = 'tools/data/art3'
def first(*fs): return next(f for f in fs if os.path.exists(f))
def cut(c, holes=0):
    """White background off, edges cleaned of the white fringe. holes: also clear enclosed white areas this big or more."""
    near = (c.min(2) >= 243).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(near, connectivity=4)
    edge = set(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}; bg = np.isin(lab, [j for j in edge if near[lab == j].all()])
    flat = (c.min(2) >= 205) & (c.max(2).astype(int) - c.min(2) < 16)
    for _ in range(4): bg |= flat & (cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
    if holes:
        for j in range(1, n):
            if j not in edge and st[j][4] >= holes and c[lab == j].min(1).mean() > 246: bg |= lab == j
    a = (~bg).astype(np.uint8) * 255; inner = cv2.erode(a, np.ones((3, 3), np.uint8)); pale = ((inner == 0) & (c.min(2) > 110)).astype(np.uint8) * 255
    return cv2.inpaint(c, pale, 3, cv2.INPAINT_TELEA), cv2.GaussianBlur(inner, (0, 0), 0.7)
def crop(c, a): x, y, w, h = cv2.boundingRect((a > 8).astype(np.uint8)); return np.dstack([c, a])[y:y+h, x:x+w], (x, y)

# ---- station: outlines measured in a 1024-wide grid
im = cv2.imread(first(f'{A}/v3_station.png', '/tmp/concepts/station.jpg')); s = im.shape[1] / 1024; im = cv2.flip(im, 1); W = im.shape[1]
font = ImageFont.truetype(sys.argv[1], 200); t = Image.new('L', (260, 4 * 215 + 40), 0); d = ImageDraw.Draw(t)
for i, ch in enumerate('なんば駅'): d.text((130, 20 + i * 215 + 100), ch, font=font, fill=255, anchor='mm')
t = np.array(t); q = np.float32([(1024-797, 203), (1024-754, 189), (1024-754, 335), (1024-797, 349)]) * s
M = cv2.getPerspectiveTransform(np.float32([(0, 0), (260, 0), (260, t.shape[0]), (0, t.shape[0])]), q); m = cv2.warpPerspective(t, M, (W, im.shape[0]), flags=cv2.INTER_AREA)[..., None] / 255.
im = (im * (1 - m) + np.array([255, 250, 240]) * m).astype(np.uint8)
c, a = cut(im); out, (x, y) = crop(c, a); k = 520 / out.shape[1]; o = cv2.resize(out, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
cv2.imwrite('public/art/world/station.webp', o, [cv2.IMWRITE_WEBP_QUALITY, 90])
print('station front corner', round(((1024-480)*s - x) / out.shape[1], 4), round((664*s - y) / out.shape[0], 4), 'metres per width', round(out.shape[1] / s / 285 * 3, 2))
# ---- boss
im = cv2.imread(first(f'{A}/v3_boss.png', '/tmp/concepts/boss.jpg')); s = im.shape[1] / 1024
CX = {'idle': (0, 249, 115, 282), 'charge': (249, 598, 405, 307), 'lunge': (580, 1024, 780, 327)}      # box, then the middle of the lantern
for n, (x0, x1, mx, my) in CX.items():
    c = im[:, int(x0*s):int(x1*s)]; c, a = cut(cv2.copyMakeBorder(c, 6, 6, 6, 6, cv2.BORDER_CONSTANT, value=(255, 255, 255)), 8 * s * s)
    k, lab, st, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8)); a[np.isin(lab, [j for j in range(1, k) if st[j][4] < 30 * s * s or (j != 1 + int(np.argmax(st[1:, 4])) and n != 'idle' and (st[j][0] < 14 or st[j][0] + st[j][2] > a.shape[1] - 14))])] = 0
    w, h = int(490 * s), int(780 * s); M = np.float32([[1, 0, w * .5 - (mx - x0) * s - 6], [0, 1, h * .55 - my * s - 6]])     # every pose on the same canvas, lantern at (0.5, 0.55)
    out = cv2.warpAffine(np.dstack([c, a]), M, (w, h)); cv2.imwrite(f'public/art/enemy/ooji-{n}.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 92])

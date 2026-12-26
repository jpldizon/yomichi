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

# ---- stations: outlines measured in a 1024-wide grid; each town's own name on the sign
font = ImageFont.truetype(sys.argv[1], 200)
for town, name in {'dotonbori': 'なんば駅', 'shinsekai': '動物園前駅', 'nakasu': '中洲川端駅'}.items():
    im = cv2.imread(first(f'{A}/v3_station.png', '/tmp/concepts/station.jpg')); s = im.shape[1] / 1024; im = cv2.flip(im, 1); W = im.shape[1]
    t = Image.new('L', (260, len(name) * 215 + 40), 0); d = ImageDraw.Draw(t)
    for i, ch in enumerate(name): d.text((130, 20 + i * 215 + 100), ch, font=font, fill=255, anchor='mm')
    t = np.array(t); q = np.float32([(1024-797, 203), (1024-754, 189), (1024-754, 335), (1024-797, 349)]) * s
    M = cv2.getPerspectiveTransform(np.float32([(0, 0), (260, 0), (260, t.shape[0]), (0, t.shape[0])]), q); m = cv2.warpPerspective(t, M, (W, im.shape[0]), flags=cv2.INTER_AREA)[..., None] / 255.
    im = (im * (1 - m) + np.array([255, 250, 240]) * m).astype(np.uint8)
    c, a = cut(im); out, (x, y) = crop(c, a); k = 520 / out.shape[1]; o = cv2.resize(out, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'public/art/world/station-{town}.webp', o, [cv2.IMWRITE_WEBP_QUALITY, 90])
    print('station front corner', round(((1024-480)*s - x) / out.shape[1], 4), round((664*s - y) / out.shape[0], 4), 'metres per width', round(out.shape[1] / s / 285 * 3, 2))
# ---- Tsūtenkaku: the two far legs on their own picture, so you can walk in between
im = cv2.imread('tools/data/kits/v5_shin_tower.png'); c, a = cut(im, 40)
pap = ((im.min(2) > 205) & (im.max(2).astype(int) - im.min(2) < 16)).astype(np.uint8); a[cv2.dilate(pap, np.ones((3, 3), np.uint8)) > 0] = 0      # paper between the railings and girders
back = np.zeros(a.shape, np.uint8); Q = [(414, 1240), (440, 1240), (440, 1440), (378, 1452), (368, 1402), (366, 1372), (372, 1322), (386, 1284)]
for q in (Q, [(1023 - x, y) for x, y in Q]): cv2.fillPoly(back, [np.int32(q)], 1)
x, y, w, h = cv2.boundingRect((a > 8).astype(np.uint8))
for n, m in (('', a * (1 - back)), ('-back', a * back)): cv2.imwrite(f'public/art/world/tower{n}.webp', np.dstack([c, m])[y:y+h, x:x+w], [cv2.IMWRITE_WEBP_QUALITY, 92])
print('tower origin', round((511.5 - x) / w, 4), round((1479 - y) / h, 4))
# ---- boss
im = cv2.imread(first(f'{A}/v3_boss.png', '/tmp/concepts/boss.jpg')); s = im.shape[1] / 1024
CX = {'idle': (0, 249, 115, 282), 'charge': (249, 598, 405, 307), 'lunge': (580, 1024, 780, 327)}      # box, then the middle of the lantern
for n, (x0, x1, mx, my) in CX.items():
    c = im[:, int(x0*s):int(x1*s)]; c, a = cut(cv2.copyMakeBorder(c, 6, 6, 6, 6, cv2.BORDER_CONSTANT, value=(255, 255, 255)), 8 * s * s)
    k, lab, st, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8)); a[np.isin(lab, [j for j in range(1, k) if st[j][4] < 30 * s * s or (j != 1 + int(np.argmax(st[1:, 4])) and n != 'idle' and (st[j][0] < 14 or st[j][0] + st[j][2] > a.shape[1] - 14))])] = 0
    w, h = int(490 * s), int(780 * s); M = np.float32([[1, 0, w * .5 - (mx - x0) * s - 6], [0, 1, h * .55 - my * s - 6]])     # every pose on the same canvas, lantern at (0.5, 0.55)
    out = cv2.warpAffine(np.dstack([c, a]), M, (w, h)); cv2.imwrite(f'public/art/enemy/ooji-{n}.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 92])

# ---- the lane gate (Shinsekai): the arch and posts only; what was painted inside is cut away, so the real lane shows through
from PIL import Image, ImageDraw, ImageFont
im = cv2.imread('tools/data/kits/v5_shin_street.png')[530:995, 700:1100]; bg = im.min(2) > 243
_, lab = cv2.connectedComponents(bg.astype(np.uint8), connectivity=4); edge = set(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]) - {0}
al = np.where(np.isin(lab, list(edge)), 0, 255).astype(np.uint8); al = cv2.erode(al, np.ones((3, 3), np.uint8)); al = cv2.GaussianBlur(al, (3, 3), 0)
al[194:350, 64:342] = 0; al[340:, 79:328] = 0
ys, xs = np.where(al > 40); box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
g = Image.fromarray(np.dstack([im[:, :, ::-1], al])); d = ImageDraw.Draw(g); f = ImageFont.truetype(sys.argv[1].replace('Sans', 'Serif') if len(sys.argv) > 1 else '', 18)
d.text((201, 108), 'ジャンジャン横丁', font=f, fill=(163, 39, 29, 255), anchor='mm'); g.crop(box).save('public/art/world/gate-shinsekai.webp', quality=94); print('gate', g.crop(box).size)
# ---- and Nakasu's: the arcade gate, with the arcade's name on its arch
im = cv2.imread('tools/data/kits/v5_fuk_street.png')[474:1024, 400:820]; bg = im.min(2) > 238
_, lab = cv2.connectedComponents(bg.astype(np.uint8), connectivity=4); edge = set(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]) - {0}
al = np.where(np.isin(lab, list(edge)), 0, 255).astype(np.uint8); k, l2, st, _ = cv2.connectedComponentsWithStats(al); al[l2 != 1 + int(np.argmax(st[1:, 4]))] = 0; al = cv2.GaussianBlur(cv2.erode(al, np.ones((3, 3), np.uint8)), (3, 3), 0)
ys, xs = np.where(al > 40); box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1); g = Image.fromarray(np.dstack([im[:, :, ::-1], al])).crop(box); a = np.array(g); hole = np.full(a.shape[:2], 255, np.uint8)
cv2.fillPoly(hole, [np.int32([(53, 510), (53, 424), (46, 420), (46, 182), (52, 173), (80, 166), (90, 158), (120, 139), (160, 125), (190, 121), (220, 125), (260, 139), (292, 158), (302, 167), (330, 177), (336, 184), (334, 420), (327, 426), (327, 510)])], 0, cv2.LINE_AA); a[..., 3] = np.minimum(a[..., 3], hole); g = Image.fromarray(a)
d = ImageDraw.Draw(g); f = ImageFont.truetype(sys.argv[1].replace('Sans', 'Serif') if len(sys.argv) > 1 else '', 27)
d.rounded_rectangle((93, 68, 287, 106), 5, fill=(46, 30, 32, 255)); d.rounded_rectangle((97, 72, 283, 102), 3, fill=(226, 205, 168, 255)); d.text((190, 86), '川端通商店街', font=f, fill=(120, 34, 30, 255), anchor='mm'); g.save('public/art/world/gate-nakasu.webp', quality=94); print('nakasu gate', g.size)

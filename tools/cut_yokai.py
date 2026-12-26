"""Spirits (three poses on one sheet: idle, charge, lunge) and town shrine teachers -> public/art. Whoever is cut here is in the game
(src/content/yokaiArt.json). Run: python3 tools/cut_yokai.py"""
import cv2, json, os, numpy as np
A = 'tools/data/art3'
def cut(im):
    """Alpha for a figure on flat white: white that touches the edge, plus flat white shut in by the figure (between limbs, tails, hair)."""
    near = (im.min(2) >= 246).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(near, connectivity=4); edge = set(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]) - {0}; bg = np.isin(lab, list(edge)); glow = np.zeros(bg.shape, bool)
    for j in range(1, n):
        if j in edge or st[j][4] <= 14 or im[lab == j].min(1).mean() <= 248.5: continue
        x, y, w, h = st[j][:4]; q = lab[max(0, y-5):y+h+5, max(0, x-5):x+w+5] == j; r = (cv2.dilate(q.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & ~q
        if np.median(im[max(0, y-5):y+h+5, max(0, x-5):x+w+5][r].min(1)) > 165: glow |= lab == j      # the white heart of a flame or a flash of light, not a gap
        else: bg |= lab == j
    flat = (im.min(2) >= 214) & (im.max(2).astype(int) - im.min(2) < 12)
    for _ in range(6): bg |= flat & ~glow & (cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
    a = (~bg).astype(np.uint8) * 255; inner = cv2.erode(a, np.ones((3, 3), np.uint8)); pale = ((inner == 0) & (im.min(2) > 110)).astype(np.uint8) * 255
    return cv2.inpaint(im, pale, 3, cv2.INPAINT_TELEA), cv2.GaussianBlur(inner, (0, 0), .7)
SPLIT = {'kamaitachi': (.303, .54)}      # where one pose's loose wind ends and the next begins, when nearest-body guesses wrong
def poses(name):
    im = cv2.imread(f'{A}/v5_{name}.png'); c, a = cut(im); n, lab, st, cen = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8))
    big = sorted(sorted(range(1, n), key=lambda j: -st[j][4])[:3], key=lambda j: cen[j][0]); assert min(st[j][4] for j in big) > 25000, (name, [st[j][4] for j in big])
    own = np.zeros(n, int) - 1
    dist = [cv2.distanceTransform((lab != j).astype(np.uint8), cv2.DIST_L2, 5) for j in big]
    for j in range(1, n):          # sparks, petals and drops belong to the nearest body
        if st[j][4] >= 12: own[j] = big.index(j) if j in big else int(np.searchsorted(SPLIT[name], cen[j][0] / im.shape[1])) if name in SPLIT else int(np.argmin([d[lab == j].min() for d in dist]))
    who = own[lab]; feet = [st[j][1] + st[j][3] for j in big]; H = max(st[j][3] for j in big)
    boxes = []
    for k in range(3): ys, xs = np.nonzero(who == k); boxes.append((xs.min(), ys.min(), xs.max(), ys.max()))
    mid = [st[j][0] + st[j][2] / 2 for j in big]; W = int(2 * max(max(m - b[0], b[2] - m) for m, b in zip(mid, boxes))) + 12
    top, bot = min(b[1] for b in boxes), max(b[3] for b in boxes); h = bot - top + 12      # one canvas, one scale, the same ground
    for k, p in enumerate(('idle', 'charge', 'lunge')):
        M = np.float32([[1, 0, W / 2 - mid[k]], [0, 1, 6 - top]]); al = np.where(who == k, a, 0).astype(np.uint8)
        cv2.imwrite(f'public/art/enemy/{name}-{p}.webp', cv2.warpAffine(np.dstack([c, al]), M, (W, h)), [cv2.IMWRITE_WEBP_QUALITY, 92])
    print(name, 'canvas', W, h, 'body', H)
drawn = ['abura']
for n in ('nue', 'dodomeki', 'kappa', 'kamaitachi', 'tanuki', 'nekomata', 'ningyo', 'nurikabe', 'yamawaro'):
    if os.path.exists(f'{A}/v5_{n}.png'): poses(n); drawn.append(n)
for n in ('tsuji',):
    if os.path.exists(f'{A}/v5_{n}.png'):
        c, a = cut(cv2.imread(f'{A}/v5_{n}.png')); x, y, w, h = cv2.boundingRect((a > 8).astype(np.uint8)); o = np.dstack([c, a])[y:y+h, x:x+w]; k = 1100 / h
        cv2.imwrite(f'public/art/npc/keeper-{n}.webp', cv2.resize(o, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 92]); drawn.append(f'art/npc/keeper-{n}.webp')
json.dump(drawn, open('src/content/yokaiArt.json', 'w')); print(drawn)

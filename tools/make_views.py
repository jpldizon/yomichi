"""What goes past the Shinkansen's windows: strips that repeat sideways, brushed in the game's dusky colours. Run: python3 tools/make_views.py"""
import cv2, numpy as np, os
O = 'public/art/rail'; W = 2048; H = 220; rng = np.random.default_rng(8)
def noise(w, h, sx, sy, seed):                       # soft brush mottling that joins at the edges
    r = np.random.default_rng(seed).random((h, w)).astype(np.float32); r = np.hstack([r, r, r]); r = cv2.GaussianBlur(r, (0, 0), sigmaX=sx, sigmaY=sy)[:, w:2*w]; return (r - r.mean()) / (r.std() + 1e-6)
def ridge(base, amps, seed):                         # a skyline that joins at the edges
    r = np.random.default_rng(seed); x = np.arange(W) / W * 2 * np.pi; y = np.zeros(W)
    for k, a in amps: y += a * np.sin(k * x + r.random() * 6.28)
    return base + y
def shade(col, seed, s=(26, 3), amt=9): n = noise(W, H, *s, seed)[..., None] * amt + noise(W, H, 5, 1.4, seed + 50)[..., None] * amt * .45; return np.array(col[::-1], np.float32) + n
def grad(a, b): t = np.linspace(0, 1, H)[:, None, None]; return np.array(a[::-1], np.float32) * (1 - t) + np.array(b[::-1], np.float32) * t
def save(n, rgb, a=None): rgb = np.clip(rgb, 0, 255).astype(np.uint8); im = rgb if a is None else np.dstack([rgb, np.clip(a, 0, 255).astype(np.uint8)]); cv2.imwrite(f'{O}/view-{n}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 88])
Y = np.arange(H)[:, None]
def below(y): return np.clip((Y - y[None]) * 255 + 128, 0, 255)
def lamp(im, a, x, y, col, r, glow):                  # a small light with its halo, wrapped round the edge
    for d in (-W, 0, W):
        if -40 < x + d < W + 40:
            cv2.circle(im, (int(x + d), int(y)), r, col[::-1], -1, cv2.LINE_AA)
            if a is not None: cv2.circle(a, (int(x + d), int(y)), r, 255, -1, cv2.LINE_AA)
# sky
sky = np.repeat(grad((44, 42, 74), (214, 128, 92)), W, 1); c = noise(W, H, 90, 5, 1); c2 = noise(W, H, 40, 2.5, 2); m = np.clip((c + c2 * .6 - .5) * .8, 0, 1)[..., None] * (1 - np.linspace(0, .5, H)[:, None, None]); sky = sky * (1 - m * .6) + np.array((112, 84, 116), np.float32) * m * .6 + noise(W, H, 14, 2, 3)[..., None] * 3; save('sky', sky)
# far mountains, then near hills with trees
y = ridge(92, [(2, 16), (3, 11), (7, 7), (13, 4), (29, 2)], 11); far = shade((78, 66, 98), 4) + np.clip((Y - 90) / 90, 0, 1)[..., None] * 26; save('far', far, below(y))
y = ridge(136, [(1, 10), (4, 13), (9, 6), (23, 3), (61, 2), (140, 1.6)], 12); hill = shade((46, 47, 58), 5, (10, 5), 8); hill += (np.clip(1 - (Y - y[None]) / 7, 0, 1) * (Y > y[None]))[..., None] * np.array((34, 48, 70)); save('hills', hill, below(y))
def town(name, seed, tall):
    r = np.random.default_rng(seed); im = shade((36, 32, 44), seed, (12, 4), 5); a = np.zeros((H, W), np.uint8); im = np.ascontiguousarray(im); a[186:] = 255; x = 0; lights = []
    while x < W - 20:
        w = int(r.integers(22, 60) if tall else r.integers(34, 70)); h = int(r.integers(30, 108) if tall and r.random() < .6 else r.integers(20, 42)); w = min(w, W - x); t = 190 - h; col = np.array([(58, 50, 60), (70, 56, 58), (50, 48, 64), (76, 62, 60)][r.integers(4)][::-1]) * r.uniform(.72, 1.0)
        cv2.rectangle(im, (x, t), (x + w - 2, 200), tuple(float(v) for v in col), -1); cv2.rectangle(a, (x, t), (x + w - 2, 200), 255, -1)
        cv2.rectangle(im, (x + w - 2 - max(3, w // 6), t), (x + w - 2, 200), tuple(float(v * .72) for v in col), -1)
        if h < 46 and r.random() < .75:                 # tiled roofs
            p = np.array([[x - 5, t + 1], [x + w * .22, t - 13], [x + w * .78, t - 13], [x + w + 3, t + 1]], np.int32); cv2.fillPoly(im, [p], (54., 42., 40.), cv2.LINE_AA); cv2.fillPoly(a, [p], 255, cv2.LINE_AA); cv2.line(im, tuple(int(v) for v in p[1]), tuple(int(v) for v in p[2]), (92., 78., 80.), 2, cv2.LINE_AA)
        for yy in range(t + 7, 186, 11):
            for xx in range(x + 6, x + w - 9, 10):
                if r.random() < (.36 if tall else .3): cv2.rectangle(im, (xx, yy), (xx + 4, yy + 5), tuple(float(v) for v in ((110, 190, 250) if r.random() < .8 else (190, 200, 210))), -1)
        if tall and h > 70 and r.random() < .5: cv2.circle(im, (x + w // 2, t - 1), 2, (60., 60., 230.), -1); cv2.circle(a, (x + w // 2, t - 1), 2, 255, -1)
        x += w + int(r.integers(0, 9 if tall else 26))
    im += noise(W, H, 6, 2, seed + 9)[..., None] * 4; im = im * .86 + np.array((62, 52, 66), np.float32) * .14; g = cv2.GaussianBlur(np.clip(im - 150, 0, 255), (0, 0), 5) * 1.1; save(name, im + g, a)
town('town', 21, False); town('city', 22, True)
# rice fields and a road, close by
f = shade((52, 52, 50), 31, (40, 2), 7); y = np.full(W, 176.) + 2 * np.sin(np.arange(W) / W * 2 * np.pi * 5)
for k in range(14): x = int(k * W / 14 + rng.integers(0, 60)); w = int(rng.integers(50, 110)); f[184 + k % 3 * 9:190 + k % 3 * 9, x:x + w] = f[184 + k % 3 * 9:190 + k % 3 * 9, x:x + w] * .4 + np.array((104, 120, 176)) * .6
save('fields', cv2.GaussianBlur(f, (0, 0), sigmaX=2.2, sigmaY=.6), below(y))
# the Inland Sea with its islands
s = np.repeat(grad((90, 70, 96), (44, 52, 78)), W, 1); s += noise(W, H, 24, .9, 41)[..., None] * 8; gl = np.clip(noise(W, H, 12, .8, 42) - 1.1, 0, 1)[..., None] * np.clip(1 - np.abs(Y - 142) / 34, 0, 1)[..., None]; s += gl * np.array((70, 110, 170)); isl = ridge(150, [(2, 26), (3, 22), (5, 12), (17, 3)], 43); on = (Y > isl[None]) & (Y < 137); s[on] = shade((56, 50, 72), 44)[on]; save('sea', s, np.where((Y >= 130) | on, 255, 0) * np.ones((1, W)))
# a tunnel wall: concrete streaks and lamps
t = shade((27, 23, 27), 51, (120, 2.2), 6)
for k in range(8): cv2.line(t, (int(k * W / 8 + 60), 74), (int(k * W / 8 + 150), 74), (120., 190., 246.), 5, cv2.LINE_AA)
for yy in (118, 128, 171): t[yy:yy + 3] *= .6
t += cv2.GaussianBlur(np.clip(t - 90, 0, 255), (0, 0), sigmaX=16, sigmaY=7) * 1.2; save('tunnel', t)
# posts and fences right by the track
b = np.zeros((H, W, 3), np.float32) + (30, 24, 26); a = np.zeros((H, W), np.uint8)
for k in range(4): x = int(k * W / 4 + 120); cv2.rectangle(a, (x, 0), (x + 16, H), 235, -1); cv2.rectangle(a, (x - 60, 26), (x + 50, 31), 200, -1)
a[204:] = 255; save('posts', b, cv2.GaussianBlur(a, (0, 0), sigmaX=7, sigmaY=.8))

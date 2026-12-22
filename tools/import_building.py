"""Import a ChatGPT isometric building: measure its base angles, shear it to true 2:1, find the
footprint's front corner and its size in grid squares, and record it in public/art/world/buildings.json.
Usage: python3 tools/import_building.py <image.png> <key> [screen_height_px]
screen_height_px = how tall the whole building should stand on screen at zoom 1 (two-storey shop ≈ 600)."""
import sys, json, os
from PIL import Image
src, key = sys.argv[1], sys.argv[2]
target_h = float(sys.argv[3]) if len(sys.argv) > 3 else 600
T = 64
im = Image.open(src).convert('RGBA')
im = im.crop(im.split()[3].point(lambda p: 255 if p > 20 else 0).getbbox())

def base_profile(img):
    a = img.split()[3].load(); w, h = img.size; low = []
    for x in range(w):
        y = next((y for y in range(h - 1, -1, -1) if a[x, y] > 128), None); low.append(y)
    return low

def fit(xs, ys):
    n = len(xs); mx = sum(xs) / n; my = sum(ys) / n
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)

def measure(img):
    low = base_profile(img); w = img.width
    cx = max(range(w), key=lambda x: low[x] if low[x] is not None else -1)
    span_l = [x for x in range(int(cx - 0.3 * cx), cx - 10) if low[x] is not None]
    span_r = [x for x in range(cx + 10, int(cx + 0.3 * (w - cx))) if low[x] is not None]
    sl = fit(span_l, [low[x] for x in span_l]); sr = -fit(span_r, [low[x] for x in span_r])
    return low, cx, sl, sr

low, cx, sl, sr = measure(im)
p, q = sl + sr, 0.5 * (sl + sr) - sl
W, H = im.size
out = im.transform((int(W * p) + 2, int(H + abs(q) * W) + 4), Image.AFFINE, (1 / p, 0, 0, -q / p, 1, (0 if q >= 0 else abs(q) * W)), resample=Image.BICUBIC)
out = out.crop(out.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox())
low, cx, sl2, sr2 = measure(out)
cy = low[cx]
# walk along each base edge while it stays on the 2:1 line: where it leaves, the wall ends
def edge_end(direction, slope):
    x = cx; miss = 0; last = cx
    while 0 < x < out.width - 1:
        x += direction
        if low[x] is None: break
        exp = cy - abs(x - cx) * 0.5
        if abs(low[x] - exp) < 10: last = x; miss = 0
        else:
            miss += 1
            if miss > 25: break
    return last
xl, xr = edge_end(-1, 0.5), edge_end(1, -0.5)
scale = target_h / out.height
# footprint from the full width either side of the front corner, minus ~8% for eaves and signs
w_sq = cx * 0.92 * scale / (T / 2); d_sq = (out.width - cx) * 0.92 * scale / (T / 2)
os.makedirs('public/art/world', exist_ok=True)
out.save(f'public/art/world/{key}.webp', quality=88)
man_path = 'public/art/world/buildings.json'
man = json.load(open(man_path)) if os.path.exists(man_path) else {}
man[key] = { 'url': f'art/world/{key}.webp', 'w': round(w_sq, 2), 'd': round(d_sq, 2), 'ox': round(cx / out.width, 4), 'oy': round(cy / out.height, 4), 'scale': round(scale, 4) }
json.dump(man, open(man_path, 'w'), indent=1)
print(f'{key}: base slopes {sl:.2f}/{sr:.2f} -> corrected {sl2:.2f}/{sr2:.2f}; footprint {w_sq:.1f} x {d_sq:.1f} squares; scale {scale:.3f}')

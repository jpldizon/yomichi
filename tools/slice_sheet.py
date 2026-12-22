"""Cut a ChatGPT sprite sheet (5 poses in one row: idle, walk1..walk4) into aligned frames.
Usage: python3 tools/slice_sheet.py <sheet.png> <direction>   e.g.  ... sheet.png s
Frames are aligned on the torso centre and the shared feet baseline, on one common canvas,
and written to public/art/hero/ow-<direction>-<pose>.webp."""
import sys
from PIL import Image
src, d = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); W, H = im.size
px = im.split()[3].load()
cols = [any(px[x, y] > 30 for y in range(0, H, 2)) for x in range(W)]
runs, s = [], None
for x, c in enumerate(cols + [False]):
    if c and s is None: s = x
    if not c and s is not None:
        if x - s > 40: runs.append((s, x))
        s = None
assert len(runs) == 5, f'expected 5 poses, found {len(runs)}: {runs}'
frames = []
for x0, x1 in runs:
    f = im.crop((x0, 0, x1, H)); bb = f.split()[3].getbbox(); fa = f.split()[3].load(); sx = n = 0
    for y in range(bb[1], bb[1] + int((bb[3] - bb[1]) * 0.3)):
        for x in range(f.width):
            if fa[x, y] > 128: sx += x; n += 1
    frames.append((f, sx / n, bb))
base = max(b[3] for _, _, b in frames); top = min(b[1] for _, _, b in frames)
half = max(max(cx, f.width - cx) for f, cx, _ in frames)
CW, CH = int(half * 2) + 8, base - top + 8
for (f, cx, bb), name in zip(frames, ['idle', 'walk1', 'walk2', 'walk3', 'walk4']):
    c = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); c.paste(f, (int(CW / 2 - cx), -top + 4), f)
    c.save(f'public/art/hero/ow-{d}-{name}.webp', quality=90)
print(f'{d}: 5 frames, canvas {CW}x{CH}')

"""Cut a sheet of one object in several states (e.g. a tree's seasons) into frames on a common canvas,
aligned on the base of the trunk. Touching neighbours are split at the emptiest column between them.
Usage: python3 tools/slice_states.py <sheet.png> <prefix> <state> [<state> ...]
Writes public/art/world/<prefix>-<state>.webp in left-to-right order."""
import sys
from PIL import Image
src, prefix, names = sys.argv[1], sys.argv[2], sys.argv[3:]
im = Image.open(src).convert('RGBA'); W, H = im.size; a = im.split()[3].load()
cnt = [sum(1 for y in range(0, H, 2) if a[x, y] > 30) for x in range(W)]
xs = [x for x in range(W) if cnt[x]]; x0, x1 = xs[0], xs[-1] + 1
# split points: use the real empty gaps between poses when there are exactly enough of them,
# otherwise fall back to the emptiest column near each evenly spaced boundary (touching neighbours)
n = len(names)
runs, st = [], None
for x in range(x0, x1 + 1):
    filled = x < x1 and cnt[x] > 0
    if filled and st is None: st = x
    if not filled and st is not None:
        if x - st > 25: runs.append((st, x))
        st = None
if len(runs) == n:
    cuts = [runs[0][0]] + [(runs[i][1] + runs[i + 1][0]) // 2 for i in range(n - 1)] + [runs[-1][1]]
else:
    cuts = [x0]
    for i in range(1, n):
        guess = x0 + (x1 - x0) * i // n; win = (x1 - x0) // (n * 4)
        cuts.append(min(range(guess - win, guess + win), key=lambda x: cnt[x]))
    cuts.append(x1)
fr = []
for (c0, c1) in zip(cuts, cuts[1:]):
    f = im.crop((c0, 0, c1, H)); bb = f.split()[3].getbbox(); fa = f.split()[3].load()
    # centre of the feet: opaque columns across the bottom few rows
    row = [x for x in range(f.width) if any(fa[x, y] > 128 for y in range(bb[3] - 40, bb[3] - 5))]
    fr.append((f, (min(row) + max(row)) / 2, bb))
top = min(b[1] for _, _, b in fr); base = max(b[3] for _, _, b in fr); half = max(max(c, f.width - c) for f, c, _ in fr)
CW, CH = int(half * 2) + 8, base - top + 8
for (f, c, bb), name in zip(fr, names):
    o = Image.new('RGBA', (CW, CH)); o.paste(f, (int(CW / 2 - c), 4 - top), f)
    o.save(f'public/art/world/{prefix}-{name}.webp', quality=88)
print(f'{prefix}: {n} states, cuts {cuts}, canvas {CW}x{CH}')

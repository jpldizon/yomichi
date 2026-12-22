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
# split points: the emptiest column near each expected boundary
n = len(names); cuts = [x0]
for i in range(1, n):
    guess = x0 + (x1 - x0) * i // n; win = (x1 - x0) // (n * 4)
    cuts.append(min(range(guess - win, guess + win), key=lambda x: cnt[x]))
cuts.append(x1)
fr = []
for (c0, c1) in zip(cuts, cuts[1:]):
    f = im.crop((c0, 0, c1, H)); bb = f.split()[3].getbbox(); fa = f.split()[3].load()
    yb = bb[3] - 25; row = [x for x in range(f.width) if fa[x, yb] > 128]
    fr.append((f, (min(row) + max(row)) / 2, bb))
top = min(b[1] for _, _, b in fr); base = max(b[3] for _, _, b in fr); half = max(max(c, f.width - c) for f, c, _ in fr)
CW, CH = int(half * 2) + 8, base - top + 8
for (f, c, bb), name in zip(fr, names):
    o = Image.new('RGBA', (CW, CH)); o.paste(f, (int(CW / 2 - c), 4 - top), f)
    o.save(f'public/art/world/{prefix}-{name}.webp', quality=88)
print(f'{prefix}: {n} states, cuts {cuts}, canvas {CW}x{CH}')

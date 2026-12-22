"""Cut an NPC sprite sheet: 1 or 2 rows (row 1 southeast-facing, row 2 northeast-facing) of 5 poses
(idle, walk1..walk4). Each row is aligned on torso centre and feet baseline on one common canvas.
Usage: python3 tools/slice_npc.py <sheet.png> <npc-id>
Writes public/art/npc/<id>-se-<pose>.webp (and -ne-) and registers the NPC in public/art/npc/npcs.json."""
import sys, json, os
from PIL import Image
src, nid = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); W, H = im.size; a = im.split()[3].load()
rowsum = [sum(1 for x in range(0, W, 3) if a[x, y] > 30) for y in range(H)]
bands, s = [], None
for y, v in enumerate(rowsum + [0]):
    if v and s is None: s = y
    if not v and s is not None:
        if y - s > 60: bands.append((s, y))
        s = None
assert len(bands) in (1, 2), f'expected 1 or 2 rows, found {bands}'
POSES = ['idle', 'walk1', 'walk2', 'walk3', 'walk4']
for (y0, y1), d in zip(bands, ['se', 'ne']):
    row = im.crop((0, y0, W, y1)); ra = row.split()[3].load(); rh = row.height
    cols = [any(ra[x, y] > 30 for y in range(0, rh, 2)) for x in range(W)]
    runs, s = [], None
    for x, c in enumerate(cols + [False]):
        if c and s is None: s = x
        if not c and s is not None:
            if x - s > 30: runs.append((s, x))
            s = None
    assert len(runs) == 5, f'row {d}: expected 5 poses, found {len(runs)}'
    fr = []
    for x0, x1 in runs:
        f = row.crop((x0, 0, x1, rh)); bb = f.split()[3].getbbox(); fa = f.split()[3].load(); sx = n = 0
        for y in range(bb[1], bb[1] + int((bb[3] - bb[1]) * 0.3)):
            for x in range(f.width):
                if fa[x, y] > 128: sx += x; n += 1
        fr.append((f, sx / n, bb))
    base = max(b[3] for _, _, b in fr); top = min(b[1] for _, _, b in fr)
    half = max(max(cx, f.width - cx) for f, cx, _ in fr)
    CW, CH = int(half * 2) + 8, base - top + 8
    for (f, cx, bb), p in zip(fr, POSES):
        c = Image.new('RGBA', (CW, CH)); c.paste(f, (int(CW / 2 - cx), 4 - top), f)
        c.save(f'public/art/npc/{nid}-{d}-{p}.webp', quality=88)
man_path = 'public/art/npc/npcs.json'
man = json.load(open(man_path)) if os.path.exists(man_path) else {}
man[nid] = { 'dirs': ['se', 'ne'][:len(bands)] }
json.dump(man, open(man_path, 'w'), indent=1)
print(f'{nid}: {len(bands)} direction(s) cut')

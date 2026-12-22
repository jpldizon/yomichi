# Cut the front railing of the painted bridge into its own layer, drawn in front of anyone on the deck.
# Outline hand-traced on the half-size image; deck stone seen between slats is left out.
import numpy as np
from PIL import Image, ImageDraw
src = Image.open('public/art/world/bridge-red.webp').convert('RGBA')
W, H = src.size
P = [(150,268),(168,268),(178,302),(240,272),(300,238),(360,206),(420,177),(480,157),(540,140),(598,122),
     (603,95),(605,40),(637,40),(650,95),(668,170),(668,492),(128,492),(120,420),(125,300)]
poly = Image.new('L', (W, H), 0); ImageDraw.Draw(poly).polygon([(x*2, y*2) for x, y in P], fill=255)
m = np.asarray(poly) > 0
im = np.asarray(src).astype(int); R, G, B = im[..., 0], im[..., 1], im[..., 2]
sat = (np.maximum(np.maximum(R, G), B) - np.minimum(np.minimum(R, G), B))
# bottom bar of the front rail (deck edge): below it is the bridge's front face, keep all
yy, xx = np.mgrid[0:H, 0:W]
x0, y0, x1, y1 = 180*2, 402*2, 612*2, 196*2
below = yy > y0 + (xx - x0) * (y1 - y0) / (x1 - x0)
grey = (sat < 45) & (R + G + B > 150)
keep = m & (below | ~grey)
from scipy import ndimage
lab, n = ndimage.label(keep); sizes = ndimage.sum(keep, lab, range(1, n + 1))
keep = np.isin(lab, 1 + np.where(sizes > 4000)[0])      # drop slivers of the back rail
keep = ndimage.binary_dilation(keep, iterations=1) & (np.asarray(src)[..., 3] > 0) & m
out = np.asarray(src).copy(); out[~keep] = 0
Image.fromarray(out).save('public/art/world/bridge-red-front.webp', quality=90)
prev = Image.new('RGBA', src.size, (40, 120, 200, 255)); prev.alpha_composite(Image.fromarray(out))
prev.resize((W // 2, H // 2)).save('/tmp/front_prev.png')

"""Enlarge a painting with Real-ESRGAN's anime model (weights: github.com/xinntao/Real-ESRGAN, v0.2.2.4). python3 tools/sharpen.py weights.pth in.png out.png WIDTH"""
import sys, cv2, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
class RDB(nn.Module):
    def __init__(s, n=64, g=32):
        super().__init__()
        for i in range(5): setattr(s, f'conv{i+1}', nn.Conv2d(n + g * i, g if i < 4 else n, 3, 1, 1))
    def forward(s, x):
        f = [x]
        for i in range(4): f.append(F.leaky_relu(getattr(s, f'conv{i+1}')(torch.cat(f, 1)), .2))
        return s.conv5(torch.cat(f, 1)) * .2 + x
class RRDB(nn.Module):
    def __init__(s): super().__init__(); s.rdb1, s.rdb2, s.rdb3 = RDB(), RDB(), RDB()
    def forward(s, x): return s.rdb3(s.rdb2(s.rdb1(x))) * .2 + x
class Net(nn.Module):
    def __init__(s):
        super().__init__(); c = lambda a, b: nn.Conv2d(a, b, 3, 1, 1)
        s.conv_first, s.body, s.conv_body, s.conv_up1, s.conv_up2, s.conv_hr, s.conv_last = c(3, 64), nn.Sequential(*[RRDB() for _ in range(6)]), c(64, 64), c(64, 64), c(64, 64), c(64, 64), c(64, 3)
    def forward(s, x):
        f = s.conv_first(x); f = f + s.conv_body(s.body(f)); L = lambda t: F.leaky_relu(t, .2)
        for u in (s.conv_up1, s.conv_up2): f = L(u(F.interpolate(f, scale_factor=2)))
        return s.conv_last(L(s.conv_hr(f)))
w, src, dst, W = sys.argv[1:]; n = Net().eval(); n.load_state_dict(torch.load(w, weights_only=True)['params_ema']); im = cv2.imread(src); H0, W0 = im.shape[:2]; out = np.zeros((H0 * 4, W0 * 4, 3), np.uint8); T, P = 192, 12
with torch.inference_mode():
    for y in range(0, H0, T):
        for x in range(0, W0, T):
            y0, x0, y1, x1 = max(0, y - P), max(0, x - P), min(H0, y + T + P), min(W0, x + T + P); t = im[y0:y1, x0:x1]
            if t.max() - t.min() < 14: r = cv2.resize(t, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)      # empty dark
            else: r = (n(torch.from_numpy(t[:, :, ::-1].copy()).permute(2, 0, 1)[None].float() / 255)[0].clamp(0, 1) * 255).round().byte().permute(1, 2, 0).numpy()[:, :, ::-1]
            h, k = min(T, H0 - y), min(T, W0 - x); a, b = (y - y0) * 4, (x - x0) * 4; out[y*4:(y+h)*4, x*4:(x+k)*4] = r[a:a+h*4, b:b+k*4]
cv2.imwrite(dst, cv2.resize(out, (int(W), round(int(W) * H0 / W0)), interpolation=cv2.INTER_AREA))

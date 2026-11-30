#!/usr/bin/env python3
"""One-off touch-up: shrink the clubhouse's east side window on the title paintings
(the AI image models wouldn't resize it). Rebuilds the siding under the old window
from the board lines around it, then pastes the original window back smaller.

Usage: python3 -I tools/shrink_side_window.py IN.webp OUT.png [scale]
Coordinates are for art/source/title-*.webp (2752x1536)."""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 0.45
im = Image.open(src).convert("RGB")
a = np.asarray(im).astype(float)

# Window frame + flower box (with a small margin), and the siding board lines measured
# on plain siding left (x=2092) and right (x=2272) of it; boards fan out with perspective.
X0, X1, Y0, Y1 = 2106, 2266, 808, 1002
XL, XR = 2092.0, 2272.0
LINES_L = [733 + 50.2 * i for i in range(-2, 8)]
LINES_R = [736 + 45.5 * i for i in range(-2, 8)]
K = 2  # index of the clean board just above the window (between lines K and K+1)

def lines_at(x):
    t = (x - XL) / (XR - XL)
    return [l + (r - l) * t for l, r in zip(LINES_L, LINES_R)]

synth = a.copy()
for x in range(X0, X1):
    ys = lines_at(x)
    s0, s1 = ys[K], ys[K + 1]
    for y in range(Y0, Y1):
        i = max(j for j in range(len(ys) - 1) if ys[j] <= y)
        f = (y - ys[i]) / (ys[i + 1] - ys[i])
        sy = s0 + f * (s1 - s0)
        y0 = int(np.floor(sy)); w = sy - y0
        synth[y, x] = a[y0, x] * (1 - w) + a[y0 + 1, x] * w

# Match brightness: the source board sits higher on the wall, where the light differs.
# Per column, measure the colour offset on plain siding just above and just below the
# patch and blend that correction down the patch.
def siding(px):  # watermelon-pink siding (not frame, glass, box or flowers)
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    return (r - g > 45) & (r > 120)

for x in range(X0, X1):
    top = a[Y0 - 14:Y0 - 2, x]
    bot = a[Y1 + 2:Y1 + 14, x]
    ref_t = np.median(top[siding(top)], axis=0) if siding(top).any() else None
    ref_b = np.median(bot[siding(bot)], axis=0) if siding(bot).any() else ref_t
    col = synth[Y0:Y1, x]
    pat_t = np.median(col[:10][siding(col[:10])], axis=0) if siding(col[:10]).any() else ref_t
    pat_b = np.median(col[-10:][siding(col[-10:])], axis=0) if siding(col[-10:]).any() else pat_t
    if ref_t is None:
        continue
    off_t, off_b = ref_t - pat_t, (ref_b if ref_b is not None else ref_t) - pat_b
    t = np.linspace(0, 1, Y1 - Y0)[:, None]
    synth[Y0:Y1, x] = col + off_t * (1 - t) + off_b * t

# Feather the rebuilt patch into the wall.
mask = np.zeros(a.shape[:2]); mask[Y0:Y1, X0:X1] = 1
mask = np.asarray(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(6))).astype(float)[..., None] / 255
base = a * (1 - mask) + synth * mask

# The original window, cut out by colour (everything that isn't pink siding), pasted back smaller.
crop = a[Y0:Y1, X0:X1]
keep = ~siding(crop)
wm = Image.fromarray((keep * 255).astype("uint8")).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5))
# Keep only the window's own blob (largest connected area) to drop stray specks.
m = np.asarray(wm) > 0
from collections import deque
lab = np.zeros(m.shape, int); best, bestn, n = 0, 0, 0
for sy, sx in zip(*np.where(m)):
    if lab[sy, sx]: continue
    n += 1; q = deque([(sy, sx)]); lab[sy, sx] = n; cnt = 0
    while q:
        y, x = q.popleft(); cnt += 1
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < m.shape[0] and 0 <= xx < m.shape[1] and m[yy, xx] and not lab[yy, xx]:
                lab[yy, xx] = n; q.append((yy, xx))
    if cnt > bestn: best, bestn = n, cnt
wmask = Image.fromarray(((lab == best) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0))
win = Image.fromarray(a[Y0:Y1, X0:X1].astype("uint8"))
w, h = round((X1 - X0) * scale), round((Y1 - Y0) * scale)
win, wmask = win.resize((w, h), Image.LANCZOS), wmask.resize((w, h), Image.LANCZOS)
res = Image.fromarray(base.clip(0, 255).astype("uint8"))
cx, cy = (X0 + X1) // 2, (Y0 + Y1) // 2 - 10
res.paste(win, (cx - w // 2, cy - h // 2), wmask)
res.save(out)
print("wrote", out)

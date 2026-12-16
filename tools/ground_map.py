"""Repaint public/ground.jpg (land colour) from the satellite classes with a palette taken from the aerial
survey: laterite soil, leaf-litter brown-olive under trees, green only where turf is really watered.
Run from the repo root: python3 tools/ground_map.py [folder holding sat17.jpg and sat18.jpg, default data]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data')
d = json.load(open(os.path.join(ROOT, 'public', 'campus.json')))
x0, z0, x1, z1 = d['extent']
s17 = Image.open(os.path.join(SRC, 'sat17.jpg')).convert('RGB')
W, H = s17.size[0] * 2, s17.size[1] * 2
LAT0, LON0 = d['origin']; n = 2 ** 17
tx = int((78.5650 + 180) / 360 * n); ty = int((1 - math.asinh(math.tan(math.radians(17.55))) / math.pi) / 2 * n)
base = s17.resize((W, H), Image.BICUBIC)
t18 = (int((78.5650 + 180) / 360 * 2 * n), int((1 - math.asinh(math.tan(math.radians(17.55))) / math.pi) / 2 * 2 * n))
base.paste(Image.open(os.path.join(SRC, 'sat18.jpg')).convert('RGB'), ((t18[0] - 2 * tx) * 256, (t18[1] - 2 * ty) * 256))
blur = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
a = np.asarray(base.filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32)
br = a.mean(axis=2); green = a[..., 1] - (a[..., 0] + a[..., 2]) / 2; warm = a[..., 0] - a[..., 2]
cl = lambda v: np.clip(v, 0, 1)
canopy = blur(cl((112 - br) / 30) * cl((green - 1) / 6), 5)
turf = blur(cl((green - 15) / 12) * cl((br - 62) / 25), 3)
soil = blur(cl((warm - 26) / 26) * cl((br - 88) / 40) * cl((10 - green) / 8), 4)
rng = np.random.default_rng(3)
noise = lambda k: np.asarray(Image.fromarray((rng.random((H // k + 1, W // k + 1)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
n1, n2, n3 = 0.25 + 0.5 * noise(11), noise(40), noise(160)
P = lambda r, g, b: np.array([r, g, b], np.float32)
col = P(142, 122, 84) * (0.88 + 0.2 * n2[..., None]) + (n3[..., None] - .5) * P(14, 2, -8)                 # dry grass and dust
mix = lambda c, t, w: c * (1 - w[..., None]) + t * w[..., None]
col = mix(col, P(174, 120, 80) * (0.9 + 0.2 * n1[..., None]), cl(soil * 1.25))                                  # laterite
litter = P(104, 88, 58) * (1 - n2[..., None] * .5) + P(92, 94, 56) * (n2[..., None] * .5)
col = mix(col, litter * (0.86 + 0.28 * n1[..., None]), cl(canopy * 1.1) * 0.9)                                   # under trees
col = mix(col, P(104, 120, 62) * (0.9 + 0.2 * n1[..., None]), cl(turf * 1.2) * 0.9)                              # watered turf
# what the survey knows better than the (older) imagery
px = lambda p: ((p[0] - x0) / (x1 - x0) * W, (p[1] - z0) / (z1 - z0) * H)
def region(polys, r=3):
    m = Image.new('L', (W, H), 0); g = ImageDraw.Draw(m)
    for p in polys: g.polygon([px(q) for q in p], fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
plantation = region([[[-75, -450], [-330, -640], [-597, -764], [-900, -1040], [900, -1040], [790, -520], [757, -269], [640, -190], [560, -170], [300, -290]]], 10)
col = mix(col, P(112, 106, 62) * (0.85 + 0.3 * n1[..., None]), plantation * 0.92)
col = mix(col, P(178, 122, 82) * (0.93 + 0.14 * n1[..., None]), region([[[276, 62], [306, 70], [296, 92], [276, 84]]], 4) * 0.9)     # bare end of the sunken lawn
col *= (0.97 + 0.06 * rng.random((H, W, 1), dtype=np.float32))
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)).save(os.path.join(ROOT, 'public', 'ground.jpg'), quality=82)
print(W, H, os.path.getsize(os.path.join(ROOT, 'public', 'ground.jpg')) // 1024, 'KB')

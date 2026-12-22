#!/usr/bin/env python3
"""Builds public/surface/foliage.webp: twigs and bark for the trees (src/surface/trees.js).

Input: the photographs in the npm package @dgreenheck/ez-tree 1.1.0 (MIT), folder src/lib/assets.
  python3 tools/surface/build-foliage.py <path to that folder>
2048 x 2048, eight fields of 512 x 1024: oak, ash, aspen, pine twigs; oak, pine, birch bark; a drawn palm frond.
Colours are divided by the picture's mean, so that a world's own leaf colour can be multiplied in."""
import math, random, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

SRC = Path(sys.argv[1]); OUT = Path(__file__).resolve().parents[2] / 'public/surface/foliage.webp'
LEVEL = 0.42                                   # what the mean becomes (linear)
atlas = np.zeros((2048, 2048, 4), np.uint8)

def neutral(rgb, mask, sat):
    lin = (rgb.astype(np.float32) / 255) ** 2.2
    n = lin / np.maximum(lin[mask].mean(0), 1e-3)
    lum = (n @ np.array([.3, .59, .11], np.float32))[..., None]
    return np.clip((lum + (n - lum) * sat) * LEVEL, 0, 1) ** (1 / 2.2) * 255

def put(i, j, im): atlas[j * 1024:(j + 1) * 1024, i * 512:(i + 1) * 512] = np.clip(im, 0, 255).astype(np.uint8)

def twig(im):
    a = np.array(im); al = a[..., 3]; rgb = neutral(a[..., :3], al > 150, 0.7)
    w = (al > 150).astype(np.float32); acc = rgb * w[..., None]
    for r in (2, 4, 8, 16, 32):                # let the colours run out under the transparent texels
        b = np.stack([gaussian_filter(acc[..., k], r) for k in range(3)], -1); bw = gaussian_filter(w, r)
        e = (w < .5) & (bw > .01); acc[e] = (b / np.maximum(bw, 1e-4)[..., None])[e]; w[e] = 1
    acc[w < .5] = 150
    f = np.zeros((1024, 512, 4), np.float32); f[..., :3] = 150
    f[8:1016, 8:504, :3] = acc; f[8:1016, 8:504, 3] = al
    return f

for i, n in enumerate(['oak', 'ash', 'aspen', 'pine']):
    im = Image.open(SRC / f'leaves/{n}_color.png').convert('RGBA'); ys, xs = np.where(np.array(im)[..., 3] > 100)
    put(i, 0, twig(im.crop((xs.min() - 8, ys.min() - 8, xs.max() + 8, ys.max() + 1)).resize((496, 1008), Image.LANCZOS)))
for i, n in enumerate(['oak', 'pine', 'birch']):
    c = np.array(Image.open(SRC / f'bark/{n}_color_1k.jpg').convert('RGB').resize((512, 1024), Image.LANCZOS))
    f = np.full((1024, 512, 4), 255, np.float32); f[..., :3] = neutral(c, np.ones(c.shape[:2], bool), 0.8)
    if n == 'birch': f[-48:, :, :3] = LEVEL ** (1 / 2.2) * 255      # plain, for parts that are not made of wood
    put(i, 1, f)
random.seed(3); fr = Image.new('RGBA', (992, 2016)); d = ImageDraw.Draw(fr)
for k in range(110):
    y = 1960 - k * 17; L = 480 * math.sin(min(1, .25 + k / 70) * 1.57) * (1 - max(0, k - 60) / 75)
    for s in (-1, 1):
        a = .95 - k * .005 + random.uniform(-.07, .07); l = L * random.uniform(.86, 1); g = random.uniform(.55, 1)
        q = (496 + s * math.sin(a) * l, y - math.cos(a) * l); m = (496 + s * math.sin(a) * l * .4, y - math.cos(a) * l * .4)
        c = tuple(int(v * g) for v in (170, 180, 130)) + (255,); hi = tuple(int(min(255, v * 1.15)) for v in c[:3]) + (255,)
        d.polygon([(496, y), (m[0], m[1] - 9), q, (m[0], m[1] + 9)], fill=c); d.line([(496, y), q], fill=hi, width=2)
d.line([(496, 2015), (496, 90)], fill=(205, 196, 140, 255), width=12)
put(3, 1, twig(fr.resize((496, 1008), Image.LANCZOS)))
OUT.parent.mkdir(exist_ok=True)
Image.fromarray(atlas).save(OUT, quality=86, method=6, exact=True, alpha_quality=90)
print(OUT, OUT.stat().st_size)

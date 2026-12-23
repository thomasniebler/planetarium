#!/usr/bin/env python3
"""Builds public/surface/hide-<name>.avif: the skins and the cloth of the creatures (src/surface/creature-skin.js).

Nobody has scanned an animal that does not exist. So the large forms (plates, folds) are laid out here, and everything finer
is real: grain, creases, pores and threads come from scans of leather and linen (all CC0) from https://polyhaven.com.
r = brightness (0.5 = unchanged), g, b = slope along u and v (0.5 = flat, +-2 at the ends; heights are measured in tile
widths), alpha = openness (dark in the grooves and folds). All of them tile.
  python3 tools/surface/build-hide.py [folder for the downloads [names ...]]     needs numpy, scipy, Pillow 11.3+"""
import json, sys, tempfile, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

LUM = np.array([.3, .59, .11], np.float32)
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); OUT = Path(__file__).resolve().parents[2] / 'public/surface'
UA = {'User-Agent': 'planet-surface-textures'}
rnd = np.random.default_rng(7)

def scan(name, kind, size, times=1):
    """One map of a scan, repeated so that it fills the picture `times` times across."""
    f = CACHE / f'{name}.{kind}.jpg'
    if not f.exists():
        files = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{name}', headers=UA)))
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(files[kind]['2k']['jpg']['url'], headers=UA)).read())
    a = np.asarray(Image.open(f).convert('RGB').resize((size // times, size // times), Image.LANCZOS), np.float32) / 255
    return np.tile(a, (times, times, 1))

def slopes_of(name, size, times=1):
    n = scan(name, 'nor_gl', size, times) * 2 - 1; nz = np.maximum(n[..., 2], 0.2)
    s = np.stack([-n[..., 0] / nz, -n[..., 1] / nz]); return s - s.mean((1, 2), keepdims=True)

def noise(size, per, octaves=4):
    """Smooth noise that tiles, mean 0, about -1 to 1."""
    out = np.zeros((size, size), np.float32); a = 1.0
    for _ in range(octaves):
        g = rnd.uniform(-1, 1, (per, per)).astype(np.float32); c = np.arange(size) * per / size
        out += a * map_coordinates(g, np.meshgrid(c, c, indexing='ij'), order=3, mode='grid-wrap'); a *= 0.5; per *= 2
    return out

def plates(size, n, uneven, warp):
    """Cells as they grow on skin: points that have pushed each other apart. Distance to the rim, distance to the
    middle (both in tile widths), and each cell's own number."""
    p = rnd.random((n, 2)); big = noise(256, 5, 2)
    around = np.array([[i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    c = (np.stack(np.meshgrid(*[np.arange(384) / 384] * 2, indexing='ij'), -1).reshape(-1, 2) + 0.5 / 384)
    wt = np.exp(uneven * big[(c[:, 0] * 256).astype(int), (c[:, 1] * 256).astype(int)])
    for _ in range(14):
        all_ = (p[None] + around[:, None]).reshape(-1, 2); _, i = cKDTree(all_).query(c); home = i % n; off = around[i // n]
        w = np.bincount(home, wt, n) + 1e-9
        p = np.stack([np.bincount(home, wt * (c[:, k] - off[:, k]), n) / w for k in (0, 1)], -1) % 1
    x = np.stack(np.meshgrid(*[(np.arange(size) + 0.5) / size] * 2, indexing='ij'), -1)
    x = x + warp * np.stack([noise(size, 24, 3), noise(size, 24, 3)], -1)
    all_ = (p[None] + around[:, None]).reshape(-1, 2); d, i = cKDTree(all_).query(x.reshape(-1, 2), k=3, workers=-1)
    a = all_[i[:, 0]]; rim = np.min([(d[:, k] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(all_[i[:, k]] - a, axis=1)) for k in (1, 2)], 0)
    sh = (size, size); return rim.reshape(sh).astype(np.float32), d[:, 0].reshape(sh).astype(np.float32), (i[:, 0] % n).reshape(sh), (x.reshape(-1, 2) - a).reshape(size, size, 2).astype(np.float32)

def grad(h):
    n = len(h); return np.stack([(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * n / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * n / 2])
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bright_of(name, size, times=1, wide=0.03):
    l = (scan(name, 'Diffuse', size, times) ** 2.2) @ LUM; return l / gaussian_filter(l, size * wide, mode='wrap')
def openness(h, size, r, k): low = gaussian_filter(h, size * r, mode='wrap') - h; return np.clip(1 - k * np.maximum(low / low.std(), 0), 0.2, 1)

def save(name, bright, slope, open_, quality):
    px = np.stack([bright * 0.5, slope[0] * 0.25 + 0.5, slope[1] * 0.25 + 0.5, np.clip(open_, 0.2, 1)], -1); f = OUT / f'hide-{name}.avif'
    Image.fromarray((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f, quality=quality, subsampling='4:4:4', speed=6)
    print(f'{name}: brightness {bright.mean():.2f} +- {bright.std():.2f}, slope +- {slope.std():.2f}, openness {open_.mean():.2f}, {f.stat().st_size // 1024} KB')

def scales(size=2048):
    """Plates of a large reptile: a big one among small ones, rims worn, each a little tilted; leather grain on top."""
    rim, mid, no, off = plates(size, 1100, 1.1, 0.0025); n = no.max() + 1; r = np.sqrt(np.bincount(no.ravel(), minlength=n) / size ** 2 / np.pi)[no]
    t = np.clip(rim / r, 0, 1); own = rnd.random(n)[no]; lean = rnd.normal(0, 0.09, (n, 2))[no]
    dome = r * (0.42 * step(0.0, 0.5, t) ** 0.7 + 0.16 * (1 - np.clip(mid / r, 0, 1.3) ** 2)) + (off * lean).sum(-1) * step(0, 0.3, t)
    frim, _, fno, _ = plates(size, 9000, 0.4, 0.001); fine = step(0, 0.0035, frim) * 0.0016
    gap = 1 - step(0.06, 0.3, t)                                            # granules in the grooves, creases on the plates
    a = np.arctan2(off[..., 0], off[..., 1]); rays = np.sin(a * (9 + np.floor(own * 6)) + own * 40 + 3 * noise(size, 30, 2)) * step(0.7, 0.15, t) * step(0.02, 0.2, t)
    h = gaussian_filter(dome, 1.3, mode='wrap') + fine * (0.25 + 0.75 * gap) + 0.0005 * rays + 0.0011 * noise(size, 60, 4)
    grain = slopes_of('brown_leather', size, 2); s = grad(h) + 0.75 * grain * (0.45 + 0.55 * step(0.05, 0.4, t))
    b = (0.66 + 0.3 * step(0.02, 0.32, t) + 0.16 * (own - 0.5) + 0.05 * (rnd.random(fno.max() + 1)[fno] - 0.5)) * bright_of('brown_leather', size, 2) ** 0.8 * (1 + 0.1 * noise(size, 14, 5))
    save('scales', b * 1.12, s, openness(h, size, 0.006, 0.42), 66)

def leather(size=2048):
    """Thick hide in folds, as on an elephant: a scan of creased leather, twice, with the deep creases laid out here."""
    a = scan('leather_red_02', 'Displacement', size)[..., 0]; a = (a - a.mean()) / a.std()
    rim, _, no, _ = plates(size, 260, 0.9, 0.011); rim2, _, no2, _ = plates(size, 2600, 0.6, 0.004)
    crease = np.exp(-(rim / 0.0032) ** 1.2) * (0.55 + 0.45 * step(-0.5, 0.6, noise(size, 9, 2))); small = np.exp(-(rim2 / 0.0014) ** 1.2) * (0.5 + 0.5 * step(-0.6, 0.5, noise(size, 16, 2)))
    h = -0.0075 * crease - 0.0022 * small + 0.006 * step(0, 0.02, rim) + 0.0016 * step(0, 0.006, rim2) + 0.002 * noise(size, 22, 4)
    s = grad(gaussian_filter(h, 1.0, mode='wrap')) + 1.15 * slopes_of('leather_red_02', size) + 0.5 * slopes_of('brown_leather', size, 2)
    b = (1 - 0.42 * crease - 0.22 * small) * np.clip(1 + 0.09 * a, 0.6, 1.3) * bright_of('brown_leather', size, 2) ** 0.7 * (1 + 0.11 * noise(size, 10, 5)) * (1 + 0.12 * (rnd.random(no2.max() + 1)[no2] - 0.5))
    save('leather', b, s, openness(h, size, 0.007, 0.34) * np.clip(1 + 0.12 * np.minimum(a, 0), 0.5, 1), 66)

def smooth(size=1024):
    """Bare skin: pores, and the net of fine lines between them."""
    s = 0.62 * slopes_of('leather_white', size); rim, _, _, _ = plates(size, 5200, 0.5, 0.002); line = np.exp(-(rim / 0.0011) ** 1.3)
    mid, no = plates(size, 3400, 1.4, 0.001)[1:3]; pore = np.exp(-(mid / 0.0013) ** 2) * rnd.random(no.max() + 1)[no]
    h = -0.0011 * line - 0.0012 * pore + 0.0008 * noise(size, 40, 3)
    b = (1 - 0.1 * line - 0.16 * pore) * bright_of('leather_white', size) ** 0.8 * (1 + 0.07 * noise(size, 8, 5))
    save('smooth', b, grad(gaussian_filter(h, 0.7, mode='wrap')) + s, np.clip(1 - 0.35 * line - 0.4 * pore, 0.2, 1), 68)

def fur(size=1024):
    """Short fur, all of it combed down along v and a little tousled: noise drawn out along the hairs, in locks."""
    lean = 0.75 * noise(size, 6, 3) + 0.35 * noise(size, 26, 2); y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    def comb(a, length):
        out = np.zeros_like(a); px, py = x.copy(), y.copy()
        for i in range(length):
            out += a.take(np.round(py).astype(int) % size * size + np.round(px).astype(int) % size) * (1 - i / length); t = lean.take(np.round(py).astype(int) % size * size + np.round(px).astype(int) % size); px += np.sin(t); py += np.cos(t)
        return (out - out.mean()) / out.std()
    hair = comb(gaussian_filter(rnd.normal(size=(size, size)).astype(np.float32), 0.55, mode='wrap'), 60); lock = comb(gaussian_filter(rnd.normal(size=(size, size)).astype(np.float32), 5, mode='wrap'), 90); tuft = comb(gaussian_filter(rnd.normal(size=(size, size)).astype(np.float32), 14, mode='wrap'), 110)
    h = 0.0011 * hair + 0.0026 * lock + 0.004 * tuft
    save('fur', np.clip(0.98 + 0.15 * hair + 0.13 * lock + 0.08 * tuft, 0.25, 1.9), grad(h) * 0.55, np.clip(0.88 + 0.12 * lock + 0.1 * hair, 0.25, 1), 66)

def cloth(size=1024):
    """Coarse linen, woven by hand."""
    d = scan('rough_linen', 'Displacement', size)[..., 0]
    save('cloth', bright_of('rough_linen', size, wide=0.1), slopes_of('rough_linen', size), openness(d, size, 0.004, 0.3), 66)

if __name__ == '__main__':
    for name in sys.argv[2:] or ['scales', 'leather', 'smooth', 'fur', 'cloth']: globals()[name]()

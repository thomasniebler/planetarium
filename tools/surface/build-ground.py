#!/usr/bin/env python3
"""Builds public/surface/<name>.avif and <name>-c.avif: ground and rock scans for src/surface/groundtex.js.

Downloads the scans (all CC0) from https://polyhaven.com and packs each into two pictures.
<name>.avif: r = brightness against its surroundings (0.5 = unchanged), g, b = slope along u and v (0.5 = flat, +-2 at
the ends), alpha = openness (dark in the gaps between stones).
<name>-c.avif: r, g = red and blue of the hue against the scan's own mean (0.5 = the same, brightness taken out, which leaves
no choice for the green), b = height (0..1), alpha = roughness.
A world's own ground colour is multiplied in later: the scan says how the colour varies, the world which one it is.
<name>-2k.avif and <name>-c-2k.avif: the same at twice the size, loaded afterwards.
  python3 tools/surface/build-ground.py [folder for the downloads [names ...]]     needs numpy, scipy, Pillow 11.3+"""
import json, sys, tempfile, urllib.request
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

SCANS = {'turf': 'forrest_ground_01', 'stones': 'dry_ground_rocks', 'sand': 'gravelly_sand', 'regolith': 'moon_01', 'rock': 'rock_face_03', 'strata': 'cliff_side',
         'snow': 'snow_03', 'basalt': 'dark_rock_02', 'scree': 'rocks_ground_02', 'granite': 'rock_boulder_dry',
         'needles': 'forrest_ground_03', 'leaves': 'forest_leaves_03', 'straw': 'withered_grass', 'lichen': 'mossy_rock', 'clay': 'dry_ground_01'}
SIZE, SIZE_C = 1024, 512
BIG = (2048, 1024, '-2k')
LUM = np.array([.3, .59, .11], np.float32)
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); OUT = Path(__file__).resolve().parents[2] / 'public/surface'
UA = {'User-Agent': 'planet-surface-textures'}

def get(scan, kind, size):
    f = CACHE / f'{scan}.{kind}.jpg'
    if not f.exists():
        files = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{scan}', headers=UA)))
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(files[kind]['2k']['jpg']['url'], headers=UA)).read())
    return np.asarray(Image.open(f).convert('RGB').resize((size, size), Image.LANCZOS), np.float32) / 255

def save(px, f, quality):
    Image.fromarray((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f, quality=quality, subsampling='4:4:4', speed=6)
    return f.stat().st_size // 1024

def build(item):
    name, scan, size, size_c, tag = item
    lum = (get(scan, 'Diffuse', size) ** 2.2) @ LUM
    wide = gaussian_filter(lum, size / 10, mode='wrap')                  # large blotches would show the repetition
    bright = lum / (wide ** 0.75 * lum.mean() ** 0.25)
    n = get(scan, 'nor_gl', size) * 2 - 1; nz = np.maximum(n[..., 2], 0.2)
    ao = get(scan, 'AO', size)[..., 0]
    h = get(scan, 'Displacement', size)[..., 0]; low = gaussian_filter(h, 5 * size / SIZE, mode='wrap') - h
    open_ = np.clip(1.05 - 0.3 * np.maximum(low / max(low.std(), 1e-4), 0), 0.25, 1) * np.minimum(ao / np.percentile(ao, 80), 1) ** 0.8
    kb = save(np.stack([bright * 0.5, -n[..., 0] / nz * 0.25 + 0.5, -n[..., 1] / nz * 0.25 + 0.5, np.maximum(open_, 0.2)], -1), OUT / f'{name}{tag}.avif', 50 if tag else 64)
    return f'{name}{tag} {scan}: brightness {bright.mean():.2f} +- {bright.std():.2f}, slope +- {(n[..., 0] / nz).std():.2f}, openness {open_.mean():.2f}, {kb} KB; ' + colour(item)

def both(name):       # one after the other: they share the downloads
    return '\n'.join(build((name, SCANS[name], *size)) for size in ((SIZE, SIZE_C, ''), BIG))

def colour(item):
    name, scan, _, size_c, tag = item
    c = np.maximum(get(scan, 'Diffuse', size_c), 0.02) ** 2.2
    hue = c / (c @ LUM)[..., None]; mean = c.mean((0, 1)); mean = mean / (mean @ LUM)
    rel = hue / mean; rel /= (rel @ LUM)[..., None]
    rough = get(scan, 'Rough', size_c)[..., 0]
    h = get(scan, 'Displacement', size_c)[..., 0]; lo, hi = np.percentile(h, [0.5, 99.5])
    kb = save(np.stack([rel[..., 0] * 0.5, rel[..., 2] * 0.5, (h - lo) / (hi - lo), rough], -1), OUT / f'{name}-c{tag}.avif', 50 if tag else 60)
    return f'mean hue {np.round(mean, 2)}, hue +- {np.round(rel.std((0, 1)), 3)}, roughness {rough.mean():.2f} +- {rough.std():.2f}, {kb} KB'

if __name__ == '__main__':
    names = [n for n in sys.argv[2:]] or list(SCANS)
    with Pool(4) as p:
        for line in p.imap(both, names): print(line)

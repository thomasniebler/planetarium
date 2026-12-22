#!/usr/bin/env python3
"""Builds public/surface/<name>.avif: ground and rock scans for src/surface/groundtex.js.

Downloads the scans (all CC0) from https://polyhaven.com and packs each into one picture:
r = brightness against its surroundings (0.5 = unchanged), g, b = slope along u and v (0.5 = flat, +-2 at the ends),
alpha = openness (dark in the gaps between stones). A world's own ground colour is multiplied in later.
  python3 tools/surface/build-ground.py [folder for the downloads]     needs numpy, scipy, Pillow 11.3+"""
import json, sys, tempfile, urllib.request
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

SCANS = {'turf': 'forrest_ground_01', 'stones': 'dry_ground_rocks', 'sand': 'gravelly_sand', 'regolith': 'moon_01', 'rock': 'rock_face_03', 'strata': 'cliff_side'}
SIZE = 1024
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); OUT = Path(__file__).resolve().parents[2] / 'public/surface'
UA = {'User-Agent': 'planet-surface-textures'}

def get(scan, kind):
    f = CACHE / f'{scan}.{kind}.jpg'
    if not f.exists():
        files = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{scan}', headers=UA)))
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(files[kind]['2k']['jpg']['url'], headers=UA)).read())
    return np.asarray(Image.open(f).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS), np.float32) / 255

def build(item):
    name, scan = item
    lum = (get(scan, 'Diffuse') ** 2.2) @ np.array([.3, .59, .11], np.float32)
    wide = gaussian_filter(lum, SIZE / 10, mode='wrap')                  # large blotches would show the repetition
    bright = lum / (wide ** 0.75 * lum.mean() ** 0.25)
    n = get(scan, 'nor_gl') * 2 - 1; nz = np.maximum(n[..., 2], 0.2)
    ao = get(scan, 'AO')[..., 0]
    h = get(scan, 'Displacement')[..., 0]; low = gaussian_filter(h, 5, mode='wrap') - h
    open_ = np.clip(1.05 - 0.3 * np.maximum(low / max(low.std(), 1e-4), 0), 0.25, 1) * np.minimum(ao / np.percentile(ao, 80), 1) ** 0.8
    px = np.stack([bright * 0.5, -n[..., 0] / nz * 0.25 + 0.5, -n[..., 1] / nz * 0.25 + 0.5, np.maximum(open_, 0.2)], -1)
    print(name, scan, 'brightness %.2f +- %.2f, slope +- %.2f, openness %.2f' % (bright.mean(), bright.std(), (n[..., 0] / nz).std(), open_.mean()), end=' ')
    f = OUT / f'{name}.avif'
    Image.fromarray((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f, quality=64, subsampling='4:4:4', speed=6)
    print(f.stat().st_size // 1024, 'KB')

with Pool(4) as p: p.map(build, SCANS.items())

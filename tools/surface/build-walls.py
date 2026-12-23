#!/usr/bin/env python3
"""Builds public/surface/walls/<set>.ktx2 and <set>-n.ktx2: scans of walls and roofs for src/surface/walltex.js.

Downloads the scans (all CC0) from https://polyhaven.com and packs those of a set into two array textures, one layer for each.
<set>.ktx2: colour (sRGB), brought to the same mean brightness, large blotches taken out, joints darkened.
<set>-n.ktx2: rgb = slope along u, alpha = slope along v (0.5 = flat, +-1 at the ends).
Both are Basis ETC1S: small to download, and they stay compressed on the graphics card, which is what lets a phone hold them
at full size.
  python3 tools/surface/build-walls.py [folder for the downloads [sets ...]]
needs numpy, scipy, Pillow, and `ktx` from https://github.com/KhronosGroup/KTX-Software (4.3+) on the path"""
import json, subprocess, sys, tempfile, urllib.request
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

# the order is that of LAYERS in src/surface/walltex.js
SETS = {'city': ['red_brick', 'yellow_brick', 'sandstone_blocks_05', 'concrete_wall_008', 'painted_plaster_wall', 'granite_tile_03'],
        'town': ['painted_plaster_wall', 'sandstone_blocks_05', 'red_brick', 'clay_roof_tiles_03', 'roof_slates_03', 'concrete_wall_008']}
SIZE, SIZE_N, MEAN = 2048, 1024, 0.36
LUM = np.array([.3, .59, .11], np.float32)
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); OUT = Path(__file__).resolve().parents[2] / 'public/surface/walls'
UA = {'User-Agent': 'planet-surface-textures'}

def get(scan, kind, size):
    f = CACHE / f'{scan}.{kind}.2k.jpg'
    if not f.exists():
        files = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{scan}', headers=UA)))
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(files[kind]['2k']['jpg']['url'], headers=UA)).read())
    return np.asarray(Image.open(f).convert('RGB').resize((size, size), Image.LANCZOS), np.float32) / 255

def save(px, f): Image.fromarray((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f)

def layer(scan):
    c = get(scan, 'Diffuse', SIZE) ** 2.2; lum = c @ LUM
    wide = np.stack([gaussian_filter(c[..., k], SIZE / 8, mode='wrap') for k in range(3)], -1)      # (the blotches would show the repetition)
    c = c / (wide / wide.mean((0, 1))) ** 0.7
    ao = get(scan, 'AO', SIZE)[..., 0]; c = c * (0.45 + 0.55 * np.minimum(ao / np.percentile(ao, 80), 1))[..., None]
    c = c * MEAN / (c @ LUM).mean()
    save(c ** (1 / 2.2), CACHE / f'{scan}.png')
    n = get(scan, 'nor_gl', SIZE_N) * 2 - 1; nz = np.maximum(n[..., 2], 0.3); x, y = -n[..., 0] / nz * 0.5 + 0.5, -n[..., 1] / nz * 0.5 + 0.5
    save(np.stack([x, x, x, y], -1), CACHE / f'{scan}-n.png')
    return f'{scan}: brightness +- {(c @ LUM).std():.3f}, slope +- {(n[..., 0] / nz).std():.2f}'

def pack(name):
    for tail, form in (('', ['--format', 'R8G8B8_SRGB', '--assign-tf', 'srgb']), ('-n', ['--format', 'R8G8B8A8_UNORM', '--assign-tf', 'linear'])):
        subprocess.run(['ktx', 'create', *form, '--assign-primaries', 'bt709', '--layers', str(len(SETS[name])), '--generate-mipmap', '--mipmap-wrap', 'wrap',
                        '--encode', 'basis-lz', '--clevel', '2', '--qlevel', '200' if tail else '160', *[str(CACHE / f'{s}{tail}.png') for s in SETS[name]], str(OUT / f'{name}{tail}.ktx2')], check=True)
    return name, [(OUT / f'{name}{t}.ktx2').stat().st_size // 1024 for t in ('', '-n')]

if __name__ == '__main__':
    names = sys.argv[2:] or list(SETS)
    with Pool(4) as p:
        for line in p.imap(layer, sorted({s for n in names for s in SETS[n]})): print(line)
        for line in p.imap(pack, names): print(*line, 'KB')

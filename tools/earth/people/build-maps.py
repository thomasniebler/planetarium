#!/usr/bin/env python3
"""Builds public/earth/people/<nn>.webp, the pictures for the people of the Earth (src/earth/people.js), one layer each:

  skins    colour; face, hands and the rest of the body packed so that the face gets half of the picture
  outfits  red = how light the cloth is against its mean (0.5 = as dyed), green and blue = slope of its folds
  hair     eight styles, 512 pixels each: red = lightness against the mean, green = where there is hair
  extras   three pairs of shoes, eyes, eyebrows and lashes

usage: python3 -I build-maps.py ASSETS OUT     ASSETS: the folder assets/ of the npm package ara3d-data 1.4.0 (MakeHuman, CC0)
needs numpy and Pillow. The emblems on the shirts are painted over."""
import gzip, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ASSETS, OUT = Path(sys.argv[1]), Path(sys.argv[2])
C = json.loads((Path(__file__).parent / 'looks.json').read_text())
N = C['size']
TYPES = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2'}


def pack(name):
    b = gzip.decompress((ASSETS / name).read_bytes()); n = struct.unpack('<I', b[4:8])[0]; j = json.loads(b[8:8 + n])
    return {a['name']: np.frombuffer(b, TYPES[a['type']], a['length'], 8 + n + a['offset']) for a in j['arrays']}


def tex(name, size, mode='RGB'):
    return np.asarray(Image.open(ASSETS / 'textures' / name).convert(mode).resize((size, size), Image.LANCZOS)).astype(np.float32) / 255


def covered(name, size):
    """where the mesh reads the picture"""
    a = pack(name); uv = a['uvs'].reshape(-1, 2); im = Image.new('L', (size, size)); d = ImageDraw.Draw(im)
    for q in a['faceUVs'].reshape(-1, 4): d.polygon([(uv[k][0] * size, (1 - uv[k][1]) * size) for k in q], fill=255, outline=255)
    return np.asarray(im) > 0


def fill(img, mask):
    """spreads what is inside the mask over the rest, so that small copies of the picture get no dark seams"""
    h, w = mask.shape; levels = [(img * mask[..., None], mask.astype(np.float32))]
    while levels[-1][1].shape[0] > 1:
        c, m = levels[-1]; s = m.shape[0] // 2; levels.append((c.reshape(s, 2, s, 2, -1).sum((1, 3)), m.reshape(s, 2, s, 2).sum((1, 3))))
    out = levels[-1][0] / np.maximum(levels[-1][1], 1e-6)[..., None]
    for c, m in reversed(levels[:-1]):
        up = out.repeat(2, 0).repeat(2, 1); k = np.minimum(1, m)[..., None]; out = np.where(m[..., None] > 0, c / np.maximum(m, 1e-6)[..., None] * k + up * (1 - k), up)
    return out


def blur(a, r):
    r = max(1, round(r))
    for axis in (0, 1, 0, 1):
        c = np.cumsum(np.pad(a.astype(np.float64), [(r + 1, r) if k == axis else (0, 0) for k in (0, 1)], 'edge'), axis); n = c.shape[axis]
        a = (np.take(c, range(2 * r + 1, n), axis) - np.take(c, range(n - 2 * r - 1), axis)) / (2 * r + 1)
    return a.astype(np.float32)


def islands(mask):
    """numbers the separate pieces of cloth (coarse flood fill)"""
    f = 4; m = mask.reshape(mask.shape[0] // f, f, -1, f).max((1, 3)); lab = np.where(m, np.arange(m.size).reshape(m.shape) + 1, 0)
    while True:
        p = np.pad(lab, 1); n = np.max([p[1:-1, 1:-1], p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]], 0) * m
        if (n == lab).all(): return lab.repeat(f, 0).repeat(f, 1)
        lab = n


def even(lum, mask):
    """lightness against the mean of each piece: 0.5 is the mean"""
    out = np.full_like(lum, 0.5); lab = islands(mask)
    for k in np.unique(lab[mask]):
        s = (lab == k) & mask; out[s] = np.clip(0.5 * lum[s] / max(0.02, lum[s].mean()), 0, 1)
    return out


def beard(size):
    """where one grows: cheeks below the ears, chin and upper lip, not the lips"""
    a = pack('base.pack'); uv, P = a['uvs'].reshape(-1, 2), a['positions'].reshape(-1, 3); im = Image.new('L', (size, size)); d = ImageDraw.Draw(im)
    for q, t in zip(a['faceVerts'].reshape(-1, 4), a['faceUVs'].reshape(-1, 4)):
        x, y, z = P[q].mean(0); u = uv[t].mean(0)
        if u[0] > 0.64 and 0.15 < u[1] < 0.82 and 6.2 < y < 6.98 - 0.12 * abs(x) + 0.35 * max(0, abs(x) - 0.5) and z > 0.35: d.polygon([(uv[k][0] * size, (1 - uv[k][1]) * size) for k in t], fill=255)
    return blur(np.asarray(im).astype(np.float32) / 255, size / 130)


def skin(name):
    big = Image.open(ASSETS / 'textures' / f'skin_{name}.jpg').convert('RGB')
    if '_male' in name:
        rgb = np.asarray(big).astype(np.float32) / 255; red = np.clip((rgb[..., 0] - rgb[..., 1]) * 4 - 1.15, 0, 1) if 'african' not in name else 0; m = beard(big.width) * (1 - red) * (0.8 + 0.4 * np.random.default_rng(3).random(rgb.shape[:2]))
        k = {'young': 0.16, 'middleage': 0.34, 'old': 0.2}[name.split('_')[0]]; big = image(rgb * (1 - k * m[..., None] * np.array([1.0, 0.92, 0.82], np.float32)))
    out = Image.new('RGB', (N, N)); W = big.width
    for part in ('body', 'hands', 'head'):
        (x, y, w, h), (u, v, p, q) = C[part]['from'], C[part]['to']
        out.paste(big.crop((round(x * W), round(y * W), round((x + w) * W), round((y + h) * W))).resize((round(p * N), round(q * N)), Image.LANCZOS), (round(u * N), round(v * N)))
    return out


def outfit(name):
    f = 'jpg' if (ASSETS / 'textures' / f'outfit_{name}.jpg').exists() else 'png'
    rgb = tex(f'outfit_{name}.{f}', N); mask = covered(f'proxies/outfit_{name}.pack', N); lum = rgb @ np.array([0.3, 0.59, 0.11], np.float32)
    if name in ('male_casualsuit02', 'female_casualsuit01', 'female_casualsuit02'):       # orange trims and the emblem: not blue enough
        blue = blur((rgb[..., 2] - rgb[..., 0] > 0.28).astype(np.float32), 1.5) > 0.93; shirt = (blur(blue.astype(np.float32), 40) > 0.3) & mask & ~trousers(name)
        ok = (blue & shirt).astype(np.float32); soft = blur(lum * ok, 12) / np.maximum(blur(ok, 12), 1e-3); grain = np.where(ok > 0, lum - soft, 0)
        lum = np.where(shirt & ~blue, soft + np.roll(grain, 97, 1) * 0.8, lum)
    red = even(lum, mask); n = ASSETS / 'textures' / f'outfit_{name}_normal.jpg'
    slope = tex(n.name, N)[..., :2] if n.exists() else np.full((N, N, 2), 0.5, np.float32)
    return image(fill(np.dstack([red, slope]), mask))


def trousers(name):
    """the pieces below the belt, by where they lie in the picture"""
    y = np.arange(N)[:, None] / N; x = np.arange(N)[None] / N
    if name == 'male_casualsuit02': return (y > 0.4) & (x < 0.78) & ~((x > 0.73) & (y > 0.6) & (x > 0.77))
    return (y > 0.425) & (x < 0.735) | ((x > 0.75) & (x < 0.82) & (y > 0.4) & (y < 0.47))


def image(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def hair(name):
    s = N // 2; im = tex(f'hair_{name}.png', s, 'RGBA'); a = im[..., 3]; lum = im[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32); mean = (lum * a).sum() / a.sum()
    red = fill(np.clip(0.5 * (lum / mean) ** 0.8, 0, 1)[..., None], a > 0.5)[..., 0]; return image(np.dstack([red, a, red]))


def main():
    OUT.mkdir(parents=True, exist_ok=True); layers = [skin(s) for s in C['skins']] + [outfit(o) for o in C['outfits']]; s = N // 2
    for k in range(0, len(C['hair']), 4):
        im = Image.new('RGB', (N, N))
        for i, h in enumerate(C['hair'][k:k + 4]): im.paste(hair(h), (i % 2 * s, i // 2 * s))
        layers.append(im)
    im = Image.new('RGB', (N, N))
    for i, sh in enumerate(C['shoes']): im.paste(image(fill(tex(f'outfit_{sh}.jpg', s), covered(f'proxies/shoes_{sh}.pack', s))), (i % 2 * s, i // 2 * s))
    q = s // 2
    for i, e in enumerate(C['eyes']): im.paste(Image.open(ASSETS / 'textures' / f'eyes_{e}.png').convert('RGB').resize((q // 2, q // 2), Image.LANCZOS), (s + i % 2 * q // 2, s + i // 2 * q // 2))
    for i, f in enumerate(('eyebrows_eyebrow001', 'eyebrows_eyebrow006', 'eyelashes_eyelashes01')):
        a = tex(f'{f}.png', q, 'RGBA')[..., 3]; im.paste(image(np.dstack([a * 0 + 0.5, a, a * 0])), [(s + q, s), (s, s + q), (s + q, s + q)][i])
    layers.append(im)
    for i, im in enumerate(layers): im.save(OUT / f'{i:02d}.webp', quality=90, method=6)
    print(len(layers), 'layers,', sum(f.stat().st_size for f in OUT.glob('*.webp')) // 1024, 'KB')


main()

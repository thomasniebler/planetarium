"""Mars as it was measured: public/mars/colour.jpg (Viking orbiters) and height.bin (laser altimeter MOLA).
  B=https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic
  curl -O $B/Mars_Viking_ClrMosaic_global_925m.tif -O $B/Mars_MGS_MOLA_DEM_mosaic_global_463m.tif      # 0.8 and 2.1 GB
  python tools/mars/build-globe.py Mars_Viking_ClrMosaic_global_925m.tif Mars_MGS_MOLA_DEM_mosaic_global_463m.tif
Needs numpy and pillow. height.bin (see pack in tools/earth/sources.py), 2048 x 1024, equirectangular from 180 W, north up:
metres above the zero level of MOLA (the areoid), in steps of 5 m, plus 10000.
Also prints how much water it takes to fill the globe up to a level, as a layer over the whole planet (src/solar/terraform.js)."""
import os, sys, zlib
import numpy as np
from PIL import Image

W, H = 2048, 1024
OUT = os.path.join(os.path.dirname(__file__), '../../public/mars')
os.makedirs(OUT, exist_ok=True)

def pack(path, a):      # as in tools/earth/sources.py (which needs more than this)
    a = a.astype(np.int32); d = np.diff(a, axis=1, prepend=0); d = np.where(d < 0, -2 * d - 1, 2 * d).astype(np.uint32)
    assert d.max() < 65536
    with open(path, 'wb') as f: f.write(zlib.compress((d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes(), 9))

# mean over boxes of a big raster, a few rows at a time
def shrink(rows, w, h, n, cols, lines):
    out = np.zeros((h, w, n), np.float64); cx = (np.arange(cols) * w // cols); count = np.bincount(cx, minlength=w).astype(np.float64); seen = np.zeros(h)
    for y in range(lines):
        r = y * h // lines; line = rows[y].reshape(cols, n) if n > 1 else rows[y].reshape(cols, 1)
        for k in range(n): out[r, :, k] += np.bincount(cx, weights=line[:, k], minlength=w) / count
        seen[r] += 1
    return out / seen[:, None, None]

if sys.argv[1] != '-':
    # the picture has three bands one after the other
    C, L, at = 23059, 11530, 277367
    v = np.memmap(sys.argv[1], np.uint8, 'r', at, (3, L, C)); w, h = 4096, 2048
    rgb = np.concatenate([shrink(v[k], w, h, 1, C, L) for k in range(3)], 2)
    Image.fromarray(np.clip(np.round(rgb), 0, 255).astype(np.uint8)).save(f'{OUT}/colour.jpg', quality=86, subsampling=0, progressive=True)
if len(sys.argv) > 2:
    C, L, at = 46080, 23040, 184973
    d = shrink(np.memmap(sys.argv[2], '<i2', 'r', at, (L, C)), W, H, 1, C, L)[:, :, 0]
    m = np.round(d / 5) * 5; pack(f'{OUT}/height.bin', m + 10000); print('lowest %.0f m, highest %.0f m' % (d.min(), d.max()))
    area = np.cos((np.arange(H) + 0.5) / H * np.pi - np.pi / 2)[:, None] * np.ones(W); area /= area.sum()
    for s in (-7000, -6000, -5500, -5000, -4750, -4500, -4250, -4000, -3792, -3500, -3000, -2500, -2000): print(s, 'm: %4.0f m of water, %2.0f %% of the globe' % ((np.maximum(0, s - d) * area).sum(), 100 * area[d < s].sum()))

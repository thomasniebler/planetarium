"""High mountains to stand in: public/earth/glockner/ (heights, satellite picture, land cover, a road).
  python tools/earth/build-mountains.py [road.json]        # the road: tools/earth/fetch-road.py
Needs numpy, pillow, scipy and rasterio. The same files as build-place.py makes, without a town and without a river.
Heights: Austria's own terrain model, one every 10 m, from the Terrain Tiles on AWS."""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from sources import pack
from squares import R, WC, heights, raster

AT = (47.08, 12.77)
OUT = 'public/earth/glockner'
S2 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/{}/{}/2023/9/S2A_{}_20230910_{}_L2A/TCI.tif'
NEAR, FAR = 8000, 42000
NH, NW = 1280, 640         # cells of the two height grids: 12.5 m, 131 m
STEP = 0.5
os.makedirs(OUT, exist_ok=True)

h = heights(AT, NEAR, NH, 14)
pack(f'{OUT}/height-near.bin', np.round(h / STEP))
far = heights(AT, FAR, NW * 4, 11).reshape(NW, 4, NW, 4).mean((1, 3))
pack(f'{OUT}/height-far.bin', np.round(far))
print('near %.0f .. %.0f m, far %.0f .. %.0f m' % (h.min(), h.max(), far.min(), far.max()))

scenes = [S2.format('32/T', 'QT', '32TQT', 1), S2.format('33/T', 'UN', '33TUN', 0)]
for name, half, n, q in (('photo-near', NEAR, 1600, 84), ('photo-far', FAR, 1024, 84)):
    p = raster(AT, scenes, half, n, 3, 1, 1)
    _, i = distance_transform_edt(p.sum(0) < 3, return_indices=True); p = p[:, i[0], i[1]]
    Image.fromarray(np.clip(p, 0, 255).astype(np.uint8).transpose(1, 2, 0)).save(f'{OUT}/{name}.jpg', quality=q)

# land cover: 0 rock and other, 1 trees, 2 meadow, 3 field, 4 town, 5 water, 6 shrubs, 7 snow and ice
c = raster(AT, [WC.format('N45E012')], NEAR, 1600, 1)[0].astype(np.uint8); lut = np.zeros(256, np.uint8)
for k, v in {10: 1, 20: 6, 30: 2, 40: 3, 50: 4, 60: 0, 70: 7, 80: 5, 90: 2, 100: 2}.items(): lut[k] = v
pack(f'{OUT}/cover.bin', lut[c]); print('land cover', np.bincount(lut[c].ravel()))

# roads: points about 8 m apart, half metres from the corner at (-8192, -8192)
roads = None
if len(sys.argv) > 1:
    xs, zs, lines = [], [], []; k = math.radians(1) * R
    for r in json.load(open(sys.argv[1])):
        p = np.array(r['line']); x, y = (p[:, 0] - AT[1]) * k * np.cos(np.radians((p[:, 1] + AT[0]) / 2)), (p[:, 1] - AT[0]) * k
        s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]; m = max(2, int(s[-1] / 8) + 1); t = np.linspace(0, s[-1], m); x, y = np.interp(t, s, x), np.interp(t, s, y)
        inside = np.maximum(abs(x), abs(y)) < NEAR - 20; edges = np.flatnonzero(np.diff(np.r_[False, inside, False]))
        for a, b in zip(edges[::2], edges[1::2]):
            if b - a > 1: xs.append(x[a:b]); zs.append(-y[a:b]); lines.append(int(b - a))
    q = lambda a: np.round((np.concatenate(a) + 8192) * 2)[None]
    pack(f'{OUT}/roads.bin', q(xs), q(zs)); roads = {'n': sum(lines), 'lines': lines}; print(len(lines), 'roads, %.0f km' % (sum(lines) * 0.008))

# summits: where the map has its highest point near by, and the height the maps print
PEAKS = [('Grossglockner', 47.0742, 12.6939, 3798), ('Johannisberg', 47.1094, 12.6729, 3453), ('Edelweissspitze', 47.1236, 12.8307, 2572)]
peaks = []
for name, la, lo, m in PEAKS:
    x, y = (lo - AT[1]) * math.radians(1) * R * math.cos(math.radians((la + AT[0]) / 2)), (la - AT[0]) * math.radians(1) * R
    c = 2 * NEAR / NH; i, j = int((x + NEAR) / c), int((NEAR - y) / c); w = 24; a = h[j - w:j + w, i - w:i + w]; b, d = np.unravel_index(a.argmax(), a.shape)
    x, y = (i - w + d + 0.5) * c - NEAR, NEAR - (j - w + b + 0.5) * c; print(name, 'map %.0f m, printed %d m' % (a.max(), m), 'at the edge' if min(b, d) == 0 or max(b, d) == 2 * w - 1 else '')
    peaks.append({'name': name, 'x': round(x), 'y': round(y), 'm': m})

top = np.unravel_index(h.argmax(), h.shape); cell = 2 * NEAR / NH
peak = [round((top[1] + 0.5) * cell - NEAR), round(NEAR - (top[0] + 0.5) * cell)]
print('highest point', peak, h.max())
json.dump({'name': 'the Grossglockner', 'lat': AT[0], 'lon': AT[1], 'waterM': None, 'near': {'halfM': NEAR, 'n': NH, 'stepM': STEP}, 'far': {'halfM': FAR, 'n': NW, 'stepM': 1},
           'coverN': 1600, 'start': {'x': -1352, 'y': -611, 'lookAt': peak}, 'houses': False, 'roads': roads, 'peaks': peaks}, open(f'{OUT}/place.json', 'w'))

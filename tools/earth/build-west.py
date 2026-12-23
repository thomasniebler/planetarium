"""The country between Würzburg, Lohr, Marktheidenfeld and Wertheim: public/earth/wuerzburg/wide/ (heights every 25 m,
satellite picture, land cover, and the buildings in squares of 4 km that are loaded on the way).
  python tools/earth/fetch-buildings.py /tmp/buildings.parquet 49.89 9.72 27
  python tools/earth/build-west.py /tmp/buildings.parquet          # after build-place.py, before build-ways.py
Needs what build-place.py needs. Adds "wide" to place.json."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from houses import boxes, save
from river import FAR, River
from sources import pack
from squares import WC, heights, raster

OUT = 'public/earth/wuerzburg'
info = json.load(open(f'{OUT}/place.json')); AT = (info['lat'], info['lon'])
# metres east (x) and south (z) of Würzburg's middle: the rectangle, cut out of a square
X0, X1, Z0, Z1 = -34000, -3000, -27000, 7000
HALF, MID, CELL, PIXEL, TILE = 17000, (-17000, 10000), 25, 20, 4000
S2 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/U/{}/2025/6/S2B_32U{}_20250612_0_L2A/TCI.tif'
os.makedirs(f'{OUT}/wide', exist_ok=True)
cut = lambda a, cell: a[..., :(X1 - X0) // cell]
cover = lambda half, n, mid=(0, 0): raster(AT, [WC.format(t) for t in ('N48E009', 'N48E006', 'N51E009')], half, n, 1, mid=mid)[0].astype(np.uint8)

river = River(AT, cover(FAR, 1680)); assert abs(river.level - info['waterM']) < 0.1
n = 2 * HALF // CELL
h = cut(river.shape(heights(AT, HALF, n, 13, mid=MID), cover(HALF, 4 * n, MID), HALF, True, MID), CELL)
pack(f'{OUT}/wide/height.bin', np.round(h * 2))                # steps of 0.5 m

n = 2 * HALF // PIXEL
c = cut(cover(HALF, n, MID), PIXEL); lut = np.zeros(256, np.uint8)
for k, v in {10: 1, 20: 6, 30: 2, 40: 3, 50: 4, 60: 0, 80: 5, 90: 2}.items(): lut[k] = v
pack(f'{OUT}/wide/cover.bin', lut[c])
p = cut(raster(AT, [S2.format(t, t) for t in ('NV', 'NA')], HALF, n, 3, 1, 1, MID), PIXEL)
_, i = distance_transform_edt(p.sum(0) < 3, return_indices=True); p = p[:, i[0], i[1]]
Image.fromarray(np.clip(p, 0, 255).astype(np.uint8).transpose(1, 2, 0)).save(f'{OUT}/wide/photo.jpg', quality=82)

# buildings that build-place.py has not taken, by squares: "i,j" is the one from (4 i, 4 j) km on, east and south
near = info['near']['halfM'] - 60
b = boxes(sys.argv[1], AT, lambda x, y: max(abs(x), abs(y)) > near and X0 + 300 < x < X1 - 300 and Z0 + 300 < -y < Z1 - 300)
at = np.floor(np.stack([b[:, 0], -b[:, 1]], 1) / TILE).astype(int); tiles = {}
for i, j in np.unique(at, axis=0):
    own = b[(at == (i, j)).all(1)]; size = save(f'{OUT}/wide/{i}_{j}.bin', own, ((i + 0.5) * TILE, -(j + 0.5) * TILE)); tiles[f'{i},{j}'] = len(own)
info['wide'] = {'x0': X0, 'z0': Z0, 'cellM': CELL, 'nx': h.shape[1], 'nz': h.shape[0], 'stepM': 0.5, 'coverM': PIXEL, 'tileM': TILE, 'tiles': tiles,
    # where a ship that comes down near by lands: metres east and north, and what one looks at from there: on slopes above the towns
    'starts': [{'name': 'Lohr am Main', 'x': -26230, 'y': 21810, 'lookAt': [-25600, 22700]}, {'name': 'Marktheidenfeld', 'x': -22070, 'y': 5990, 'lookAt': [-23500, 6000]},
               {'name': 'Wertheim', 'x': -29470, 'y': -4510, 'lookAt': [-29700, -3300]}]}
json.dump(info, open(f'{OUT}/place.json', 'w'))
print(len(b), 'boxes in', len(tiles), 'squares, heights %.0f .. %.0f m' % (h.min(), h.max()))

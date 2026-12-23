"""A real place to stand in: public/earth/wuerzburg/ (heights, satellite picture, land cover, buildings).
  python tools/earth/fetch-buildings.py /tmp/buildings.parquet     # Overture Maps (OpenStreetMap and others)
  python tools/earth/build-place.py /tmp/buildings.parquet [lat lon]
Needs numpy, pillow, scipy, rasterio, pyarrow and shapely. Everything is resampled onto flat squares centred on the
place: x east, rows from north to south, metres on the ground (azimuthal equidistant, so bearings and distances from the
centre are right). Sources and licences: README.md, "The real Earth"."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from houses import boxes, save
from river import River
from sources import pack
from squares import WC, heights as heights_at, raster as raster_at

LAT, LON = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (49.79, 9.93)
OUT = 'public/earth/wuerzburg'
S2 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/U/{}/2025/6/S2B_32U{}_20250612_0_L2A/TCI.tif'
os.makedirs(OUT, exist_ok=True)
heights = lambda *a: heights_at((LAT, LON), *a)
raster = lambda *a: raster_at((LAT, LON), *a)


photo = lambda half, n: raster([S2.format(t, t) for t in ('NV', 'NA')], half, n, 3, 1, 1)
cover = lambda half, n: raster([WC.format(t) for t in ('N48E009', 'N48E006', 'N51E009')], half, n, 1)[0].astype(np.uint8)
NEAR, FAR = 8000, 42000
NH, NW = 640, 560          # cells of the two height grids: 25 m, 150 m

river = River((LAT, LON), cover(FAR, 1680)); level = river.level
print('river level %.1f m, shift %.1f .. %.1f m' % (level, (level - river.off).min(), (level - river.off).max()))


def save_height(name, half, n, z):
    h = river.shape(heights(half, n, z), cover(half, n * (4 if half == NEAR else 2)), half, half == NEAR)
    pack(f'{OUT}/{name}.bin', np.round(h * (5 if half == NEAR else 1)))      # steps of 0.2 m and 1 m


save_height('height-near', NEAR, NH, 13)
save_height('height-far', FAR, NW, 11)
for name, half, n, q in (('photo-near', NEAR, 1600, 82), ('photo-far', FAR, 1024, 84)):
    p = photo(half, n); _, i = distance_transform_edt(p.sum(0) < 3, return_indices=True); p = p[:, i[0], i[1]]   # beyond the edge of the satellite's swath: the last colours seen
    Image.fromarray(np.clip(p, 0, 255).astype(np.uint8).transpose(1, 2, 0)).save(f'{OUT}/{name}.jpg', quality=q)

# ---- land cover: 0 other, 1 trees, 2 meadow, 3 field, 4 town, 5 water, 6 shrubs and vines ----------------------------
c = cover(NEAR, 1600); lut = np.zeros(256, np.uint8)
for k, v in {10: 1, 20: 6, 30: 2, 40: 3, 50: 4, 60: 0, 80: 5, 90: 2}.items(): lut[k] = v
pack(f'{OUT}/cover.bin', lut[c])

# start: in the vineyards of the Stein, 1.6 km north of the old town: 90 % of the buildings there and half of the river are in sight
# ---- buildings as oriented boxes -------------------------------------------------------------------------------------
b = boxes(sys.argv[1], (LAT, LON), lambda x, y: max(abs(x), abs(y)) <= NEAR - 60)
save(f'{OUT}/buildings.bin', b)
json.dump({'name': 'Würzburg', 'lat': LAT, 'lon': LON, 'waterM': round(level, 1), 'near': {'halfM': NEAR, 'n': NH, 'stepM': 0.2}, 'far': {'halfM': FAR, 'n': NW, 'stepM': 1}, 'coverN': 1600,
           'start': {'x': -400, 'y': 1850, 'lookAt': [0, 200]}}, open(f'{OUT}/place.json', 'w'))
print(len(b), 'boxes')

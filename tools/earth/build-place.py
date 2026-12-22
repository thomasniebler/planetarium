"""A real place to stand in: public/earth/wuerzburg/ (heights, satellite picture, land cover, buildings).
  python tools/earth/fetch-buildings.py /tmp/buildings.parquet     # Overture Maps (OpenStreetMap and others)
  python tools/earth/build-place.py /tmp/buildings.parquet [lat lon]
Needs numpy, pillow, scipy, rasterio, pyarrow and shapely. Everything is resampled onto flat squares centred on the
place: x east, rows from north to south, metres on the ground (azimuthal equidistant, so bearings and distances from the
centre are right). Sources and licences: README.md, "The real Earth"."""
import json, math, os, sys, zlib
import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, map_coordinates, minimum_filter
from sources import pack
from squares import R, WC, heights as heights_at, raster as raster_at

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

# ---- the river -----------------------------------------------------------------------------------------------------
# The Main falls by about 30 m on its way through the square, in steps at its locks. The page draws open water at one
# level, so the whole landscape is shifted up or down, smoothly, by as much as the river differs from its level here.
nc = 1680; wide = cover(FAR, nc); hw = heights(FAR, nc, 11)
lab, _ = label(gaussian_filter((wide == 80).astype(float), 1.5) > 0.12)
size = np.bincount(lab.ravel()); size[0] = 0
main = (lab == size.argmax()) & (wide == 80)
low = minimum_filter(hw, 7)
_, idx = distance_transform_edt(~main, return_indices=True)
off = gaussian_filter(low[idx[0], idx[1]], 30)
mid = nc // 2; near_r = main[mid - 60:mid + 60, mid - 60:mid + 60]
level = float(np.median(low[mid - 60:mid + 60, mid - 60:mid + 60][near_r]))
print('river level %.1f m, shift %.1f .. %.1f m' % (level, (level - off).min(), (level - off).max()))


def shift(half, n):
    c = (((np.arange(n) + 0.5) / n * 2 - 1) * half / FAR + 1) / 2 * nc - 0.5
    y, x = np.meshgrid(c, c, indexing='ij')
    return map_coordinates(off, [y, x], order=1, mode='nearest') - level, map_coordinates(main.astype(np.float32), [y, x], order=1, mode='nearest')


def save_height(name, half, n, z):
    h = heights(half, n, z); d, m = shift(half, n)
    k = 4 if half == NEAR else 2
    c = cover(half, n * k); w = (c == 80).astype(np.float32).reshape(n, k, n, k).mean((1, 3)) * (gaussian_filter(m, 3 if half == NEAR else 1) > 0.02)
    h = h - d
    wet = w > (0.5 if half == NEAR else 0.35)
    h = np.where(wet, level - 1 - 2.5 * w, np.maximum(h, level + 1.2))
    pack(f'{OUT}/{name}.bin', np.round(h * (5 if half == NEAR else 1)))      # steps of 0.2 m and 1 m
    return h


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
t = pq.read_table(sys.argv[1]).to_pydict(); boxes = []
kx, ky = math.radians(1) * R * math.cos(math.radians(LAT)), math.radians(1) * R
CHURCH = {'church', 'cathedral', 'chapel', 'monastery'}


def split(p, depth):
    """Cut a winding footprint into pieces that rectangles describe well."""
    r = shapely.minimum_rotated_rectangle(p)
    if r.geom_type != 'Polygon': return
    e = np.array(r.exterior.coords)[:4]; u, v = e[1] - e[0], e[2] - e[1]; lu, lv = np.hypot(*u), np.hypot(*v)
    if lu < lv: u, v, lu, lv = v, u, lv, lu
    if lv < 2.5 or p.area < 12: return
    if depth and p.area > 120 and p.area < 0.8 * lu * lv:
        c0, du, dv = e.mean(0), u / lu, v / lv; far = 4 * lu
        half = shapely.Polygon([c0 - dv * far, c0 + dv * far, c0 + dv * far + du * far, c0 - dv * far + du * far])
        for q in (p.intersection(half), p.difference(half)):
            for g in getattr(q, 'geoms', [q]):
                if g.geom_type == 'Polygon': yield from split(g, depth - 1)
        return
    yield *e.mean(0), lu, lv * min(1, p.area / (lu * lv) + 0.1), math.atan2(u[1], u[0]) % math.pi


for geo, height, floors, cls, roof in zip(t['geometry'], t['height'], t['num_floors'], t['class'], t['roof_shape']):
    p = shapely.from_wkb(geo)
    for p in getattr(p, 'geoms', [p]):
        p = shapely.transform(p, lambda a: np.stack([(a[:, 0] - LON) * kx, (a[:, 1] - LAT) * ky], 1))
        area = p.area
        if area < 28 or max(abs(p.centroid.x), abs(p.centroid.y)) > NEAR - 60: continue
        h = height or (floors * 3.1 + 2 if floors else None)
        if not h: h = 20 if cls in CHURCH else 3 if area < 45 or cls in ('garage', 'garages', 'shed', 'carport') else 8.5 if area < 400 else 11
        for x, y, l, w, a in split(p, 4):
            flat = roof == 'flat' or (roof not in ('gabled', 'hipped') and (w > 17 or h < 3.6))
            boxes.append((x, y, l, w, a, h, 2 if cls in CHURCH else 1 if flat else 0))
b = np.array(boxes); rec = np.zeros(len(b), [('x', '<i2'), ('y', '<i2'), ('l', 'u1'), ('w', 'u1'), ('h', 'u1'), ('a', 'u1'), ('k', 'u1'), ('pad', 'u1')])
rec['x'], rec['y'] = np.round(b[:, 0] * 4), np.round(b[:, 1] * 4)
rec['l'], rec['w'], rec['h'] = (np.clip(np.round(b[:, i] * 2), 1, 255) for i in (2, 3, 5))
rec['a'] = np.round(b[:, 4] / math.pi * 256).astype(int) % 256; rec['k'] = b[:, 6]
with open(f'{OUT}/buildings.bin', 'wb') as f: f.write(zlib.compress(rec[np.lexsort((rec['x'], rec['y'] // 400))].tobytes(), 9))
json.dump({'name': 'Würzburg', 'lat': LAT, 'lon': LON, 'waterM': round(level, 1), 'near': {'halfM': NEAR, 'n': NH, 'stepM': 0.2}, 'far': {'halfM': FAR, 'n': NW, 'stepM': 1}, 'coverN': 1600,
           'start': {'x': -400, 'y': 1850, 'lookAt': [0, 200]}}, open(f'{OUT}/place.json', 'w'))
print(len(b), 'boxes')

"""How the land round Würzburg is used, and what is planted there: land.bin (every 5 m), wide/land.bin (every 10 m) and plants.bin
in public/earth/wuerzburg/.
  python tools/earth/fetch-land.py /tmp/land && python tools/earth/build-land.py /tmp/land          # after build-west.py
Needs numpy, scipy, rasterio, pyarrow and shapely. src/earth/land.js reads the files.
A cell of land.bin is one number: kind | direction of the rows << 4 | the parcel's own dice << 9."""
import json, math, sys, zlib
import numpy as np
import pyarrow.parquet as pq
import shapely
from rasterio.features import rasterize
from rasterio.transform import from_origin
from houses import flat
from squares import heights

OUT = 'public/earth/wuerzburg'
info = json.load(open(f'{OUT}/place.json')); AT = (info['lat'], info['lon']); W = info['wide']; NEAR = info['near']['halfM']
WOOD, MEADOW, FIELD, VINES, ORCHARD, SCRUB, LAWN, PLOTS, BARE = range(1, 10)
# later ones lie on top
KINDS = [({'farmland'}, FIELD), ({'meadow', 'grassland', 'greenfield'}, MEADOW), ({'forest', 'wood'}, WOOD), ({'scrub', 'heath', 'shrub', 'shrubbery'}, SCRUB),
         ({'grass', 'park', 'garden', 'village_green', 'recreation_ground', 'cemetery', 'grave_yard', 'golf_course', 'fairway', 'green', 'tee', 'rough', 'pitch', 'camp_site', 'dog_park', 'flowerbed'}, LAWN),
         ({'allotments', 'plant_nursery'}, PLOTS), ({'orchard'}, ORCHARD), ({'vineyard'}, VINES), ({'quarry', 'sand', 'bare_rock', 'scree', 'bunker', 'brownfield', 'construction', 'landfill'}, BARE)]
read = lambda name: pq.read_table(f'{sys.argv[1]}/{name}.parquet').to_pylist()
land, use, things = read('land'), read('land_use'), read('infrastructure')
metres = lambda r: shapely.transform(shapely.from_wkb(r['geometry']), lambda a: flat(a, AT))            # x east, y north
parts = lambda g, kind: [p for p in getattr(g, 'geoms', [g]) if p.geom_type == kind]

# ---- parcels -------------------------------------------------------------------------------------------------------------
HALF, MID, N = 21500, (-13000, 9500), 1720                                       # heights every 25 m, for the way down a slope
h = heights(AT, HALF, N, 12, mid=MID); gy, gx = np.gradient(h, 2 * HALF / N)      # (gy: towards the south)


def rows(p, kind):
    """The angle of the rows, from east towards south: down the slope in a vineyard on a hill, else along the parcel."""
    if kind == VINES:
        x0, y0, x1, y1 = p.bounds; q = [(x, y) for x in np.linspace(x0, x1, 7) for y in np.linspace(y0, y1, 7)]
        q = [(x, y) for x, y in q if p.contains(shapely.Point(x, y))] or [p.representative_point().coords[0]]
        i = [(int((MID[1] + HALF - y) / (2 * HALF / N)), int((x - MID[0] + HALF) / (2 * HALF / N))) for x, y in q]
        u, v = np.mean([gx[k] for k in i if max(k) < N and min(k) >= 0] or [0]), np.mean([gy[k] for k in i if max(k) < N and min(k) >= 0] or [0])
        if math.hypot(u, v) > 0.1: return math.atan2(v, u) % math.pi
    e = np.array(shapely.minimum_rotated_rectangle(p).envelope.exterior.coords if p.area < 1 else shapely.minimum_rotated_rectangle(p).exterior.coords)
    a, b = e[1] - e[0], e[2] - e[1]; d = a if np.hypot(*a) > np.hypot(*b) else b
    return math.atan2(-d[1], d[0]) % math.pi


shapes = []; count = {}
for names, kind in KINDS:
    for r in land + use:
        if r['class'] not in names: continue
        for p in parts(metres(r), 'Polygon'):
            if p.area < 40 or not p.is_valid: continue
            turn = round(rows(p, kind) / math.pi * 32) % 32 if kind in (VINES, FIELD, ORCHARD) else 0
            dice = zlib.crc32(r['id'].encode()) % 128 if kind in (VINES, FIELD, ORCHARD) else 0
            shapes.append((p, kind | turn << 4 | dice << 9)); count[kind] = count.get(kind, 0) + p.area / 1e4
print('ha:', {k: round(v) for k, v in count.items()})


def save(name, x0, z0, w, d, cell):
    a = rasterize(shapes, out_shape=(d // cell, w // cell), transform=from_origin(x0, -z0, cell, cell), fill=0, dtype='uint16')
    # as three bytes for each run of equal cells, much shorter than cell by cell: how many (up to 65535 in two), then what
    f = a.ravel(); cut = np.flatnonzero(np.diff(f)) + 1; at = np.concatenate([[0], cut]); n = np.diff(np.concatenate([at, [f.size]])); v = f[at]
    more = (n - 1) // 65535; v = np.repeat(v, more + 1); k = np.full(v.size, 65535); last = np.cumsum(more + 1) - 1; k[last] = n - more * 65535
    b = np.concatenate([x.astype(np.uint8) for x in (k & 255, k >> 8, v & 255, v >> 8)]).tobytes(); b = zlib.compress(b, 9)
    open(f'{OUT}/{name}.bin', 'wb').write(b); print(name, a.shape, v.size, 'runs', len(b), 'bytes')
    return a.shape


near = save('land', -NEAR, -NEAR, 2 * NEAR, 2 * NEAR, 5)
wide = save('wide/land', W['x0'], W['z0'], W['nx'] * W['cellM'], W['nz'] * W['cellM'], 10)

# ---- single trees, rows of trees and hedges, as points --------------------------------------------------------------------
LEAFY, NEEDLES, FRUIT, HEDGE, BUSH = range(5)
FRUITS = {'Malus', 'Pyrus', 'Prunus', 'Juglans', 'Cydonia', 'Sorbus'}
out = []
inside = lambda x, y: max(abs(x), abs(y)) < NEAR or (W['x0'] < x < W['x0'] + W['nx'] * W['cellM'] and W['z0'] < -y < W['z0'] + W['nz'] * W['cellM'])


def number(s):
    try: return float(str(s).replace(',', '.').split()[0])
    except (ValueError, IndexError): return 0


def along(line, step, kind, size, jitter):
    for k in range(int(line.length / step) + 1):
        p = line.interpolate((k + 0.5) * step); q = zlib.crc32(f'{p.x:.0f} {p.y:.0f}'.encode())
        out.append((p.x + ((q & 255) / 255 - 0.5) * jitter, p.y + ((q >> 8 & 255) / 255 - 0.5) * jitter, kind, size))


for r in land:
    tags = dict(r['source_tags'] or [])
    if r['class'] == 'tree':
        g = metres(r); kind = NEEDLES if tags.get('leaf_type') == 'needleleaved' else FRUIT if tags.get('genus') in FRUITS or tags.get('denotation') in ('orchard', 'agricultural') else LEAFY
        out.append((g.x, g.y, kind, min(40, number(tags.get('height', 0)))))
    elif r['class'] == 'tree_row':
        for l in parts(metres(r), 'LineString'): along(l, 9, NEEDLES if tags.get('leaf_type') == 'needleleaved' else LEAFY, 0, 1)
for r in things:
    if r['class'] != 'hedge': continue
    g = metres(r); high = min(5, number(dict(r['source_tags'] or []).get('height', 0)))
    for l in parts(g, 'LineString') + [p.exterior for p in parts(g, 'Polygon')]: along(l, 1.1, HEDGE, high, 0.2)
out = np.array([o for o in out if inside(o[0], o[1])])
# from the north-west corner on, by squares of 500 m
x, z = np.round((out[:, 0] + 34000) / 0.65), np.round((27000 - out[:, 1]) / 0.65); T = 500 / 0.65
o = np.lexsort((x, z // 12, x // T, z // T)); planes = b''
for a in (x, z, out[:, 2] + 8 * np.round(out[:, 3])):                           # as pack() in sources.py, but steps may go round past 65535
    d = np.diff(a[o].astype(int), prepend=0); d = (d + 32768) % 65536 - 32768; d = np.where(d < 0, -2 * d - 1, 2 * d)
    planes += (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes()
b = zlib.compress(planes, 9); open(f'{OUT}/plants.bin', 'wb').write(b); print(len(b), 'bytes')
print(len(out), 'plants', np.unique(out[:, 2], return_counts=True))
info['land'] = {'cellM': 5, 'nx': near[1], 'wideM': 10, 'wideNx': wide[1], 'plants': len(out), 'stepM': 0.65, 'corner': [-34000, -27000]}
json.dump(info, open(f'{OUT}/place.json', 'w'))

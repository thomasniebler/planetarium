"""Shared by build-place.py and build-west.py: footprints from Overture Maps (fetch-buildings.py) as oriented boxes."""
import math, zlib
import numpy as np
import pyarrow.parquet as pq
import shapely
from squares import R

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


def boxes(path, at, keep):
    """x east, y north of the place's middle, length, width, angle, height, kind (0 pitched roof, 1 flat, 2 church).
    keep(x, y): is a building with its middle there wanted?"""
    t = pq.read_table(path).to_pydict(); out = []; north = math.radians(1) * R
    for geo, height, floors, cls, roof in zip(t['geometry'], t['height'], t['num_floors'], t['class'], t['roof_shape']):
        p = shapely.from_wkb(geo)
        for p in getattr(p, 'geoms', [p]):
            p = shapely.transform(p, lambda a: flat(a, at))
            area = p.area
            if area < 28 or not keep(p.centroid.x, p.centroid.y): continue
            h = height or (floors * 3.1 + 2 if floors else None)
            if not h: h = 20 if cls in CHURCH else 3 if area < 45 or cls in ('garage', 'garages', 'shed', 'carport') else 8.5 if area < 400 else 11
            for x, y, l, w, a in split(p, 4):
                low = roof == 'flat' or (roof not in ('gabled', 'hipped') and (w > 17 or h < 3.6))
                out.append((x, y, l, w, a, h, 2 if cls in CHURCH else 1 if low else 0))
    return np.array(out)


def flat(a, at):
    """Longitudes and latitudes → metres east and north of the place, as in squares.py (azimuthal equidistant)."""
    la, lo = np.radians(a[:, 1]), np.radians(a[:, 0] - at[1]); l0 = math.radians(at[0])
    d = np.arccos(np.clip(math.sin(l0) * np.sin(la) + math.cos(l0) * np.cos(la) * np.cos(lo), -1, 1))
    az = np.arctan2(np.sin(lo) * np.cos(la), math.cos(l0) * np.sin(la) - math.sin(l0) * np.cos(la) * np.cos(lo))
    return np.stack([R * d * np.sin(az), R * d * np.cos(az)], 1)


def save(path, b, mid=(0, 0)):
    """mid: metres east and north of the place that x and y are counted from in the file. An eighth column: the height of the eaves,
    if it was measured; what is in the seventh then says readHouses (src/earth/data.js)"""
    rec = np.zeros(len(b), [('x', '<i2'), ('y', '<i2'), ('l', 'u1'), ('w', 'u1'), ('h', 'u1'), ('a', 'u1'), ('k', 'u1'), ('e', 'u1')])
    rec['x'], rec['y'] = np.round((b[:, 0] - mid[0]) * 4), np.round((b[:, 1] - mid[1]) * 4)
    rec['l'], rec['w'], rec['h'] = (np.clip(np.round(b[:, i] * 2), 1, 255) for i in (2, 3, 5))
    rec['a'] = np.round(b[:, 4] / math.pi * 256).astype(int) % 256; rec['k'] = b[:, 6]
    if b.shape[1] > 7: rec['e'] = np.clip(np.round(b[:, 7] * 4), 0, 255)
    data = zlib.compress(rec[np.lexsort((rec['x'], rec['y'] // 400))].tobytes(), 9)
    with open(path, 'wb') as f: f.write(data)
    return len(data)

"""Würzburg and the country around it with Bavaria's official 3D buildings (LoD2) instead of guessed heights and roofs.
  python tools/earth/fetch-lod2.py /tmp/lod2 532 574 5486 5524
  python tools/earth/build-houses.py /tmp/lod2 /tmp/near.parquet /tmp/west.parquet     # after build-place.py and build-west.py
Needs pyproj besides what those need. Writes buildings.bin and wide/i_j.bin anew (boxes, for far away and for the car; houses that
only Overture Maps has are kept, such as those in Wertheim, which is not in Bavaria) and shapes/i_j.bin: the outlines, walls and
roofs as measured, in squares of 2 km, "i,j" is the one from (2 i, 2 j) km on, east and south. Adds "shapes" to place.json.

A square, deflated: how many houses, corners, rings, corners of rings (uint32 each); then one column after the other:
  houses   x, z (int16, 5 cm, from the square's middle), number of corners, of rings (uint16), use (uint8, see USE), roof type (uint8, the
           official code / 100)
  corners  x, z (int16), y (uint16), 2 cm, from the house's middle and from the ground
  rings    number of corners (uint16), what (uint8: 0 roof, 1 hole in the roof before it, 2 wall), up to where a neighbour covers that
           wall (uint8, 25 cm, 255: all of it)
  rings' corners (uint16, which of the house's)
"""
import glob, json, math, os, re, sys, zlib
from multiprocessing import Pool
import numpy as np
import pyproj, shapely
from houses import boxes, flat, save, split

OUT = 'public/earth/wuerzburg'; TILE = 2000
info = json.load(open(f'{OUT}/place.json')); AT = (info['lat'], info['lon'])
NEAR = info['near']['halfM']; W = info['wide']; X0, Z0 = W['x0'], W['z0']; X1, Z1 = X0 + W['nx'] * W['cellM'], Z0 + W['nz'] * W['cellM']
OTHER, HOME, TRADE, GARAGE, PUBLIC, CHURCH, CANOPY, STONE, PALACE = range(9)      # USE


def use(code):
    """The official register's use of a building (ALKIS: object type and function) → one of the above, None: not a building"""
    kind, fn = code // 10000, code % 10000
    if kind == 31001:
        if fn in (2463, 2465): return GARAGE
        if fn in (3031, 3038): return PALACE
        if fn in (3040, 3041, 3042, 3043, 3046, 3047): return CHURCH
        return {1: HOME, 2: TRADE, 3: PUBLIC}.get(fn // 1000, OTHER)
    if kind == 51009 and fn == 1610: return CANOPY
    if kind in (51001, 51007) or (kind == 51009 and fn == 1700): return STONE
    return None if kind in (53001, 53009, 52003) else TRADE if kind == 51003 else OTHER


def read(path):
    """[use, roof type, height of the ground, footprint, [(kind, is it a hole?, corners east, north, up)]]"""
    d = np.load(path); P = d['points'].copy(); out = []
    if not len(P): return out
    lon, lat = pyproj.Transformer.from_crs(25832, 4326, always_xy=True).transform(P[:, 0], P[:, 1])
    P[:, :2] = flat(np.stack([lon, lat], 1), AT); p = r = 0
    for roof, code, n in d['houses']:
        rings = []
        for kind, hole, count in d['rings'][r:r + n]: rings.append((chr(kind), hole, P[p:p + count])); p += count
        r += n; what = use(int(code)); ground = [q for q in rings if q[0] == 'G']
        if what is None or not ground or not any(q[0] == 'R' for q in rings): continue
        shell = [q[2][:, :2] for q in ground if not q[1]]; holes = [q[2][:, :2] for q in ground if q[1]]
        foot = shapely.make_valid(shapely.Polygon(shell[0], holes) if len(shell) == 1 else shapely.union_all([shapely.make_valid(shapely.Polygon(s)) for s in shell]))
        if foot.area < 5: continue
        out.append((what, int(roof), ground[0][2][0, 2], foot, [q for q in rings if q[0] in 'RW']))
    # what a palace consists of is entered one by one, some of it as offices or a museum
    grand = shapely.union_all([h[3].buffer(0.3) for h in out if h[0] == PALACE])
    for k, h in enumerate(out):
        if h[0] in (PUBLIC, OTHER, HOME) and max(q[2][:, 2].max() for q in h[4]) - h[2] > 15 and h[3].intersects(grand): out[k] = (PALACE, *h[1:])
    return out


def inside(x, z):
    return max(abs(x), abs(z)) <= NEAR - 60 or (X0 + 300 < x < X1 - 300 and Z0 + 300 < z < Z1 - 300)


def simple(rings, pts):
    """Leaves out the corners that lie on a straight line in every ring they are in."""
    at = {}
    for i, r in enumerate(rings):
        for v in r: at.setdefault(v, []).append(i)
    for v, own in at.items():
        ok = True
        for i in own:
            r = rings[i]; k = r.index(v)
            if len(r) < 4: ok = False; break
            a, b, c = pts[r[k - 1]], pts[v], pts[r[(k + 1) % len(r)]]
            d = (c[0] - a[0], c[1] - a[1], c[2] - a[2]); e = (b[0] - a[0], b[1] - a[1], b[2] - a[2]); L = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
            t = (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / L if L else -1
            if not 0 < t < 1 or sum((e[j] - t * d[j]) ** 2 for j in range(3)) > 2.25e-4 * 2500: ok = False; break      # (1.5 cm; in units of 2 cm)
        if ok:
            for i in own: rings[i].remove(v)


def walls(house, i, tree, eaves, top, ground):
    """For each wall: up to where a neighbour's house covers it, m above the ground"""
    out = []; pts = []; own = []
    for kind, _, p in house[4]:
        if kind != 'W': continue
        q = np.roll(p, -1, 0); n = np.array([((p[:, 1] - q[:, 1]) * (p[:, 2] + q[:, 2])).sum(), ((p[:, 2] - q[:, 2]) * (p[:, 0] + q[:, 0])).sum()]); size = np.hypot(*n) or 1
        t = np.array([-n[1], n[0]]) / size; s = p[:, :2] @ t; mid = p[0, :2] - t * s[0]
        for f in (0.15, 0.5, 0.85): pts.append(mid + t * (s.min() + f * (s.max() - s.min())) + n / size * 0.3)
        own.append(p[:, 2].max())
    if not own: return []
    hit = np.full(len(pts), -1.0)
    for a, b in zip(*tree.query(shapely.points(pts), predicate='within')):
        if b != i: hit[a] = max(hit[a], (top[b] if eaves[b] > min(eaves[i] - 0.7, own[a // 3] - 0.7) else eaves[b]) - ground[i])
    for k, high in enumerate(own):
        h = np.sort(hit[3 * k:3 * k + 3])[1]; out.append(0 if h <= 0 else 255 if h > high - ground[i] - 0.3 else min(254, round(h * 4)))
    return out


def square(job):
    """The houses of a file of the register: their shapes by square, and boxes"""
    path, first = job; houses = read(path); shapes = {}; box = []
    for k, h in enumerate(houses):
        what, roof, g, foot, rings = h; c = foot.centroid; x, y = c.x, c.y
        if not inside(x, -y): continue
        cover = iter(walls(h, first + k, TREE, EAVES, TOP, GROUND)); pts = {}; own = []; kinds = []; covers = []
        for kind, hole, p in rings:
            if kind == 'R' and not hole and ((p[:, 0] - np.roll(p[:, 0], -1)) * (p[:, 1] + np.roll(p[:, 1], -1))).sum() < 0: p = p[::-1]      # (a few are entered upside down)
            q = np.round((p - (x, y, g)) * 50).astype(int); r = []
            for v in map(tuple, q.tolist()):
                j = pts.setdefault(v, len(pts))
                if not r or r[-1] != j: r.append(j)
            if len(r) > 1 and r[0] == r[-1]: r.pop()
            much = next(cover) if kind == 'W' else 0
            if len(set(r)) < 3: continue
            own.append(r if len(set(r)) == len(r) else r); kinds.append(2 if kind == 'W' else 1 if hole else 0); covers.append(much)
        P = list(pts); simple(own, P) if all(len(set(r)) == len(r) for r in own) else None
        ok = [j for j, r in enumerate(own) if len(r) > 2]; names = {}
        idx = [[names.setdefault(v, len(names)) for v in own[j]] for j in ok]; P = np.array([P[v] for v in names])
        if not len(P) or np.abs(P[:, :2]).max() > 32000: continue
        i, j = math.floor(x / TILE), math.floor(-y / TILE); mx, mz = (i + 0.5) * TILE, (j + 0.5) * TILE
        shapes.setdefault((i, j), []).append((round((x - mx) * 20), round((-y - mz) * 20), what, roof // 100, P, [kinds[j] for j in ok], [covers[j] for j in ok], idx))
        if foot.area < 28: continue
        tops = np.concatenate([p for kind, _, p in rings if kind == 'R']); at = shapely.points(tops[:, :2])
        for part in getattr(foot, 'geoms', [foot]):
            if part.geom_type != 'Polygon': continue
            for bx, by, l, w, a in split(part, 4):
                u, v = (tops[:, 0] - bx) * math.cos(a) + (tops[:, 1] - by) * math.sin(a), -(tops[:, 0] - bx) * math.sin(a) + (tops[:, 1] - by) * math.cos(a)
                z = tops[(np.abs(u) < l / 2 + 0.6) & (np.abs(v) < w / 2 + 0.6), 2] - g
                if not len(z): z = tops[:, 2] - g
                high, low = z.max(), max(z.min(), 0.3 * z.max()); kind = 1 if high - low < 0.9 else 2 if what == CHURCH else 0
                box.append((bx, by, l, w, a, high, kind + 8 * what + (128 if roof == 3200 else 0), high if kind == 1 else low))
    return shapes, box


def write(path, own):
    own = sorted(own, key=lambda h: (h[1] // 2000, h[0])); col = lambda t, a: np.asarray(a, dtype=t).tobytes()
    P = np.concatenate([h[4] for h in own]); kinds = [k for h in own for k in h[5]]; covers = [c for h in own for c in h[6]]; idx = [r for h in own for r in h[7]]; flatten = [v for r in idx for v in r]
    data = b''.join([col('<u4', [len(own), len(P), len(idx), len(flatten)]), *(col('<i2', [h[k] for h in own]) for k in (0, 1)), col('<u2', [len(h[4]) for h in own]), col('<u2', [len(h[7]) for h in own]),
        col('<i2', P[:, 0]), col('<i2', -P[:, 1]), col('<u2', np.clip(P[:, 2], 0, 65535)), col('<u2', [len(r) for r in idx]), col('<u2', flatten),
        col('u1', [h[2] for h in own]), col('u1', [h[3] for h in own]), col('u1', kinds), col('u1', covers)])
    data = zlib.compress(data, 9)
    with open(path, 'wb') as f: f.write(data)
    return len(data)


def brief(path):
    return [(h[2], min(p[:, 2].min() for k, _, p in h[4] if k == 'R'), max(p[:, 2].max() for k, _, p in h[4] if k == 'R'), h[3]) for h in read(path)]


if __name__ == '__main__':
    files = sorted(glob.glob(f'{sys.argv[1]}/*.npz'))
    with Pool(4) as pool: all_ = pool.map(brief, files, 1)
    first = np.concatenate([[0], np.cumsum([len(a) for a in all_])]); feet = [h[3] for a in all_ for h in a]
    GROUND, EAVES, TOP = (np.array([h[k] for a in all_ for h in a]) for k in range(3)); TREE = shapely.STRtree(feet); print(len(feet), 'official buildings')
    shapes, box = {}, []
    with Pool(4) as pool:
        for s, b in pool.imap_unordered(square, list(zip(files, first)), 1):
            box += b
            for k, l in s.items(): shapes.setdefault(k, []).extend(l)
    os.makedirs(f'{OUT}/shapes', exist_ok=True)
    for f in glob.glob(f'{OUT}/shapes/*.bin'): os.remove(f)
    size = sum(write(f'{OUT}/shapes/{i}_{j}.bin', l) for (i, j), l in shapes.items())
    print(sum(len(l) for l in shapes.values()), 'shapes in', len(shapes), 'squares,', size // 1000, 'kB')
    # what only Overture Maps has: 4 is for "there is no measured shape"
    more = []
    for path, keep in ((sys.argv[2], lambda x, y: max(abs(x), abs(y)) <= NEAR - 60), (sys.argv[3], lambda x, y: max(abs(x), abs(y)) > NEAR - 60 and inside(x, -y))):
        b = boxes(path, AT, keep); c, s = np.cos(b[:, 4]), np.sin(b[:, 4]); l, w = b[:, 2] / 2, b[:, 3] / 2
        quad = shapely.polygons(np.stack([np.stack([b[:, 0] + u * l * c - v * w * s, b[:, 1] + u * l * s + v * w * c], 1) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1))
        free = np.ones(len(b), bool); free[np.unique(TREE.query(quad, predicate='intersects')[0])] = False
        b = b[free]; more.append(np.column_stack([b[:, :6], b[:, 6] + 4, np.zeros(len(b))])); print(len(b), 'boxes from Overture Maps')
    b = np.concatenate([np.array(box), *more]); near = np.maximum(np.abs(b[:, 0]), np.abs(b[:, 1])) <= NEAR - 60; save(f'{OUT}/buildings.bin', b[near]); b = b[~near]
    T = W['tileM']; at = np.floor(np.stack([b[:, 0], -b[:, 1]], 1) / T).astype(int); W['tiles'] = {}
    for f in glob.glob(f'{OUT}/wide/*_*.bin'):
        if re.search(r'/-?\d+_-?\d+\.bin$', f): os.remove(f)
    for i, j in np.unique(at, axis=0):
        own = b[(at == (i, j)).all(1)]; save(f'{OUT}/wide/{i}_{j}.bin', own, ((i + 0.5) * T, -(j + 0.5) * T)); W['tiles'][f'{i},{j}'] = len(own)
    info['shapes'] = {'tileM': TILE, 'tiles': {f'{i},{j}': len(l) for (i, j), l in sorted(shapes.items())}}
    json.dump(info, open(f'{OUT}/place.json', 'w')); print(near.sum(), 'boxes near,', len(b), 'in the wide country')

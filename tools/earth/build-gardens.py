"""The gardens round Würzburg: public/earth/wuerzburg/gardens/i_j.bin, in the squares of build-houses.py.
  python tools/earth/build-gardens.py /tmp/lod2 /tmp/land          # after build-houses.py and build-ways.py; /tmp/land: from fetch-land.py
Measured are the houses (LoD2), the streets, what the land is used for, and some walls and fences (OpenStreetMap by way of Overture Maps).
Made up is the rest: every home gets the ground that is nearer to it than to the next building, up to 16 m away and up to the street;
what stands on its border, the drive, the path to the door, the trees and the shrubs.

A square, deflated: how many fences, drives and plants (uint32 each); then one column after the other, places in 5 cm from the
square's middle (int16):
  fences  x, z of one end, x, z of the other, kind (uint8: 0 hedge, 1 metal, 2 wood, 3 wall; + 8: mapped, not made up), height (uint8, dm)
  drives  the same without the height, kind: 0 path, 1 drive; + 2: gravel, + 4: slabs
  plants  x, z, kind (uint8, PLANT in src/earth/land.js), height (uint8, dm)"""
import glob, importlib, json, math, os, sys, zlib
from multiprocessing import Pool
import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely import STRtree
from houses import flat

H = importlib.import_module('build-houses'); OUT, TILE, AT = H.OUT, H.TILE, H.AT
REACH = 16; HEDGE, METAL, WOOD, WALL, NONE = range(5)
OPEN = {'farmland', 'meadow', 'orchard', 'vineyard', 'pitch', 'playground', 'allotments', 'park', 'cemetery', 'school', 'kindergarten', 'forest', 'wood', 'grave_yard', 'track', 'plaza', 'pedestrian', 'hospital', 'university', 'industrial', 'railway', 'commercial', 'retail', 'recreation_ground', 'village_green', 'construction', 'quarry', 'garages', 'scrub'}


def streets():
    """[(ground a street takes up)]: from the files that src/earth/ways.js reads"""
    out = []
    for name in ('ways.bin', 'wide/ways.bin'):
        b = zlib.decompress(open(f'{OUT}/{name}', 'rb').read()); n, e, _, r, s = np.frombuffer(b, '<u4', 5); o = 20 + 8 * int(e)
        first = np.frombuffer(b, '<i4', 2 * e, o).reshape(-1, 2); o += 8 * int(e) + 8 * int(r) + 8 * int(s); count = np.frombuffer(b, '<i2', e, o); o += 2 * int(e)
        d = np.frombuffer(b, '<i2', 2 * int((count - 1).sum()), o).reshape(-1, 2); o += d.nbytes + 2 * int(r)
        kind, flags, width = (np.frombuffer(b, 'u1', e, o + k * int(e)) for k in range(3)); at = 0
        for i in range(e):
            m = int(count[i]) - 1; p = np.vstack([first[i], first[i] + np.cumsum(d[at:at + m], 0)]) / 4; at += m
            if m < 1 or flags[i] & 2 or kind[i] == 16: continue
            out.append((shapely.LineString(p), 4 if kind[i] == 15 else width[i] / 20 + (2 if kind[i] < 7 else 0.4), kind[i] < 12))
    return out


def mapped(src):
    """what the land is used for, where no gardens are; and walls and fences → [line, kind, height]"""
    place = lambda g: shapely.transform(shapely.from_wkb(g), lambda a: flat(a, AT) * (1, -1)); land, bars = [], []
    for f in ('land_use', 'land'):
        t = pq.read_table(f'{src}/{f}.parquet', columns=['geometry', 'class']).to_pydict()
        for g, c in zip(t['geometry'], t['class']):
            if c in OPEN: g = place(g); land.append(g) if 'Polygon' in g.geom_type else None
    t = pq.read_table(f'{src}/infrastructure.parquet', columns=['geometry', 'class', 'source_tags']).to_pydict()
    for g, c, tags in zip(t['geometry'], t['class'], t['source_tags']):
        if c not in ('wall', 'fence', 'retaining_wall'): continue
        g = place(g); tags = dict(tags or ()); g = g.boundary if 'Polygon' in g.geom_type else g
        if 'LineString' not in g.geom_type: continue
        try: high = float(str(tags.get('height', '')).replace('m', '').replace(',', '.'))
        except ValueError: high = {'wall': 1.6, 'fence': 1.3, 'retaining_wall': 1.0}[c]
        bars.append((g, (WOOD if tags.get('fence_type') in ('wood', 'split_rail', 'pole') else METAL) if c == 'fence' else WALL, min(6, max(0.4, high))))
    return land, bars


def straight(line, most=60):
    c = np.array(line.coords)[:, :2]; return [(*a, *b) for a, b in zip(c, c[1:]) if 0.3 < math.hypot(*(b - a)) < 3000]


def square(k):
    i, j = k; x0, z0 = i * TILE, j * TILE; mine = shapely.box(x0, z0, x0 + TILE, z0 + TILE); around = shapely.box(x0 - 60, z0 - 60, x0 + TILE + 60, z0 + TILE + 60)
    ids = sorted(BUILT.query(around, predicate='intersects')); fences, drives, plants = [], [], []
    streets_ = [LINES[s] for s in ROADS.query(around, predicate='intersects')]
    road = shapely.union_all([l.buffer(w, cap_style='flat' if w > 2 else 'round', quad_segs=2) for l, w, _ in streets_]) if streets_ else shapely.Polygon(); walked = shapely.union_all([l.buffer(w + 0.7, quad_segs=2) for l, w, c in streets_ if c]) if streets_ else shapely.Polygon()
    shapely.prepare(road); shapely.prepare(walked)
    # who owns which ground: the building that is nearest
    pts, own = [], []
    for b in ids:
        p = FEET[b].buffer(-0.15); p = p if not p.is_empty else FEET[b]
        for g in getattr(p, 'geoms', [p]):
            if g.geom_type != 'Polygon': continue
            c = shapely.get_coordinates(shapely.segmentize(g.exterior, 2.5))[:-1]; pts.append(c); own += [b] * len(c)
    homes = [b for b in ids if USE[b] == H.HOME and AREA[b] > 45 and mine.contains(shapely.centroid(FEET[b]))]
    if homes:
        # sheds and garages belong to the home next to them
        tree = STRtree([FEET[b] for b in ids if USE[b] == H.HOME and AREA[b] > 45]); big = [b for b in ids if USE[b] == H.HOME and AREA[b] > 45]; lord = {b: b for b in ids}
        for b in ids:
            if USE[b] in (H.GARAGE, H.TRADE, H.OTHER, H.CANOPY, H.HOME) and AREA[b] < (45 if USE[b] == H.HOME else 75):
                q = tree.nearest(FEET[b]); lord[b] = big[q] if FEET[big[q]].distance(FEET[b]) < 12 else b
        pts = np.round(np.concatenate(pts), 3); pts, first = np.unique(pts, axis=0, return_index=True); own = np.array([lord[b] for b in own])[first]
        cells = shapely.get_parts(shapely.voronoi_polygons(shapely.MultiPoint(pts), extend_to=around, ordered=True)); by = {}
        for q, b in enumerate(own): by.setdefault(b, []).append(q)
        plots = {}
        for b in big:
            if b not in by or DENSE[b]: continue
            q = shapely.coverage_union_all(cells[by[b]]).intersection(FEET[b].buffer(REACH, join_style='mitre', mitre_limit=1.5))
            for o in LAND.query(q, predicate='intersects'): q = q.difference(LANDS[o].buffer(0.3)) if AREA_L[o] > 60 else q
            q = q.difference(road); parts = [g for g in getattr(q, 'geoms', [q]) if g.geom_type == 'Polygon' and g.distance(FEET[b]) < 0.5]
            if parts: plots[b] = max(parts, key=lambda g: g.area).simplify(0.5)
        keys = list(plots); near = STRtree([plots[b] for b in keys]); mapped_ = [BARS[q][0] for q in BARTREE.query(around, predicate='intersects')]; mapped_ = shapely.union_all(mapped_).buffer(1.6) if mapped_ else shapely.Polygon(); shapely.prepare(mapped_)
        homes = set(homes)
        for b in keys:
            if b not in homes: continue
            q = plots[b]; R = np.random.default_rng(int(abs(FEET[b].centroid.x) * 40) * 100003 + int(abs(FEET[b].centroid.y) * 40)); flats = AREA[b] > 330 or HIGH[b] > 13
            around_ = [o for o in BUILT.query(q.buffer(1), predicate='intersects')]; walls = shapely.union_all([FEET[o] for o in around_]); shapely.prepare(walls); lines = []
            # its border, piece by piece: at the street, next to a neighbour or towards the open country
            ring = shapely.segmentize(shapely.remove_repeated_points(q.exterior, 0.2), 3); c = np.array(ring.coords); ccw = ring.is_ccw; pieces = []
            for a, e in zip(c, c[1:]):
                l = math.hypot(*(e - a))
                if l < 0.05: continue
                n = np.array([(e - a)[1], -(e - a)[0]]) / l * (1 if ccw else -1); m = (a + e) / 2; out = shapely.Point(m + n * 0.9); what = 'back'
                if road.contains(out): what = 'front' if walked.contains(out) else 'back'
                else:
                    for o in near.query(out, predicate='within'):
                        if keys[o] != b: what = 'side' if b < keys[o] or keys[o] not in homes and not mine.contains(shapely.Point(m)) else 'theirs'
                pieces.append((what, a, e))
            front = [shapely.LineString([a, e]) for w, a, e in pieces if w == 'front' and walls.distance(shapely.LineString([a, e])) > 0.4]; strips = []
            if front:
                F = shapely.union_all(front)
                def lead(start, wide, kind):
                    p, e = shapely.shortest_line(start, F).coords; l = math.hypot(e[0] - p[0], e[1] - p[1])
                    if not 0.8 < l < 26: return False
                    line = shapely.LineString([p, (e[0] + (e[0] - p[0]) / l * 0.8, e[1] + (e[1] - p[1]) / l * 0.8)])
                    if walls.buffer(-0.3).intersects(line.buffer(wide / 2 - 0.3)): return False
                    strips.append((line, wide, kind)); return True
                stones = [0, 0, 2, 4][R.integers(4)]; sheds = sorted((FEET[o] for o in around_ if o != b and lord.get(o) == b and 11 < AREA[o] < 75), key=lambda g: g.distance(F)); drive = False
                for s in sheds[:2]:
                    drive = lead(shapely.centroid(s).buffer(0.1), 2.9, 1 + stones) if s.distance(F) < 0.8 else lead(s, 2.9, 1 + stones)
                    if drive: break
                if not drive and not flats and R.random() < 0.55:       # a place for the car beside the house
                    e = shapely.minimum_rotated_rectangle(FEET[b]).buffer(1.9, join_style='mitre').exterior; spots = [shapely.Point(p) for p in e.coords[:-1]]; spots = [p for p in spots if q.contains(p) and walls.distance(p) > 1.5]
                    if spots: lead(min(spots, key=lambda p: p.distance(F)), 2.7, 1 + stones)
                if all(l.distance(FEET[b]) > 2.5 for l, *_ in strips) or R.random() < 0.6: lead(FEET[b], 1.3, 0 + (4 if stones != 4 else 0))
            gaps = shapely.union_all([l.buffer(w / 2 + 0.1, cap_style='square') for l, w, _ in strips]) if strips else shapely.Polygon()
            style = {'front': R.choice(5, p=[0.3, 0.14, 0.16, 0.2, 0.2]), 'side': R.choice(5, p=[0.42, 0.26, 0.08, 0.02, 0.22]), 'back': R.choice(5, p=[0.5, 0.28, 0.12, 0, 0.1])}
            high = {'front': [1.0 + 0.7 * R.random(), 1.1, 0.95, 0.5 + 0.5 * R.random()], 'side': [1.3 + 0.7 * R.random(), 1.2, 1.1, 0.8], 'back': [1.5 + 0.7 * R.random(), 1.3, 1.2, 1]}
            if not flats:
                for what in ('front', 'side', 'back'):
                    if style[what] == NONE: continue
                    g = [shapely.LineString([a, e]) for w, a, e in pieces if w == what]
                    if not g: continue
                    g = shapely.line_merge(shapely.union_all(g)).difference(shapely.union_all([gaps, walls.buffer(0.35), mapped_])).simplify({'front': 0.35, 'side': 2.2, 'back': 1.2}[what])      # (borders between neighbours are straight)
                    for l in getattr(g, 'geoms', [g]):
                        if l.geom_type == 'LineString' and l.length > 1: fences += [(*s, style[what], high[what][style[what]]) for s in straight(l)]
            drives += [(*l.coords[0], *l.coords[-1], kind) for l, _, kind in strips]
            # trees and shrubs, away from the walls and the drive
            free = q.buffer(-1.2).difference(walls.buffer(3.4)).difference(gaps.buffer(1)); n = min(8, R.poisson(free.area / 105)) if free.area > 12 else 0; spots = []
            low = q.buffer(-0.7).difference(walls.buffer(0.9)).difference(gaps.buffer(0.5)); bushes = min(8, R.poisson(low.area / 65)) if low.area > 6 else 0
            for much, ground, tree in ((n, free, True), (bushes, low, False)):
                if not much: continue
                u = ground.bounds; shapely.prepare(ground)
                for _ in range(much * 8):
                    p = (u[0] + R.random() * (u[2] - u[0]), u[1] + R.random() * (u[3] - u[1]))
                    if not much or not ground.contains(shapely.Point(p)) or any(math.hypot(p[0] - s[0], p[1] - s[1]) < (5 if tree and s[2] else 1.6) for s in spots): continue
                    much -= 1; spots.append((*p, tree)); d = R.random()
                    plants.append((*p, (2 if d < 0.4 else 0 if d < 0.85 else 1) if tree else 3, (3.5 + 2.5 * R.random() if d < 0.4 else 6 + 8 * R.random() ** 1.6) if tree else 0.9 + 1.4 * R.random()))
    for o in BARTREE.query(mine, predicate='intersects'):
        g, kind, h = BARS[o]; g = shapely.line_merge(g.intersection(mine)).simplify(0.2) if g.geom_type != 'LineString' or not mine.contains(g) else g.simplify(0.2)
        for l in getattr(g, 'geoms', [g]):
            if l.geom_type == 'LineString': fences += [(*s, kind + 8, h) for s in straight(l)]
    if not fences and not drives and not plants: return k, 0, 0, 0, 0
    mid = np.array([x0 + TILE / 2, z0 + TILE / 2]); cols = [np.array([len(fences), len(drives), len(plants)], '<u4').tobytes()]
    def put(rows, n, tail):
        a = np.array(rows, float).reshape(len(rows), n + len(tail))
        if len(a): a = a[np.lexsort((a[:, 0], a[:, 1] // 50))]
        for c in range(n): cols.append(np.clip(np.round((a[:, c] - mid[c % 2]) * 20), -32767, 32767).astype('<i2').tobytes())
        for c, f in enumerate(tail): cols.append(np.clip(np.round(a[:, n + c] * f), 0, 255).astype('u1').tobytes())
    put(fences, 4, (1, 10)); put(drives, 4, (1,)); put(plants, 2, (1, 10)); data = zlib.compress(b''.join(cols), 9)
    with open(f'{OUT}/gardens/{i}_{j}.bin', 'wb') as f: f.write(data)
    return k, len(fences), len(drives), len(plants), len(data)


def brief(path): return [(shapely.transform(h[3], lambda a: a * (1, -1)), h[0], max(p[:, 2].max() for q, _, p in h[4] if q == 'R') - h[2]) for h in H.read(path)]


if __name__ == '__main__':
    with Pool(4) as pool: all_ = [h for a in pool.map(brief, sorted(glob.glob(f'{sys.argv[1]}/*.npz')), 1) for h in a]
    FEET, USE, HIGH = [h[0] for h in all_], np.array([h[1] for h in all_]), np.array([h[2] for h in all_]); AREA = shapely.area(FEET); BUILT = STRtree(FEET)
    # no gardens where a third of the ground is built on, as in findCores (src/earth/facade.js)
    mid = shapely.get_coordinates(shapely.centroid(FEET)); from scipy.spatial import cKDTree
    T = cKDTree(mid); DENSE = np.array([AREA[q].sum() > 0.3 * math.pi * 70 ** 2 for q in T.query_ball_point(mid, 70)])
    LINES = streets(); ROADS = STRtree([l for l, *_ in LINES]); LANDS, BARS = mapped(sys.argv[2]); LANDS = list(shapely.make_valid(LANDS)); LAND = STRtree(LANDS); AREA_L = shapely.area(LANDS); BARTREE = STRtree([g for g, *_ in BARS]); print(len(FEET), 'buildings', len(LINES), 'streets', len(LANDS), 'areas', len(BARS), 'walls and fences', flush=True)
    os.makedirs(f'{OUT}/gardens', exist_ok=True); info = json.load(open(f'{OUT}/place.json')); todo = [tuple(map(int, k.split(','))) for k in info['shapes']['tiles']]
    if len(sys.argv) > 3: print(square(tuple(map(int, sys.argv[3].split(','))))); sys.exit()
    for f in glob.glob(f'{OUT}/gardens/*.bin'): os.remove(f)
    with Pool(4) as pool: done = [r for r in pool.imap_unordered(square, todo, 1) if r[4]]
    info['gardens'] = {'tileM': TILE, 'tiles': {f'{i},{j}': n for (i, j), n, *_ in sorted(done)}}; json.dump(info, open(f'{OUT}/place.json', 'w'))
    print([sum(r[c] for r in done) for c in (1, 2, 3, 4)], 'fences, drives, plants, bytes')

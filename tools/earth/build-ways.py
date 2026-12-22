"""Streets, tracks, the river's course, lamps and benches of a place for src/earth/ways.js:
python build-ways.py WAYSDIR(from fetch-ways.py) OUT(folder of the place)"""
import collections, heapq, json, math, struct, sys, zlib
import numpy as np, pyarrow.parquet as pq, shapely, shapely.ops

SRC, OUT = sys.argv[1:3]
info = json.load(open(f'{OUT}/place.json')); LAT, LON, HALF = info['lat'], info['lon'], info['near']['halfM']
R = 6371000; kx, ky = math.radians(1) * R * math.cos(math.radians(LAT)), math.radians(1) * R
flat = lambda g: shapely.transform(g, lambda a: np.stack([(a[:, 0] - LON) * kx, (LAT - a[:, 1]) * ky], 1))     # x east, z south, m
read = lambda n: pq.read_table(f'{SRC}/{n}.parquet').to_pylist()

# class: number, usual width (m), usual speed (km/h). The order is that of CLASSES in ways.js
CLASS = {'motorway': (0, 11, 120), 'trunk': (1, 9, 80), 'primary': (2, 8.5, 50), 'secondary': (3, 7.5, 50), 'tertiary': (4, 6.5, 50), 'unclassified': (5, 5.5, 50), 'residential': (6, 5.5, 30),
         'living_street': (7, 5, 10), 'service': (8, 3.6, 15), 'pedestrian': (9, 6, 0), 'footway': (10, 2, 0), 'cycleway': (11, 2.4, 0), 'path': (12, 1.6, 0), 'steps': (13, 2, 0), 'track': (14, 2.8, 0),
         'standard_gauge': (15, 3, 100), 'tram': (16, 2.6, 35)}
BRIDGE, TUNNEL, ONE_WAY, PAVED_STONE, LOOSE = 1, 2, 4, 8, 16

nodes, xz, edges = {}, [], []
def node(key, p):
    if key not in nodes: nodes[key] = len(xz); xz.append(p)
    return nodes[key]
def rules(row, name, at):
    for r in row[name] or []:
        b = r.get('between') or (0, 1)
        if b[0] <= at <= b[1]: yield r

for r in read('segment'):
    c = CLASS.get(r['class'])
    if not c or r['subtype'] not in ('road', 'rail'): continue
    if r['subclass'] in ('driveway', 'parking_aisle', 'crosswalk'): continue
    g = flat(shapely.from_wkb(r['geometry'])); near = max(abs(g.centroid.x), abs(g.centroid.y))
    if near > HALF - 100 or (c[0] in (8, 10, 11, 12, 13, 14) and near > 4000): continue
    flags = {v for f in (r['road_flags'] or []) + (r['rail_flags'] or []) if not f['between'] for v in f['values']}
    if flags & {'is_abandoned', 'is_disused', 'is_under_construction', 'is_indoor'}: continue
    if any(a['access_type'] == 'denied' and not a['when'] and not a['between'] for a in r['access_restrictions'] or []) and c[0] < 9: continue
    back = any(a['access_type'] == 'denied' and (a['when'] or {}).get('heading') == 'backward' for a in r['access_restrictions'] or [])
    fwd = any(a['access_type'] == 'denied' and (a['when'] or {}).get('heading') == 'forward' for a in r['access_restrictions'] or [])
    cut = sorted({(round(q['at'], 7), q['connector_id']) for q in r['connectors']}); L = g.length
    if len(cut) < 2: continue
    for (a, ka), (b, kb) in zip(cut, cut[1:]):
        if (b - a) * L < 0.3: continue
        s = shapely.simplify(shapely.ops.substring(g, a, b, normalized=True), 0.35); m = (a + b) / 2
        p = np.array(s.coords); f = {v for q in rules(r, 'road_flags', m) for v in q['values']} | {v for q in rules(r, 'rail_flags', m) for v in q['values']}
        surf = next((q['value'] for q in rules(r, 'road_surface', m)), None)
        speed = next((q['max_speed']['value'] for q in rules(r, 'speed_limits', m) if q['max_speed'] and not q['when']), c[2]); width = next((q['value'] for q in rules(r, 'width_rules', m)), c[1])
        if back and c[1] > 5 and c[0] < 8: width = min(width, c[1] * (0.75 if c[0] < 2 else 0.6)) if not r['width_rules'] else width
        if 'is_link' in flags: width = min(width, 4.5); speed = min(speed, 50)
        n0, n1 = node(ka, p[0]), node(kb, p[-1])
        if fwd and not back: p = p[::-1]; n0, n1 = n1, n0
        if np.abs(p).max() > 8150: continue
        fl = ('is_bridge' in f) * BRIDGE | ('is_tunnel' in f) * TUNNEL | (back != fwd) * ONE_WAY | (surf == 'paving_stones') * PAVED_STONE | (surf in ('gravel', 'unpaved', 'dirt')) * LOOSE
        edges.append((c[0], fl, min(255, round(width * 10)), min(255, int(speed)), n0, n1, p))

# the river: one line from the north-west corner upstream to the south-east one, with the room there is on both sides
rows = [(r, flat(shapely.from_wkb(r['geometry']))) for r in read('water')]
area = shapely.union_all([g.buffer(0) for r, g in rows if g.geom_type.endswith('Polygon') and r['class'] in ('river', 'canal', 'lock') or r['subtype'] == 'river' and g.geom_type.endswith('Polygon')])
adj = collections.defaultdict(list); near = lambda p: (round(p[0], 1), round(p[1], 1))
for r, g in rows:
    if (r['names'] or {}).get('primary') != 'Main' or g.geom_type != 'LineString': continue
    c = np.array(g.coords)
    for a, b in zip(c, c[1:]):
        d = float(np.hypot(*(b - a))); narrow = 1 + 40 / max(3, area.boundary.distance(shapely.Point((a + b) / 2)))
        adj[near(a)].append((near(b), d * narrow)); adj[near(b)].append((near(a), d * narrow))
start = min(adj, key=lambda p: p[0] * 0.4 + p[1]); end = max(adj, key=lambda p: p[0] * 0.4 + p[1])
best, prev, heap = {start: 0}, {}, [(0, start)]
while heap:
    d, p = heapq.heappop(heap)
    if d > best[p]: continue
    for q, w in adj[p]:
        if d + w < best.get(q, 1e18): best[q] = d + w; prev[q] = p; heapq.heappush(heap, (d + w, q))
if end not in best: end = max(best, key=lambda p: p[0] * 0.4 + p[1])
way = [end]
while way[-1] != start: way.append(prev[way[-1]])
line = shapely.LineString(way[::-1]).segmentize(25).intersection(shapely.box(-HALF, -HALF, HALF, HALF))
line = max(getattr(line, 'geoms', [line]), key=lambda g: g.length); river = [(x, z, area.boundary.distance(shapely.Point(x, z)) if area.contains(shapely.Point(x, z)) else 0) for x, z in shapely.simplify(line, 0.0).coords]

# lamps and benches, where they really stand
spots = []
for r in read('infrastructure'):
    k = {'street_lamp': 0, 'bench': 1}.get(r['class']); g = flat(shapely.from_wkb(r['geometry'])).centroid
    if k is not None and max(abs(g.x), abs(g.y)) < HALF: spots.append((k, g.x, g.y))

q = lambda v: np.round(np.asarray(v) * 4).astype(int)                  # quarters of a metre
def coords(p):
    p = q(p); out = [p[0]]                                             # the first point, then the differences
    for a, b in zip(p, p[1:]):
        n = int(np.ceil(np.abs(b - a).max() / 32000)) or 1; assert n == 1; out.append(b - a)
    return np.array(out).ravel()
head = struct.pack('<5I', len(xz), len(edges), sum(len(e[6]) for e in edges), len(river), len(spots))
i16 = lambda a: np.asarray(a).astype('<i2').tobytes()
body = b''.join([
    np.array([e[4] for e in edges] + [e[5] for e in edges], '<u4').tobytes(),
    i16([len(e[6]) for e in edges]), i16(np.concatenate([coords(e[6]) for e in edges])),
    i16(q([[x, z] for x, z, _ in river]).ravel()), i16(q([w for _, _, w in river])), i16(q([[x, z] for _, x, z in spots]).ravel()),
    bytes(e[0] for e in edges), bytes(e[1] for e in edges), bytes(e[2] for e in edges), bytes(e[3] for e in edges), bytes(k for k, _, _ in spots)])
with open(f'{OUT}/ways.bin', 'wb') as f: f.write(zlib.compress(head + body, 9))
print(len(xz), 'nodes', len(edges), 'edges', len(river), 'river points', [round(v) for v in river[0] + river[-1]], 'narrowest', min(w for _, _, w in river), len(spots), 'spots', len(zlib.compress(head + body, 9)), 'bytes')
print(collections.Counter(e[0] for e in edges))

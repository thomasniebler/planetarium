"""Streets, tracks, the river's course, lamps and benches of a place for src/earth/ways.js:
python build-ways.py WAYSDIR(from fetch-ways.py) OUT(folder of the place)
Writes ways.bin for the fine square in the middle. Where place.json has "wide" (build-west.py; fetch-ways.py with 49.89 9.72 27)
also wide/ways.bin, which goes on from it: the streets of the country around, and in the towns the paths, too; and
wide/routes.bin: the roads between the towns, whose ground is levelled. The towns' names go into place.json."""
import collections, heapq, json, math, struct, sys, zlib
import numpy as np, pyarrow.parquet as pq, shapely, shapely.ops
from houses import flat as metres
from sources import pack

SRC, OUT = sys.argv[1:3]
info = json.load(open(f'{OUT}/place.json')); LAT, LON, HALF = info['lat'], info['lon'], info['near']['halfM']
flat = lambda g: shapely.transform(g, lambda a: metres(a, (LAT, LON)) * (1, -1))     # x east, z south, m
W = info.get('wide')
TOWNS = [(-25600, -22500, 2200), (-23700, -6000, 1800), (-29900, 3200, 2200), (-11900, -19000, 1600)]     # Lohr, Marktheidenfeld, Wertheim, Karlstadt
def in_wide(p):
    x, z = p[:, 0], p[:, 1]
    return ((x > W['x0'] + 300) & (x < W['x0'] + W['nx'] * W['cellM'] - 700) & (z > W['z0'] + 300) & (z < W['z0'] + W['nz'] * W['cellM'] - 300) | (np.abs(p).max(1) < 7900)).all()
read = lambda n: pq.read_table(f'{SRC}/{n}.parquet').to_pylist()

# class: number, usual width (m), usual speed (km/h). The order is that of CLASSES in ways.js
CLASS = {'motorway': (0, 11, 120), 'trunk': (1, 9, 80), 'primary': (2, 8.5, 50), 'secondary': (3, 7.5, 50), 'tertiary': (4, 6.5, 50), 'unclassified': (5, 5.5, 50), 'residential': (6, 5.5, 30),
         'living_street': (7, 5, 10), 'service': (8, 3.6, 15), 'pedestrian': (9, 6, 0), 'footway': (10, 2, 0), 'cycleway': (11, 2.4, 0), 'path': (12, 1.6, 0), 'steps': (13, 2, 0), 'track': (14, 2.8, 0),
         'standard_gauge': (15, 3, 100), 'tram': (16, 2.6, 35)}
BRIDGE, TUNNEL, ONE_WAY, PAVED_STONE, LOOSE = 1, 2, 4, 8, 16

nodes, xz, edges, wide = {}, [], [], []
def node(key, p):
    if key not in nodes: nodes[key] = len(xz); xz.append(p)
    return nodes[key]
def rules(row, name, at):
    for r in row[name] or []:
        b = r.get('between') or (0, 1)
        if b[0] <= at <= b[1]: yield r

def route_name(r):
    return next((q['ref'] for q in r['routes'] or [] if q['ref'] and q['network'] != 'e-road'), (r['names'] or {}).get('primary'))

for r in read('segment'):
    c = CLASS.get(r['class'])
    if not c or r['subtype'] not in ('road', 'rail'): continue
    if r['subclass'] in ('driveway', 'parking_aisle', 'crosswalk'): continue
    g = flat(shapely.from_wkb(r['geometry'])); near = max(abs(g.centroid.x), abs(g.centroid.y))
    small = c[0] in (8, 10, 11, 12, 13, 14); inner = near <= HALF - 100 and not (small and near > 4000)
    if not inner and not (W and (not small or c[0] != 14 and any(math.hypot(g.centroid.x - x, g.centroid.y - z) < r for x, z, r in TOWNS))): continue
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
        if fwd and not back: p = p[::-1]; ka, kb = kb, ka
        fl = ('is_bridge' in f) * BRIDGE | ('is_tunnel' in f) * TUNNEL | (back != fwd) * ONE_WAY | (surf == 'paving_stones') * PAVED_STONE | (surf in ('gravel', 'unpaved', 'dirt')) * LOOSE
        e = [c[0], fl, min(255, round(width * 10)), min(255, int(speed)), ka, kb, p, route_name(r)]
        if inner and np.abs(p).max() <= 8150: edges.append(e)
        elif W and in_wide(p): wide.append(e)
for e in edges: e[4], e[5] = node(e[4], e[6][0]), node(e[5], e[6][-1])
inner_nodes = len(xz)
for e in wide: e[4], e[5] = node(e[4], e[6][0]), node(e[5], e[6][-1])

# the river: lines downstream or upstream along its middle, with the room there is on both sides
rows = [(r, flat(shapely.from_wkb(r['geometry']))) for r in read('water')]
area = shapely.union_all([g.buffer(0) for r, g in rows if g.geom_type.endswith('Polygon') and r['class'] in ('river', 'canal', 'lock') or r['subtype'] == 'river' and g.geom_type.endswith('Polygon')])
bank = area.boundary; shapely.prepare(bank); shapely.prepare(area)
adj = collections.defaultdict(list); near = lambda p: (round(p[0], 1), round(p[1], 1))
for r, g in rows:
    if (r['names'] or {}).get('primary') != 'Main' or g.geom_type != 'LineString': continue
    c = np.array(g.coords)
    for a, b in zip(c, c[1:]):
        d = float(np.hypot(*(b - a))); narrow = 1 + 40 / max(3, bank.distance(shapely.Point((a + b) / 2)))
        adj[near(a)].append((near(b), d * narrow)); adj[near(b)].append((near(a), d * narrow))
def sweep(start):
    best, prev, heap = {start: 0}, {}, [(0, start)]
    while heap:
        d, p = heapq.heappop(heap)
        if d > best[p]: continue
        for q, w in adj[p]:
            if d + w < best.get(q, 1e18): best[q] = d + w; prev[q] = p; heapq.heappush(heap, (d + w, q))
    return best, prev
lines, left = [], set(adj)
while left:                                                             # (the data end in the middle of a bend: more than one piece)
    best, _ = sweep(next(iter(left))); left -= set(best); start = max(best, key=best.get); best, prev = sweep(start); way = [max(best, key=best.get)]
    while way[-1] != start: way.append(prev[way[-1]])
    if len(way) > 1: lines.append(shapely.LineString(way).segmentize(25))
def course(box, least):
    out = []
    for line in lines:
        part = line.intersection(box)
        for g in getattr(part, 'geoms', [part]):
            if g.geom_type != 'LineString' or g.length < least: continue
            p = list(g.coords); p = p if p[0][0] * 0.4 + p[0][1] < p[-1][0] * 0.4 + p[-1][1] else p[::-1]
            out += [(x, z, bank.distance(shapely.Point(x, z)) if area.contains(shapely.Point(x, z)) else 0) for x, z in p]
    return out

# lamps and benches, where they really stand
def spots_in(ok):
    out = []
    for r in read('infrastructure'):
        k = {'street_lamp': 0, 'bench': 1}.get(r['class'])
        if k is None: continue
        g = flat(shapely.from_wkb(r['geometry'])).centroid
        if ok(g.x, g.y): out.append((k, g.x, g.y))
    return out

q = lambda v: np.round(np.asarray(v, float) * 4).astype(int)                  # quarters of a metre
def write(path, nodes, edges, river, spots):
    i16 = lambda a: np.asarray(a).astype('<i2').tobytes(); i32 = lambda a: np.asarray(a).astype('<i4').tobytes(); pts = [q(e[6]) for e in edges]
    steps = np.concatenate([np.diff(p, axis=0) for p in pts]); assert np.abs(steps).max() < 32768
    data = struct.pack('<5I', nodes, len(edges), sum(len(p) for p in pts), len(river), len(spots)) + b''.join([
        np.array([e[4] for e in edges] + [e[5] for e in edges], '<u4').tobytes(), i32([p[0] for p in pts]), i32(q([r[:2] for r in river])), i32(q([s[1:] for s in spots])),      # each street's first point,
        i16([len(p) for p in pts]), i16(steps), i16(q([r[2] for r in river])), *(bytes(e[k] for e in edges) for k in range(4)), bytes(s[0] for s in spots)])                       # then the differences
    with open(path, 'wb') as f: f.write(zlib.compress(data, 9))
    print(path, nodes, 'nodes', len(edges), 'streets', len(river), 'river points', len(spots), 'spots', len(zlib.compress(data, 9)), 'bytes', sorted(collections.Counter(e[0] for e in edges).items()))
box = shapely.box(-HALF, -HALF, HALF, HALF)
write(f'{OUT}/ways.bin', inner_nodes, edges, course(box, 1000), spots_in(lambda x, z: max(abs(x), abs(z)) < HALF))
if not W: sys.exit()
country = shapely.box(W['x0'] + 300, W['z0'] + 300, W['x0'] + W['nx'] * W['cellM'] - 700, W['z0'] + W['nz'] * W['cellM'] - 300).difference(box)
write(f'{OUT}/wide/ways.bin', len(xz) - inner_nodes, wide, course(country, 1500), spots_in(lambda x, z: country.contains(shapely.Point(x, z))))

# the fastest roads between the towns, there and back: their ground gets level from side to side (data.js, roadFinder)
FROM = {'Würzburg': (-300, 0), 'Lohr': (-25600, -22700), 'Marktheidenfeld': (-23600, -6000), 'Wertheim': (-29800, 3300), 'Karlstadt': (-11900, -19000)}
roads = [e for e in edges + wide if e[0] < 8]; out = collections.defaultdict(list)
for e in roads:
    L = float(np.hypot(*np.diff(e[6], axis=0).T).sum()); t = L / max(3, e[3] * (0.95 if e[0] < 4 else 0.7)); out[e[4]].append((e[5], t, L, e))
    if not e[1] & ONE_WAY: out[e[5]].append((e[4], t, L, e))
def reach(a):
    best, prev, heap = {a: 0}, {}, [(0, a)]
    while heap:
        d, p = heapq.heappop(heap)
        if d > best[p]: continue
        for q_, t, L, e in out[p]:
            if d + t < best.get(q_, 1e18): best[q_] = d + t; prev[q_] = (p, L, e); heapq.heappush(heap, (d + t, q_))
    return best, prev
hub = max((reach(a)[0] for a in list(out)[:40]), key=len)             # (somewhere one can get everywhere from)
at = {n: min((k for k in hub), key=lambda k: math.hypot(xz[k][0] - x, xz[k][1] - z)) for n, (x, z) in FROM.items()}
used = {}
for a in FROM:
    best, prev = reach(at[a])
    for b in FROM:
        if a == b: continue
        k, km, names = at[b], 0, collections.Counter()
        while k != at[a]: k, L, e = prev[k]; used[id(e)] = e; km += L / 1000; names[e[7]] += L / 1000
        if a == 'Würzburg' or b == 'Würzburg': print(f'{a} - {b}: {km:.1f} km', ', '.join(f'{n} {v:.1f}' for n, v in names.most_common(6)))
# joined up into long lines, points 8 m apart; not in the middle of Würzburg, not on bridges and in tunnels
level = [e for e in used.values() if not e[1] & (BRIDGE | TUNNEL) and min(np.hypot(*e[6][0]), np.hypot(*e[6][-1])) > 3500]
ends = collections.defaultdict(list)
for e in level: ends[e[4]].append(e); ends[e[5]].append(e)
done, xs, zs, lines, halves = set(), [], [], [], []
for first in level:
    if id(first) in done: continue
    done.add(id(first)); line = [first[6]]
    for forward in (True, False):
        e, k = first, first[5] if forward else first[4]
        while len(ends[k]) == 2:
            o = next((o for o in ends[k] if id(o) not in done), None)
            if o is None or o[2] != first[2]: break
            done.add(id(o)); p = o[6] if (o[4] == k) == forward else o[6][::-1]; line = line + [p] if forward else [p] + line; k = o[5] if o[4] == k else o[4]
    p = np.concatenate(line); p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > 0.05]]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    m = max(2, int(s[-1] / 8) + 1); t = np.linspace(0, s[-1], m); xs.append(np.interp(t, s, p[:, 0])); zs.append(np.interp(t, s, p[:, 1])); lines.append(m); halves.append(first[2] / 20)
STEP, CORNER = 1.2, -36000
pack(f'{OUT}/wide/routes.bin', *(np.round((np.concatenate(a) - CORNER) / STEP)[None] for a in (xs, zs)))
# the towns and villages: name, metres east and north, 2 for a town and 1 for a village
rows = [r for r in pq.read_table(f'{SRC}/division.parquet', columns=['geometry', 'subtype', 'class', 'names']).to_pylist() if r['subtype'] == 'locality' and r['class'] in ('city', 'town', 'village')]
W['towns'] = sorted([r['names']['primary'], round(x), round(y), 1 + (r['class'] != 'village')] for r, p in zip(rows, metres(np.array([shapely.from_wkb(r['geometry']).coords[0] for r in rows]), (LAT, LON)))
    for x, y in [p] if max(abs(x), abs(y)) < HALF or W['x0'] < x < W['x0'] + W['nx'] * W['cellM'] and W['z0'] < -y < W['z0'] + W['nz'] * W['cellM'])
W['routes'] = {'n': sum(lines), 'stepM': STEP, 'corner': CORNER, 'lines': lines, 'halves': halves}; json.dump(info, open(f'{OUT}/place.json', 'w'))
print(len(lines), 'level pieces, %.0f km' % (sum(lines) * 0.008))

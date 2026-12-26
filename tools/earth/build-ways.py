"""Streets, tracks, the river's course, lamps and benches of a place for src/earth/ways.js:
python build-ways.py WAYSDIR(from fetch-ways.py) OUT(folder of the place)
Writes ways.bin for the fine square in the middle. Where place.json has "wide" (build-west.py; fetch-ways.py with 49.89 9.72 27)
also wide/ways.bin, which goes on from it: the streets of the country around, and in the towns the paths, too; and
wide/routes.bin: the roads between the towns, whose ground is levelled. The towns' names go into place.json."""
import collections, heapq, json, math, re, struct, sys, zlib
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
CLASS = {'motorway': (0, 11.5, 130), 'trunk': (1, 8, 100), 'primary': (2, 7.5, 50), 'secondary': (3, 7, 50), 'tertiary': (4, 6.2, 50), 'unclassified': (5, 5.5, 50), 'residential': (6, 5.5, 30),
         'living_street': (7, 5, 10), 'service': (8, 3.6, 15), 'pedestrian': (9, 6, 0), 'footway': (10, 2, 0), 'cycleway': (11, 2.4, 0), 'path': (12, 1.6, 0), 'steps': (13, 2, 0), 'track': (14, 2.8, 0),
         'standard_gauge': (15, 3, 100), 'tram': (16, 2.6, 35)}
BRIDGE, TUNNEL, ONE_WAY, PAVED_STONE, LOOSE, LINK = 1, 2, 4, 8, 16, 32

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
    cut = {round(q['at'], 7): q['connector_id'] for q in r['connectors']}; L = g.length
    if len(cut) < 2: continue
    # a bridge or tunnel begins and ends where it says, not at the next junction (which may be a kilometre away)
    for q in [f for f in (r['road_flags'] or []) + (r['rail_flags'] or []) if set(f['values']) & {'is_bridge', 'is_tunnel'}] + list(r['level_rules'] or []):
        for t in q['between'] or ():
            t = round(t, 7)
            if min(abs(t - k) for k in cut) * L > 0.3: cut[t] = f"{r['id']}@{t}"
    cut = sorted(cut.items())
    for (a, ka), (b, kb) in zip(cut, cut[1:]):
        if (b - a) * L < 0.3: continue
        s = shapely.simplify(shapely.ops.substring(g, a, b, normalized=True), 0.35); m = (a + b) / 2
        p = np.array(s.coords); f = {v for q in rules(r, 'road_flags', m) for v in q['values']} | {v for q in rules(r, 'rail_flags', m) for v in q['values']}
        surf = next((q['value'] for q in rules(r, 'road_surface', m)), None)
        speed = next((q['max_speed']['value'] for q in rules(r, 'speed_limits', m) if q['max_speed'] and not q['when']), c[2]); width = next((q['value'] for q in rules(r, 'width_rules', m)), c[1])
        ref, link = route_name(r), 'is_link' in flags
        # the map does not say how many lanes there are. Carriageways of one direction: two lanes and the hard shoulder on a
        # motorway (three on the A 3), two lanes on a trunk road, one and a bit on the others
        if c[0] == 0 and ref == 'A 3': width = 15
        elif back and c[1] > 5 and 0 < c[0] < 8 and not r['width_rules']: width = 7.5 if c[0] == 1 else c[1] * 0.6
        if link: width = 6 if c[0] < 2 else min(width, 4.5); speed = min(speed, 60)
        if fwd and not back: p = p[::-1]; ka, kb = kb, ka
        fl = ('is_bridge' in f) * BRIDGE | ('is_tunnel' in f) * TUNNEL | (back != fwd) * ONE_WAY | (surf == 'paving_stones') * PAVED_STONE | (surf in ('gravel', 'unpaved', 'dirt')) * LOOSE | link * LINK
        level = next((q['value'] for q in rules(r, 'level_rules', m)), (fl & BRIDGE) - (fl & TUNNEL) // TUNNEL)
        e = [c[0], fl, min(255, round(width * 10)), min(255, int(speed)), ka, kb, p, ref, max(-8, min(7, level))]
        if inner and np.abs(p).max() <= 8150: edges.append(e)
        elif W and in_wide(p): wide.append(e)

# Short underpasses: the ground is a sheet of heights and has no holes, so the way below lies in an open cutting, and what
# crosses it gets a bridge there. Long tunnels, and passages under houses, stay what they are.
def underpasses(lists):
    all_ = [e for l in lists for e in l]; shape = [shapely.LineString(e[6]) for e in all_]; tree = shapely.STRtree(shape); cuts, opened = collections.defaultdict(list), 0
    for i, e in enumerate(all_):
        if not e[1] & TUNNEL or shape[i].length > 45: continue
        over = []
        for j in tree.query(shape[i], predicate='crosses'):
            f = all_[j]
            if f[1] & TUNNEL or {f[4], f[5]} & {e[4], e[5]}: continue
            for x in shapely.get_parts(shape[i].intersection(shape[j])):
                if x.geom_type != 'Point': continue
                s = shape[j].project(x); a, b = (np.array(shape[j].interpolate(s + d).coords[0]) for d in (-1, 1)); t = shape[i].project(x); u, v = (np.array(shape[i].interpolate(t + d).coords[0]) for d in (-1, 1))
                p, q_ = b - a, v - u; k = abs(p[0] * q_[1] - p[1] * q_[0]) / max(1e-6, np.hypot(*p) * np.hypot(*q_)); over.append((j, s, (e[2] / 20 + 1.3 + f[2] / 20 * math.sqrt(1 - min(1, k) ** 2)) / max(0.35, k)))
        if not over or len(over) > 4: continue
        opened += 1; e[1] &= ~TUNNEL; e[8] = min(e[8], -1)
        for j, s, r in over:
            if not all_[j][1] & BRIDGE: cuts[id(all_[j])].append((s - r, s + r))
    for l in lists:
        out = []
        for e in l:
            c = cuts.get(id(e))
            if not c: out.append(e); continue
            g = shapely.LineString(e[6]); L = g.length; spans = []
            for a, b in sorted((max(0, a), min(L, b)) for a, b in c):
                if spans and a < spans[-1][1] + 3: spans[-1][1] = max(b, spans[-1][1])
                else: spans.append([a if a > 1.5 else 0, b if b < L - 1.5 else L])
            at = sorted({0, L, *(v for s in spans for v in s)}); key = lambda v: e[4] if v == 0 else e[5] if v == L else f'{id(e)}@{v:.2f}'
            for a, b in zip(at, at[1:]):
                if b - a < 0.05: continue
                q = list(e); q[4], q[5], q[6] = key(a), key(b), np.array(shapely.ops.substring(g, a, b).coords)
                if any(s[0] <= a and b <= s[1] for s in spans): q[1] |= BRIDGE; q[8] = max(q[8], 0) + 1
                out.append(q)
        l[:] = out
    print(opened, 'underpasses opened')
underpasses([edges, wide])
# Some bridges of the map end above the very track they cross. They go on until what is below has room beside the abutment.
def abutments(lists):
    all_ = [e for l in lists for e in l]; shape = [shapely.LineString(e[6]) for e in all_]; tree = shapely.STRtree(shape); at, longer = collections.defaultdict(list), 0
    for i, e in enumerate(all_): at[e[4]].append(i); at[e[5]].append(i)
    for i, e in enumerate(all_):
        if not e[1] & BRIDGE: continue
        for end in (0, 1):
            other = [j for j in at[e[4 + end]] if j != i]
            if len(other) != 1 or all_[other[0]][1] & (BRIDGE | TUNNEL) or all_[other[0]][0] != e[0]: continue
            j = other[0]; f = all_[j]; g = shape[j] if f[4] == e[4 + end] else shape[j].reverse(); x = shapely.Point(g.coords[0])
            low = [k for k in tree.query(x, predicate='dwithin', distance=12) if k not in (i, j) and not all_[k][1] & (BRIDGE | TUNNEL) and all_[k][8] < e[8] and not {all_[k][4], all_[k][5]} & {e[4], e[5], f[4], f[5]} and (all_[k][0] < 9 or all_[k][0] == 15)]
            free = lambda d: all(shape[k].distance(g.interpolate(d)) >= all_[k][2] / 20 + 2.2 for k in low)
            if free(0): continue
            d = next((d for d in np.arange(1, 21, 0.5) if free(d)), None)
            if d is None or g.length < d + 3: continue
            a, b = np.array(shapely.ops.substring(g, 0, d).coords), np.array(shapely.ops.substring(g, d, g.length).coords); key = f'{e[4 + end]}+{i}'; longer += 1
            e[6] = np.concatenate([a[::-1][:-1], e[6]]) if end == 0 else np.concatenate([e[6], a[1:]]); f[6] = b if f[4] == e[4 + end] else b[::-1]
            at[key] = [i, j]
            if f[4] == e[4 + end]: f[4] = key
            else: f[5] = key
            e[4 + end] = key; shape[i], shape[j] = shapely.LineString(e[6]), shapely.LineString(f[6])
    print(longer, 'bridges made longer')
abutments([edges, wide])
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
# which layer a street lies on (0: the ground), and its number, as an index into a list that comes last
def names(edges):
    refs = [r for r, _ in collections.Counter(e[7] for e in edges if e[7] and re.fullmatch(r'(A|B|St|L) ?\d+\w?', e[7])).most_common(254)]; at = {r: i + 1 for i, r in enumerate(refs)}
    return bytes(e[8] + 8 for e in edges), bytes(at.get(e[7], 0) for e in edges), json.dumps(refs).encode()
def write(path, nodes, edges, river, spots):
    i16 = lambda a: np.asarray(a).astype('<i2').tobytes(); i32 = lambda a: np.asarray(a).astype('<i4').tobytes(); pts = [q(e[6]) for e in edges]
    steps = np.concatenate([np.diff(p, axis=0) for p in pts]); assert np.abs(steps).max() < 32768
    data = struct.pack('<5I', nodes, len(edges), sum(len(p) for p in pts), len(river), len(spots)) + b''.join([
        np.array([e[4] for e in edges] + [e[5] for e in edges], '<u4').tobytes(), i32([p[0] for p in pts]), i32(q([r[:2] for r in river])), i32(q([s[1:] for s in spots])),      # each street's first point,
        i16([len(p) for p in pts]), i16(steps), i16(q([r[2] for r in river])), *(bytes(e[k] for e in edges) for k in range(4)), bytes(s[0] for s in spots),                       # then the differences
        *names(edges)])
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

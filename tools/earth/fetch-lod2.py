"""Bavaria's official 3D buildings (LoD2: measured outlines, eaves, ridges and roof shapes) for a place and its surroundings.
Bayerische Vermessungsverwaltung - www.geodaten.bayern.de, CC BY 4.0. The files are 2 x 2 km each and up to 100 MB; what is
needed of each goes into OUT/E_N.npz, the rest is thrown away.
Usage: python fetch-lod2.py OUT E0 E1 N0 N1   (kilometres in UTM 32, even numbers, E1 and N1 included)"""
import io, os, re, sys, time, urllib.error, urllib.request
from concurrent.futures import ProcessPoolExecutor
import numpy as np

URL = 'https://download1.bayernwolke.de/a/lod2/citygml/%d_%d.gml'
TOKEN = re.compile(rb'<bldg:(Building|BuildingPart|GroundSurface|RoofSurface|WallSurface|ClosureSurface)[ >]|<gml:(interior)>|<gml:posList[^>]*>([^<]*)<|<bldg:roofType>(\d+)|<bldg:function>([^<]*)')


def parse(data):
    """houses: roof type, function (as AAAAA_BBBB → number), number of rings; rings: G, R, W or C, is it a hole?, number of points; points"""
    houses, rings, points = [], [], []; kind = 0; hole = 0
    for m in TOKEN.finditer(data):
        tag, inner, pos, roof, use = m.groups()
        if tag in (b'Building', b'BuildingPart'): houses.append([0, houses[-1][1] if tag == b'BuildingPart' and houses else 0, 0])
        elif tag: kind, hole = tag[0], 0
        elif inner: hole = 1
        elif pos is not None:
            p = np.array(pos.split(), dtype=float).reshape(-1, 3)[:-1]; points.append(p); rings.append((kind, hole, len(p))); houses[-1][2] += 1; hole = 0
        elif roof: houses[-1][0] = int(roof)
        elif use: houses[-1][1] = int(re.sub(rb'\D', b'', use) or 0)
    return dict(houses=np.array(houses, dtype='i8').reshape(-1, 3), rings=np.array(rings, dtype='i4').reshape(-1, 3), points=np.concatenate(points) if points else np.zeros((0, 3)))


def fetch(job):
    out, e, n = job; path = f'{out}/{e}_{n}.npz'
    if os.path.exists(path): return path, 0, 0
    for again in range(4):
        try:
            with urllib.request.urlopen(URL % (e, n), timeout=120) as r: data = r.read()
            break
        except urllib.error.HTTPError as err:
            if err.code == 404: return path, 0, -1       # (outside of Bavaria)
        except OSError: pass
        time.sleep(4 * 2 ** again)
    else: raise RuntimeError(f'{e}_{n} did not arrive')
    d = parse(data); buf = io.BytesIO(); np.savez_compressed(buf, **d)
    with open(path, 'wb') as f: f.write(buf.getvalue())
    return path, len(data), len(d['houses'])


if __name__ == '__main__':
    out = sys.argv[1]; e0, e1, n0, n1 = map(int, sys.argv[2:6]); os.makedirs(out, exist_ok=True)
    with ProcessPoolExecutor(4) as pool:
        for path, size, count in pool.map(fetch, [(out, e, n) for e in range(e0, e1 + 1, 2) for n in range(n0, n1 + 1, 2)]):
            print(path, size // 1_000_000, 'MB', count, flush=True)

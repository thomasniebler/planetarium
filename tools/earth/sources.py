"""Shared by the build scripts: elevation tiles (Terrarium, AWS open data), read once and kept in a cache folder."""
import io, math, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

CACHE = os.environ.get('EARTH_CACHE', '/tmp/earth-cache')
TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png'
os.makedirs(CACHE, exist_ok=True)


def tile(z, x, y):
    path = f'{CACHE}/{z}-{x}-{y}.png'
    if not os.path.exists(path):
        data = urllib.request.urlopen(TILES.format(z, x, y), timeout=60).read()
        with open(path + '.part', 'wb') as f: f.write(data)
        os.replace(path + '.part', path)
    a = np.asarray(Image.open(path).convert('RGB'), dtype=np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def mosaic(z, x0, x1, y0, y1):
    """Heights in metres of the tiles x0..x1, y0..y1 (inclusive) as one array."""
    out = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
    def put(xy):
        x, y = xy
        out[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = tile(z, x, y)
    with ThreadPoolExecutor(24) as ex: list(ex.map(put, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]))
    return out


def merc(lat, lon, z):
    """Pixel position (x, y) in the world map of zoom level z."""
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n


def pack(path, *layers):
    """Whole numbers (0..65535, one array per layer) for src/earth/data.js: each layer as differences between
    neighbours in a row, low bytes first, then high bytes, all of it deflated."""
    import zlib
    out = b''
    for a in layers:
        a = a.astype(np.int32); d = np.diff(a, axis=1, prepend=0); d = (np.where(d < 0, -2 * d - 1, 2 * d)).astype(np.uint32)
        assert d.max() < 65536
        out += (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes()
    with open(path, 'wb') as f: f.write(zlib.compress(out, 9))

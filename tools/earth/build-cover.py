"""What grows where on the globe: public/earth/cover.bin, from ESA WorldCover 2021 (CC BY 4.0).
  python tools/earth/build-cover.py
Needs numpy and rasterio. 1024 x 512, equirectangular from 180 W, north up (see pack in sources.py): the commonest kind of
land in each cell of 0.35 degrees, 0 where there is none.
1 trees, 2 shrubs, 3 grass, 4 fields, 5 town, 6 bare, 7 snow, 8 marsh, 9 mangroves, 10 moss and lichen"""
import os, re, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import rasterio
from sources import CACHE, pack

os.environ['GDAL_DISABLE_READDIR_ON_OPEN'] = 'EMPTY_DIR'
W, H, SITE = 1024, 512, 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/'
KINDS = {10: 1, 20: 2, 30: 3, 40: 4, 50: 5, 60: 6, 70: 7, 90: 8, 95: 9, 100: 10}       # 80, open water, is none

def names():
    out, token = [], ''
    while token is not None:
        page = urllib.request.urlopen(f'{SITE}?list-type=2&prefix=v200/2021/map/{token}', timeout=60).read().decode()
        out += re.findall(r'<Key>([^<]*_Map\.tif)</Key>', page)
        more = re.search(r'<NextContinuationToken>([^<]*)<', page); token = '&continuation-token=' + urllib.parse.quote(more[1]) if more else None
    return out

def count(name):
    """How many of the points of one square of 3 degrees are of each kind, by cell."""
    f = f'{CACHE}/{name.split("_")[-2]}-cover.npy'
    if not os.path.exists(f):
        with rasterio.open('/vsicurl/' + SITE + name) as d: a, b = d.read(1, out_shape=(d.height // 64, d.width // 64)), d.bounds
        lon = b.left + (np.arange(a.shape[1]) + 0.5) / a.shape[1] * (b.right - b.left); lat = b.top - (np.arange(a.shape[0]) + 0.5) / a.shape[0] * (b.top - b.bottom)
        cell = ((90 - lat) / 180 * H).astype(int)[:, None] * W + ((lon + 180) / 360 * W).astype(int)[None] % W
        lut = np.zeros(256, int)
        for k, v in KINDS.items(): lut[k] = v
        at, n = np.unique(cell * 16 + lut[a], return_counts=True); np.save(f, np.stack([at, n]))
    return np.load(f)

all_ = names(); print(len(all_), 'squares')
sums = np.zeros(W * H * 16, np.int64)
with ThreadPoolExecutor(16) as ex:
    for at, n in ex.map(count, all_): np.add.at(sums, at, n)
sums = sums.reshape(H, W, 16); sums[..., 0] = 0
cover = np.where(sums.any(-1), sums.argmax(-1), 0)
pack('public/earth/cover.bin', cover); print(np.bincount(cover.ravel()), os.path.getsize('public/earth/cover.bin') // 1024, 'KB')

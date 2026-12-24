"""The Earth as it looks from space: public/earth/colour.jpg, colour-8k.avif, clouds.avif, lights.avif, slopes.avif, slopes-8k.avif.
  pip install rasterio h5py numpy scipy pillow pillow-avif-plugin
  python tools/earth/build-space.py marble.jpg [colour] [clouds] [lights] [slopes]
marble.jpg: NASA's Blue Marble, 4096 x 2048 (from the package three-globe, see build-globe.py). Run build-globe.py first: the coastline
is read from height.bin. What is downloaded is kept in $SPACE_CACHE (default /tmp/raw), about 2 GB. 19,000 small reads make the
colours: ten minutes. All maps are equirectangular from 180 W, north up."""
import os, re, sys, time, urllib.request, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
import pillow_avif  # noqa: F401  (registers the format with Pillow)

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='4', VSI_CACHE='FALSE')
CACHE = os.environ.get('SPACE_CACHE', '/tmp/raw')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/earth/')
S2 = 'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com'
GM = 'https://noaa-gmgsi-pds.s3.amazonaws.com/'
P = 24                                        # pixels a degree in the Sentinel-2 mosaic that is kept
to8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
resize = lambda a, w, h, how=Image.BILINEAR: np.asarray(Image.fromarray(a).resize((w, h), how))


def shore(w, h):
    """share of land, 0..1, from height.bin (unpacked as in src/earth/data.js)"""
    raw = np.frombuffer(zlib.decompress(open(OUT + 'height.bin', 'rb').read()), np.uint8); n = 2048 * 1024
    q = raw[2 * n:4 * n].astype(np.int32); q = (q[:n] | (q[n:] << 8)).reshape(1024, 2048); q = np.where(q & 1, -(q + 1) // 2, q // 2)
    return resize(np.cumsum(q, 1).astype(np.float32) / 255, w, h)


# ---- colours: ESA WorldCover's Sentinel-2 composite of 2021 -------------------------------------------------------------
def sentinel():
    import rasterio
    path, log = f'{CACHE}/s2.npy', f'{CACHE}/s2.done'
    read = lambda q: urllib.request.urlopen(f'{S2}/?list-type=2&prefix=rgbnir/2021/{q}').read().decode()
    bands = sorted(set(re.findall(r'2021/([NS]\d\d)/', read('&delimiter=/'))))
    with ThreadPoolExecutor(16) as ex: keys = [k for x in ex.map(lambda b: read(b + '/'), bands) for k in re.findall(r'<Key>(.*?tif)</Key>', x)]
    done = set(open(log).read().split()) if os.path.exists(log) else set()
    m = np.lib.format.open_memmap(path, mode='r+' if os.path.exists(path) else 'w+', dtype=np.uint16, shape=(180 * P, 360 * P, 3)); out = open(log, 'a')
    def job(k):
        if k in done: return
        s = re.search(r'([NS])(\d\d)([EW])(\d{3})', k); la = int(s[2]) * (1 if s[1] == 'N' else -1); lo = int(s[4]) * (1 if s[3] == 'E' else -1)
        with rasterio.open(f'/vsicurl/{S2}/{k}') as d: v = d.read([1, 2, 3], out_shape=(3, P * 4, P * 4)).astype(np.float32)
        ok = (v > 0).all(0); w = ok.reshape(P, 4, P, 4).sum((1, 3)); q = (v * ok).reshape(3, P, 4, P, 4).sum((2, 4)) / np.maximum(w, 1)
        y, x = (89 - la) * P, (lo + 180) * P; m[y:y + P, x:x + P] = np.moveaxis(q, 0, 2).astype(np.uint16); out.write(k + '\n')
    with ThreadPoolExecutor(24) as ex: list(ex.map(job, keys))
    m.flush(); return m


def colour(marble):
    W, H = 8192, 4096; a = sentinel(); ok = np.asarray(a[:, :, 1]) > 0
    box = lambda x: resize(x.astype(np.float32), W, H, Image.BOX); w = box(ok)
    s2 = np.stack([box(np.asarray(a[:, :, k]) * ok) for k in range(3)], 2) / np.maximum(w, .05)[:, :, None] / 10000
    bm = np.asarray(Image.open(marble).convert('RGB').resize((W, H), Image.BICUBIC)).astype(np.float32) / 255; land = shore(W, H)
    # as an eye would see it: the last of the haze gone, brighter, with a soft shoulder
    g = np.clip((s2 - np.array([.012, .018, .022], np.float32)) * 2.8, .002, None); g = (g / (1 + 0.28 * g)) ** (1 / 2.2)
    lat = 90 - (np.arange(H) + .5) * 180 / H       # (in the far north the composite is a mixture of snow and none)
    use = np.clip((w - .6) / .35, 0, 1) * np.clip((land - .25) / .4, 0, 1) * np.clip((62 - lat[:, None]) / 6, 0, 1).astype(np.float32)
    def low(x):
        b = lambda y: resize(gaussian_filter(resize(y, 1024, 512, Image.BOX), 1.6, mode=('nearest', 'wrap')), W, H); d = b(use)
        return np.stack([b(x[:, :, k] * use) for k in range(3)], 2) / np.maximum(d, 1e-3)[:, :, None]
    # over 60 km and more the tones are those of NASA's picture, which the ground of this page was matched to; the detail is Sentinel's
    t = g * np.clip((low(bm) + .02) / (low(g) + .02), .2, 2.2) ** 0.92; l = (t @ np.array([.3, .59, .11], np.float32))[:, :, None]; t = l + (t - l) * 1.12
    mean = low(t); t = np.clip(mean + (t - mean) * 1.3, 0, 1)
    # nobody sees the sea floor from space: most of its relief goes
    sea = np.clip(1 - land * 2.5, 0, 1) * (bm[:, :, 2] > bm[:, :, 0] * 1.25); sea = .68 * gaussian_filter(sea.astype(np.float32), 1)[:, :, None]
    bm = bm * (1 - sea) + np.array([9, 30, 66], np.float32) / 255 * sea; use = use[:, :, None]; im = to8(bm * (1 - use) + t * use)
    im.save(OUT + 'colour-8k.avif', quality=62, speed=6); im.resize((4096, 2048), Image.LANCZOS).save(OUT + 'colour.jpg', quality=88, subsampling=2)


# ---- clouds: 20 March 2026, NOAA's mosaic of the weather satellites, visible light -----------------------------------------
def clouds():
    import h5py
    H, W, ow, oh, top = 3000, 5000, 4096, 2048, np.arcsinh(np.tan(np.radians(72.72)))
    os.makedirs(f'{CACHE}/gm', exist_ok=True); lat = np.arctan(np.sinh(np.linspace(top, -top, H))); lon = np.linspace(-np.pi, np.pi, W, endpoint=False)
    def get(j):
        d, h = j; p = f'{CACHE}/gm/VIS_{d}_{h:02}.npy'
        if os.path.exists(p): return
        x = urllib.request.urlopen(f'{GM}?list-type=2&prefix=GMGSI_VIS/2026/03/{d:02}/{h:02}/').read().decode(); t = p[:-3] + 'nc'
        urllib.request.urlretrieve(GM + re.findall(r'<Key>(.*?)</Key>', x)[0], t); np.save(p, np.clip(h5py.File(t)['data'][0], 0, 255).astype(np.uint8)); os.remove(t)
    with ThreadPoolExecutor(6) as ex: list(ex.map(get, [(d, h) for d in range(16, 25) for h in range(0, 24, 3)]))
    def day(d):      # every place at its noon, as bright as under a Sun overhead
        num = np.zeros((H, W), np.float32); den = np.zeros((H, W), np.float32); dec = np.radians(0.4 * (d - 20))
        for h in range(0, 24, 3):
            v = np.load(f'{CACHE}/gm/VIS_{d}_{h:02}.npy'); ha = lon + np.radians(15 * (h + 5 / 60 - 12 - 7.4 / 60))
            c = ((np.sin(lat) * np.sin(dec))[:, None] + (np.cos(lat) * np.cos(dec))[:, None] * np.cos(ha)[None]).astype(np.float32)
            w = (np.clip(np.cos(lon + np.radians(15 * (h - 12))), 0, 1)[None] ** 10 * (c > .03) * (v > 0)).astype(np.float32) + 1e-9 * (c > .05)
            num += w * (v / 222.0) ** 2 / np.maximum(c, .06); den += w
        return (num / np.maximum(den, 1e-9)).astype(np.float16)
    with ThreadPoolExecutor(3) as ex: A = np.stack(list(ex.map(day, range(16, 25))))
    clear = np.sort(A, axis=0)[1].astype(np.float32); D = A[4].astype(np.float32)      # the ground without clouds: the second darkest of nine days
    la = 90 - (np.arange(oh) + .5) * 180 / oh; lo = -180 + (np.arange(ow) + .5) * 360 / ow
    rows = (top - np.arcsinh(np.tan(np.radians(np.clip(la, -72.5, 72.5))))) / (2 * top) * (H - 1); cols = (lo + 180) / 360 * W - .5
    def grid(a):
        r, c = np.meshgrid(rows, cols, indexing='ij'); return map_coordinates(np.pad(gaussian_filter(a, (.35, .5)), ((0, 0), (2, 2)), mode='wrap'), [r, c + 2], order=1, mode='nearest')
    d, b, land, la2 = grid(D), grid(clear), shore(ow, oh), np.repeat(la[:, None], ow, 1)
    # the sea is dark, however rarely one sees it in the stormy south; only under the Sun it glints; frozen seas are bright
    sea = np.minimum(np.minimum(b, .075 + .30 * np.exp(-(la2 / 14) ** 2)), gaussian_filter(b, 3)); ice = np.clip((b - .38) / .15, 0, 1) * np.clip((la2 - 40) / 14, 0, 1)
    k = np.maximum(np.clip((land - .35) / .3, 0, 1), ice); g = b * k + sea * (1 - k)
    c = np.clip((d - g * 1.04 - .015) / np.maximum(.92 - g * .9, .28), 0, 1); c *= 1 - .35 * np.clip((g - .5) / .4, 0, 1) * (np.abs(la2) > 40)
    # the caps, which satellites above the equator cannot see: clouds from elsewhere, turned there (made up)
    p, l = np.radians(la2), np.radians(np.repeat(lo[None], oh, 0)); v = np.stack([np.cos(p) * np.cos(l), np.cos(p) * np.sin(l), np.sin(p)], -1)
    def turned(to):  # the pole goes to that place
        a, o = np.radians(to); z = np.array([np.cos(a) * np.cos(o), np.cos(a) * np.sin(o), np.sin(a)]); x = np.array([-np.sin(o), np.cos(o), 0]); y = np.cross(z, x)
        q = v[..., :1] * x + v[..., 1:2] * y + v[..., 2:] * z * (1 if to[0] > 0 else -1); e = np.degrees(np.arcsin(np.clip(q[..., 2], -1, 1))); f = np.degrees(np.arctan2(q[..., 1], q[..., 0]))
        return map_coordinates(c, [(90 - e) * oh / 180 - .5, ((f + 180) * ow / 360 - .5) % ow], order=1, mode='grid-wrap')
    wob = gaussian_filter(np.random.default_rng(3).standard_normal((oh, ow)).astype(np.float32), (25, 50), mode='wrap'); wob *= 2.2 / wob.std(); soft = lambda k: k * k * (3 - 2 * k)
    kn = np.clip((la2 + wob - 61) / 7, 0, 1); ks = np.clip((-la2 + wob - 62) / 6, 0, 1); east = np.clip(2 - 2 * np.abs(l - np.radians(58)) / np.radians(45), 0, 1)
    kn = np.maximum(kn, east * np.clip((la2 + wob - 55) / 6, 0, 1))                    # (a gap in the mosaic north of Russia)
    c = c * (1 - soft(kn)) + turned((38, -45)) * soft(kn) * .85; c = c * (1 - soft(ks)) + turned((-42, 95)) * soft(ks) * .7
    to8(np.sqrt(np.clip(c, 0, 1))).save(OUT + 'clouds.avif', quality=60, speed=5)      # (a square root, so that thin clouds keep their steps)


# ---- lights at night, mountains ---------------------------------------------------------------------------------------------
def lights():
    """$SPACE_CACHE/night.npy: radiance in nW/cm2/sr, 60 pixels a degree, 75 N to 65 S (a composite from Light Every Night, VIIRS)"""
    a = np.load(f'{CACHE}/night.npy', mmap_mode='r'); w = 4096; W0 = a.shape[1]; xe = (np.arange(w) * W0 / w).astype(int); lat = 90 - np.arange(w // 2 + 1) * 360 / w
    ye = np.clip(((75 - lat) * 60).round(), 0, a.shape[0]).astype(int); o = np.zeros((w // 2, w), np.float32)
    for y in range(w // 2):
        if ye[y + 1] > ye[y]: o[y] = np.add.reduceat(np.clip(np.nan_to_num(np.asarray(a[ye[y]:ye[y + 1]])) - .75, 0, 300).mean(0), xe) / np.diff(np.r_[xe, W0])
    la = lat[:-1, None]; lo = (-180 + (np.arange(w) + .5) * 360 / w)[None]
    o = np.where((la < -57) | ((la > 56) & (lo > -172) & (lo < -15) & (o < 5)) | ((la > 70) & (o < 3)), 0, o); o = np.where((la < -11) & (la > -21) & (lo > 120) & (lo < 143), o * .12, o)   # moonlit snow and bush fires
    q = np.log1p(o * 1.5) / np.log1p(150 * 1.5); to8(np.where(q < .05, 0, q)).save(OUT + 'lights.avif', quality=60, speed=5)


def slopes():
    from sources import mosaic
    z = np.maximum(mosaic(5, 0, 31, 0, 31), 0)
    for w, name in ((8192, 'slopes-8k'), (4096, 'slopes')):
        h = w // 2; lat = 90 - (np.arange(h) + .5) * 180 / h; la = np.clip(np.radians(lat), -1.4835, 1.4835); y = (1 - np.arcsinh(np.tan(la)) / np.pi) / 2 * 8192 - .5; x = (np.arange(w) + .5) / w * 8192 - .5
        s = gaussian_filter(z, .5) if w < 8192 else z; g = np.empty((h, w), np.float32)
        for a in range(0, h, 512): yy, xx = np.meshgrid(y[a:a + 512], x, indexing='ij'); g[a:a + 512] = map_coordinates(s, [yy, xx], order=1, mode='grid-wrap')
        dx = 2 * np.pi * 6371000 / w; c = np.maximum(np.cos(np.radians(lat)), .05)[:, None]; k = np.clip((80 - np.abs(lat)) / 6, 0, 1)[:, None]
        e = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) / (2 * dx * c) * k; n = -np.gradient(g, axis=0) / dx * k
        enc = lambda s: .5 + .5 * np.sign(s) * np.sqrt(np.clip(np.abs(s) * 4, 0, 1))   # shares of a slope of 1 in 4, on a square root scale
        to8(np.stack([enc(e), enc(n), np.full_like(e, .5)], 2)).save(OUT + name + '.avif', quality=72, speed=6, subsampling='4:4:4')


if __name__ == '__main__':
    what = sys.argv[2:] or ['colour', 'clouds', 'lights', 'slopes']; os.makedirs(CACHE, exist_ok=True)
    for name in what: t = time.time(); colour(sys.argv[1]) if name == 'colour' else globals()[name](); print(name, round(time.time() - t), 's')

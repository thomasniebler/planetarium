"""The solid worlds of the Solar system as they were measured: public/worlds/<name>.avif (colour), <name>-n.avif (slopes) and
<name>.bin (heights). Everything is read straight from the USGS files on S3, at reduced size.
  pip install rasterio numpy scipy pillow pillow-avif-plugin
  python tools/worlds/build.py [name ...]              # rasters are kept in $WORLDS_CACHE (default /tmp/raw), about 3 GB
  python tools/worlds/build.py preview                 # public/worlds/preview.webp from the finished colour maps
All maps: equirectangular, from 180 W, north up, longitude 0 in the middle.
Colour: what the page shows. Most of these mosaics are grey; where a colour was put on them (tint, ramp) it is said below.
Slopes: red = towards the east, green = towards the north, 0.5 = level, see SLOPE in src/solar/worlds.js.
Heights: 2048 x 1024, steps of STEP metres, packed as in tools/earth/sources.py."""
import json, os, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
import pillow_avif  # noqa: F401  (registers the format with Pillow)

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_CHUNK_SIZE='4194304', VSI_CACHE='FALSE', GDAL_HTTP_MAX_RETRY='5')
S3 = '/vsicurl/https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/'
CACHE = os.environ.get('WORLDS_CACHE', '/tmp/raw')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/worlds')
SLOPE = 1.0        # a slope of 1 (45 degrees) is the end of the scale; the scale is a square root, so gentle ones keep their steps

def read(key, name, w, bands=None, mid=None, workers=8):
    """mean over boxes of a big raster, turned so that longitude 0 is in the middle; missing: nan"""
    import rasterio
    path = f'{CACHE}/{key}.npy'; url = S3 + name; h = w // 2
    with rasterio.open(url) as d:
        W, H, nod = d.width, d.height, d.nodata; bands = bands or list(range(1, d.count + 1))
        mid = mid if mid is not None else float(d.crs.to_dict().get('lon_0', 0))
    if os.path.exists(path): out = np.load(path)
    else:
        os.makedirs(CACHE, exist_ok=True)
        out = np.full((h, w, len(bands)), np.nan, np.float32); rows = np.linspace(0, h, workers * 4 + 1).astype(int); xe = np.minimum(np.arange(w) * W // w, W - 1)
        def job(k):
            a, b = rows[k], rows[k + 1]; y0, y1 = a * H // h, min(H, -(-b * H // h))
            with rasterio.open(url) as d:
                for j, bd in enumerate(bands):
                    v = d.read(bd, window=((y0, y1), (0, W))).astype(np.float32); ok = np.isfinite(v)
                    if nod is not None: ok &= v != nod
                    s = np.add.reduceat(np.where(ok, v, 0), xe, 1); c = np.add.reduceat(ok.astype(np.float32), xe, 1)
                    for r in range(a, b):
                        p, q = r * H // h - y0, max(r * H // h + 1, (r + 1) * H // h) - y0; n = c[p:q].sum(0)
                        out[r, :, j] = np.where(n > 0, s[p:q].sum(0) / np.maximum(n, 1), np.nan)
        with ThreadPoolExecutor(workers) as ex: list(ex.map(job, range(len(rows) - 1)))
        np.save(path, out)
    return np.roll(out, out.shape[1] // 2, 1) if abs(mid - 180) < 1 else out

def lats(a): return (90 - (np.arange(a.shape[0]) + 0.5) / a.shape[0] * 180)[:, None]
def shrink(a, w):
    k = a.shape[1] // w
    return a if k <= 1 else np.nanmean(a.reshape(a.shape[0] // k, k, w, k, *a.shape[2:]), axis=(1, 3))
def blur(a, s):      # round the globe; s in pixels at the equator, wider towards the poles is not needed here
    return gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode=('nearest', 'wrap') + ('nearest',) * (a.ndim - 2))
def fill(a, sizes=(4, 16, 64, 200), soft=6, last=8, borrow=0.8):
    """where nobody has looked: a blurred continuation of what is known, with the fine pattern borrowed from the other
    hemisphere of the same world (made up, that is; the page says so)"""
    a = a if a.ndim == 3 else a[:, :, None]; hole = np.isnan(a).any(2); k = max(1, a.shape[1] // 2048)
    if not hole.any(): return a, np.zeros(a.shape[:2], np.float32)
    s = np.where(hole[:, :, None], np.nan, a)[::k, ::k]; ok = (~np.isnan(s[:, :, :1])).astype(np.float32); s = np.nan_to_num(s); out = None
    for z in sizes:
        w = blur(ok, z); m = blur(s, z) / np.maximum(w, 1e-6); out = np.where(w > 0.02, m, 0) if out is None else np.where(have, out, m); have = w > 0.02 if z == sizes[0] else have | (w > 0.02)
    mean = s.sum((0, 1)) / ok.sum(); out = np.where(have, out, mean); out = blur(out, last)
    big = np.repeat(np.repeat(out, k, 0), k, 1); m = np.repeat(np.repeat(np.clip(blur(1 - ok[:, :, 0], soft) * 2, 0, 1), k, 0), k, 1); m = np.maximum(m, hole)
    if borrow and hole.mean() > 0.1:
        f = (s - out) * ok; f = np.where(ok > 0, f, 0) * np.clip(blur(ok, 6) * 3 - 2, 0, 1); f = np.roll(f[::-1], f.shape[1] // 3, 1); big = big + borrow * np.repeat(np.repeat(f, k, 0), k, 1)
    return np.nan_to_num(a) * (1 - m[:, :, None]) + big * m[:, :, None], m.astype(np.float32)
def level(a, lo, hi, at=(2, 98)):    # percentiles (by area) to fixed values
    w = np.cos(np.radians(lats(a))) * np.ones(a.shape[:2]); r = np.random.default_rng(1).choice(a.shape[0] * a.shape[1], 200000, p=(w / w.sum()).ravel())
    p, q = np.percentile(a.reshape(a.shape[0] * a.shape[1], -1)[r].mean(1), at); return lo + (a - p) * (hi - lo) / (q - p)
def ramp(v, *stops):                 # grey to colour
    x = [s[0] for s in stops]; return np.stack([np.interp(v, x, [s[1][k] for s in stops]) for k in range(3)], 2)
def lum(c): return c @ np.array([0.3, 0.59, 0.11], np.float32)

def pack(path, a):
    a = a.astype(np.int32); d = np.diff(a, axis=1, prepend=0); d = np.where(d < 0, -2 * d - 1, 2 * d).astype(np.uint32); assert a.min() >= 0 and d.max() < 65536
    with open(path, 'wb') as f: f.write(zlib.compress((d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes(), 9))
def colour(name, rgb, w=4096, q=72):
    if w > 4096: colour(name, rgb, 4096, q + 8); name += '-8k'
    im = Image.fromarray((np.clip(shrink(rgb, w), 0, 1) * 255 + 0.5).astype(np.uint8)); im.save(f'{OUT}/{name}.avif', quality=q, speed=5, subsampling='4:2:0')
def heights(name, z, R, w=4096, q=80, step=None):
    """z: metres, no gaps. R: radius, m"""
    big = shrink(z, w); H, W = big.shape; dx = 2 * np.pi * R / W; c = np.maximum(np.cos(np.radians(lats(big))), 0.02)
    e = (np.roll(big, -1, 1) - np.roll(big, 1, 1)) / (2 * dx * c); n = -np.gradient(big, axis=0) / (np.pi * R / H)
    if w > 4096: heights(name, z, R, 4096, q + 8, step); name += '-8k'
    enc = lambda s: 0.5 + 0.5 * np.sign(s) * np.sqrt(np.clip(np.abs(s) / SLOPE, 0, 1))
    im = np.stack([enc(e), enc(n), np.full_like(e, 0.5)], 2); Image.fromarray((im * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name.replace("-8k", "")}-n{"-8k" if w > 4096 else ""}.avif', quality=q, speed=5, subsampling='4:4:4')
    if w > 4096: return
    low = shrink(z, 2048); step = step or max(1, round(R / 700000)); lo = float(np.floor(low.min() / step) * step)
    pack(f'{OUT}/{name}.bin', np.round((low - lo) / step)); INFO[name] = dict(lo=lo, step=step)

# ---- the worlds -----------------------------------------------------------------------------------------------------------
def moon():      # Clementine: brightness at 750 nm, its colour from 415 against 750 nm (made about as strong as in good photographs)
    v = read('moon750', 'Lunar_Clementine_UVVIS_750nm_Global_Mosaic_118m_v2.1.tif', 8192)[:, :, 0]
    c = read('moonc', 'Lunar_Clementine_UVVIS_WarpMosaic_5Bands_200m.tif', 4096, [1, 2])
    g, _ = fill(v); g = g[:, :, 0]
    b, r = [np.where((c[:, :, k] > 50) & (c[:, :, 1] > 100), c[:, :, k], np.nan) for k in (0, 1)]; t, _ = fill((b / r)[:, :, None], soft=2); t = blur(t[:, :, 0], 1.2); t = t / np.median(t) - 1
    t = np.repeat(np.repeat(np.clip(t * np.clip((75 - abs(lats(t))) / 10, 0, 1), -0.12, 0.12) * 0.42, 2, 0), 2, 1)
    g = level(g, 0.38, 0.86); colour('moon', np.stack([g * (1.012 - 0.9 * t), g * (1 - 0.1 * t), g * (0.965 + 1.1 * t)], 2), 8192, 62)
    heights('moon', read('moonz', 'Lunar_LRO_LOLA_Global_LDEM_118m_Mar2014.tif', 8192)[:, :, 0] * 0.5, 1737400, 8192, 58)
def mercury():   # MESSENGER: brightness, and a little of the colour (1000, 750, 430 nm), which was stretched a lot in the source
    g, _ = fill(read('mercury', 'Mercury_MESSENGER_MDIS_Basemap_LOI_Mosaic_Global_166m.tif', 8192)); g = level(g[:, :, 0], 0.32, 0.76)
    c, _ = fill(shrink(read('mercuryc', 'Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif', 8192), 2048)); c = blur(c, 1.5); r = np.log((c[:, :, 0] + 40) / (c[:, :, 2] + 40)); r = np.clip(r - np.median(r), -1, 1)
    r = zoom(r, 4, order=1); f = np.exp(0.07 * r)
    colour('mercury', np.stack([g * 1.05 * f, g * 0.985, g * 0.90 / f], 2), 8192, 62); heights('mercury', read('mercuryz', 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif', 8192)[:, :, 0] * 0.5, 2439400, 4096)
def io():        # Galileo and Voyager, in colour
    c, _ = fill(read('io', 'Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif', 4096)); c = c / 255; l = lum(c)[:, :, None]; colour('io', np.clip(l + (c - l) * 0.85, 0, 1) ** 0.85 * np.array([1.05, 1.0, 0.9]))
def europa():    # grey mosaic; dark rock coloured rusty as in Galileo's colour pictures
    g, _ = fill(read('europa', 'Europa_Voyager_GalileoSSI_global_mosaic_500m.tif', 8192)); g = level(g[:, :, 0], 0.30, 0.86); colour('europa', ramp(g, (0, (.20, .12, .07)), (.3, (.44, .30, .20)), (.6, (.70, .62, .51)), (.85, (.90, .88, .82)), (1, (.97, .97, .95))))
def ganymede():  # sharp grey mosaic, colour from the coarse one
    g, _ = fill(read('ganymede1', 'Ganymede_Voyager_GalileoSSI_global_mosaic_1km.tif', 8192)); g = level(shrink(g[:, :, 0], 4096), 0.24, 0.68)
    c, _ = fill(read('ganymede', 'Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif', 4096)); c = blur(c, 5); l = lum(c)[:, :, None]; t = 1 + (c / np.maximum(l, 1) - 1) * 0.45; colour('ganymede', g[:, :, None] * t * np.array([1.04, 0.99, 0.92]))
def callisto():  # grey mosaic, coloured brown where dark
    g, _ = fill(read('callisto', 'Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif', 8192)); g = level(g[:, :, 0], 0.17, 0.60); colour('callisto', ramp(g, (0, (.05, .04, .03)), (.25, (.29, .24, .195)), (.55, (.58, .54, .49)), (1, (1, .99, .96))))
def ceres():
    g, _ = fill(read('ceres', 'Ceres_Dawn_FC_DLR_global_20ppd_Oct2015.tif', 4096)); g = level(g[:, :, 0], 0.30, 0.54); colour('ceres', g[:, :, None] * np.array([1.02, 1.0, 0.97]))
    z, _ = fill(read('ceresz', 'Ceres_Dawn_FC_HAMO_DTM_DLR_Global_60ppd_Oct2016.tif', 8192)); z = z[:, :, 0]; la = np.radians(lats(z)); a, b = 482000, 446000    # heights above a sphere of 470 km: the page's globe is flattened already
    heights('ceres', z + 470000 - a * b / np.sqrt((b * np.cos(la)) ** 2 + (a * np.sin(la)) ** 2), 470000)
def enceladus(): # grey mosaic, evened out by its makers; the cracks a little blue, as in Cassini's colour pictures
    g, _ = fill(read('enceladus', 'Enceladus_Cassini_mosaic_global_110m.tif', 8192, mid=180)); g = level(g[:, :, 0], 0.48, 0.95); colour('enceladus', ramp(g, (0, (.14, .19, .24)), (.5, (.58, .63, .67)), (.8, (.87, .885, .895)), (1, (1, 1, 1))))
def rhea():
    g, _ = fill(read('rhea', 'Rhea_Cassini_Voyager_mosaic_global_417m.tif', 8192, mid=180)); g = level(g[:, :, 0], 0.46, 0.78); colour('rhea', g[:, :, None] * np.array([1.01, 1.0, 0.97]))
def triton():    # Voyager 2 saw the south and a part of the north
    c, m = fill(read('triton', 'Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif', 8192)); c = shrink(c, 4096) / 255; l = lum(c)[:, :, None]; colour('triton', np.clip(0.30 + 0.62 * l, 0, 1) * (1 + (c / np.maximum(l, .05) - 1) * 0.16) * np.array([1.08, 0.97, 0.93]))
def pluto():     # New Horizons, grey; colours after its colour camera: dark red tar, pale ice, a yellowish north
    g, m = fill(read('pluto', 'Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif', 8192)); g = level(g[:, :, 0], 0.14, 0.88); n = np.clip((lats(g) - 45) / 30, 0, 1) * np.ones_like(g)
    c = ramp(g, (0, (.09, .04, .025)), (.2, (.27, .145, .09)), (.5, (.62, .46, .34)), (.75, (.84, .75, .64)), (1, (.98, .94, .87))); colour('pluto', c * (1 + n[:, :, None] * np.array([-.02, -.02, -.12])))
    z, _ = fill(read('plutoz', 'Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif', 8192), (24, 80, 200), 14, 40); heights('pluto', z[:, :, 0], 1188300)
def charon():    # grey, the dark cap of the north pole red
    g, m = fill(read('charon', 'Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif', 4096)); g = level(g[:, :, 0], 0.24, 0.64); la = lats(g); r = np.clip((la - 52) / 28, 0, 1) * np.clip((0.52 - g) / 0.2, 0, 1)
    colour('charon', g[:, :, None] * (np.array([1.02, 1.0, 0.97]) + r[:, :, None] * np.array([.30, -.10, -.26]))); z, _ = fill(read('charonz', 'Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif', 4096), (24, 80, 200), 14, 40); heights('charon', np.clip(z[:, :, 0], -9000, 7000), 606000)
def mars():      # the slopes alone; colours and heights are in public/mars (tools/mars/build-globe.py)
    heights('mars', read('marsz', 'Mars_MGS_MOLA_DEM_mosaic_global_463m.tif', 8192)[:, :, 0], 3389500, 8192, 60); INFO.pop('mars'); os.remove(f'{OUT}/mars.bin')
def phobos():
    g, _ = fill(read('phobos', 'Phobos_Viking_Mosaic_40ppd_DLRcontrol.tif', 2048)); g = level(g[:, :, 0], 0.22, 0.42); colour('phobos', g[:, :, None] * np.array([1.05, 1.0, 0.95]), 2048)

WORLDS = [moon, mercury, io, europa, ganymede, callisto, ceres, enceladus, rhea, triton, pluto, charon, phobos, mars]
ORDER = [f.__name__ for f in WORLDS if f is not mars]
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); INFO = {}; f = f'{OUT}/heights.json'
    if sys.argv[1:] != ['preview']:
        for w in WORLDS:
            if len(sys.argv) > 1 and w.__name__ not in sys.argv: continue
            w(); print(w.__name__, *[(e or 'c', os.path.getsize(p) // 1024) for e in ('.avif', '-8k.avif', '-n.avif', '-n-8k.avif', '.bin') if os.path.exists(p := f'{OUT}/{w.__name__}{e}')], flush=True)
        if INFO:       # several of these may run at once: the file is written last, in one go
            old = json.load(open(f)) if os.path.exists(f) else {}; old.update(INFO); json.dump(dict(sorted(old.items())), open(f, 'w'), separators=(',', ':'))
    if len(sys.argv) == 1 or 'preview' in sys.argv:    # what one sees from afar, all in one picture, in the order of ORDER (src/solar/worlds.js)
        im = Image.new('RGB', (512, 256 * len(ORDER)))
        for k, n in enumerate(ORDER): im.paste(Image.open(f'{OUT}/{n}.avif').convert('RGB').resize((512, 256), Image.LANCZOS), (0, 256 * k))
        im.save(f'{OUT}/preview.webp', quality=84, method=6); print('preview', os.path.getsize(f'{OUT}/preview.webp') // 1024)

"""Jupiter, Saturn, Uranus and Neptune as the Hubble Space Telescope saw them: public/worlds/<name>.avif, giants.webp (all four, small)
and saturn-rings.png (colour and depth along the radius).
  pip install astropy numpy scipy pillow pillow-avif-plugin
  python tools/worlds/build-giants.py [name ...]       # exposures are kept in $WORLDS_CACHE (default /tmp/raw)/hst, about 1.2 GB
The exposures are the calibrated ones of the OPAL programme (Outer Planet Atmospheres Legacy, principal investigator A. Simon),
read from the archive's public bucket (which ones: giants.json; two of Saturn's are left out, the telescope had lost it). Each shows one side through one filter; a planet turns under the telescope, and one
turn gives the whole map:
  1. centre and size of the disc from its edge, the pole and the longitude from the IAU's rotation (System III)
  2. every place on the map looks up its pixel; what the rings cover, or their shadow, is left out
  3. the darkening towards the edge is measured at every latitude (Minnaert's law) and taken out
  4. the exposures are laid over each other, each counting most where it looked straight down
  5. three filters become red, green and blue
What no exposure shows (Uranus' south, Neptune's north, Saturn south of its rings, the last degrees at the poles) is
filled from the other hemisphere or from the last latitude seen, and that part is made up.
All maps: equirectangular, planetocentric, from 180 W, north up."""
import json, os, sys, urllib.request, warnings
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, median_filter
import pillow_avif  # noqa: F401  (registers the format with Pillow)

warnings.filterwarnings('ignore')
BUCKET = 'https://stpubdata.s3.amazonaws.com/hst/public/'
CACHE = os.environ.get('WORLDS_CACHE', '/tmp/raw') + '/hst'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/worlds')
R = np.radians
# pole: right ascension, declination; prime meridian: W0, degrees a day; flat: polar over equatorial radius; km: equatorial radius (IAU).
# px: the disc's radius in pixels, roughly. mean: the colour of the whole disc, linear, after photometry (Karkoschka 1998, Irwin 2024)
# punch: how much the differences between places are raised, hue: those of colour alone
PLANETS = {
    'jupiter': dict(pole=(268.057, 64.495), W=(284.95, 870.536), flat=0.93513, km=71492, px=560, wide=4096, mean=(0.56, 0.455, 0.335), punch=1.7, hue=1.35, filters=('F631N', 'F502N', 'F395N')),
    'saturn': dict(pole=(40.589, 83.537), W=(38.90, 810.7939024), flat=0.90204, km=60268, px=232, wide=2048, mean=(0.60, 0.48, 0.30), punch=1.25, filters=('F631N', 'F502N', 'F395N')),
    'uranus': dict(pole=(257.311, -15.175), W=(203.81, -501.1600928), flat=0.97707, km=25559, px=46, wide=1024, mean=(0.40, 0.60, 0.65), punch=1.3, filters=('F657N', 'F547M', 'F467M')),
    'neptune': dict(pole=(299.36, 43.46), W=(253.18, 536.3128492), flat=0.98292, km=24764, px=29, wide=1024, mean=(0.27, 0.46, 0.62), punch=2.6, filters=('F657N', 'F547M', 'F467M')),
}
NAMES = list(PLANETS)


# ---- the exposures ------------------------------------------------------------------------------------------------------
def fetch(key):
    """one exposure: its picture and what the header says about it"""
    from astropy.io import fits
    name = key.split('/')[-1][:9]; path = f'{CACHE}/{name}.npz'
    if not os.path.exists(path):
        part = lambda a, b: urllib.request.urlopen(urllib.request.Request(BUCKET + key, headers={'Range': f'bytes={a}-{b}'}), timeout=90).read()
        head = part(0, 400000)
        def header(at):
            end = at
            while True:
                block = head[end:end + 2880]; end += 2880
                if any(block[i:i + 8] == b'END     ' for i in range(0, 2880, 80)): return fits.Header.fromstring(head[at:end].decode('latin1')), end
        first, at = header(0); sci, at = header(at); w, h = sci['NAXIS1'], sci['NAXIS2']
        d = np.frombuffer(part(at, at + 4 * w * h - 1), '>f4').reshape(h, w).astype(np.float32)
        m = dict(f=first['FILTER'], mjd=first['EXPSTART'], exp=first['EXPTIME'], ra=first['RA_TARG'], dec=first['DEC_TARG'], cd=[sci[k] for k in ('CD1_1', 'CD1_2', 'CD2_1', 'CD2_2')])
        os.makedirs(CACHE, exist_ok=True); np.savez(path, d=d, m=json.dumps(m))
    z = np.load(path); return json.loads(str(z['m'])), np.nan_to_num(z['d'])

def clean(d):
    """without the hits of cosmic rays: pixels that stand out of the 5 x 5 round them"""
    m = median_filter(d, 5); return np.where(np.abs(d - m) > np.abs(m) * 0.12 + np.percentile(np.abs(m), 60) * 0.3, m, d)

# ---- how the planet stands in it ----------------------------------------------------------------------------------------
def sun_from(planet, mjd):
    """direction from the planet to the Sun, equatorial"""
    from astropy.coordinates import get_body_barycentric
    from astropy.time import Time
    v = np.array([(-get_body_barycentric(planet, Time(mjd, format='mjd')) + get_body_barycentric('sun', Time(mjd, format='mjd'))).xyz.to_value('AU')]).ravel(); return v / np.linalg.norm(v)

def stand(name, m):
    """latitude and east longitude under the Earth and under the Sun, and the angle of the north pole on the sky"""
    P = PLANETS[name]; a, d = R(m['ra']), R(m['dec']); a0, d0 = map(R, P['pole'])
    pole = np.array([np.cos(d0) * np.cos(a0), np.cos(d0) * np.sin(a0), np.sin(d0)]); node = np.array([-np.sin(a0), np.cos(a0), 0]); third = np.cross(pole, node)
    W = P['W'][0] + P['W'][1] * (m['mjd'] + m['exp'] / 172800 - 51544.5)
    under = lambda v: (np.arcsin(v @ pole), np.degrees(np.arctan2(v @ third, v @ node)) - W)
    earth = -np.array([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), np.sin(d)])
    return under(earth), under(sun_from(name, m['mjd'])), np.arctan2(np.cos(d0) * np.sin(a0 - a), np.sin(d0) * np.cos(d) - np.cos(d0) * np.sin(d) * np.cos(a0 - a))

def disc(name, m, d, B, angle):
    """centre and equatorial radius, pixels: where the light falls off fastest, along 360 rays"""
    P = PLANETS[name]; q = P['flat']; squash = np.sqrt(np.sin(B) ** 2 + (q * np.cos(B)) ** 2)
    cd = np.array(m['cd']).reshape(2, 2); inv = np.linalg.inv(cd); north, east = inv @ [0, 1], inv @ [1, 0]
    up = np.cos(angle) * north / np.linalg.norm(north) + np.sin(angle) * east / np.linalg.norm(east); right = np.array([up[1], -up[0]])
    g = gaussian_filter(d, 1.2); s = max(d.shape[0] // 500, 1); rough = gaussian_filter(g[::s, ::s], 2); rough = rough > 0.25 * np.percentile(rough, 99.5)
    yy, xx = np.mgrid[:rough.shape[0], :rough.shape[1]]; c = np.array([xx[rough].mean(), yy[rough].mean()]) * s; r = P['px']; th = R(np.arange(360))
    for it in range(8):
        k = np.linspace(0.8, 1.2, 241) if it < 3 else np.linspace(0.94, 1.06, 241)
        at = c + (np.cos(th)[:, None] * right + np.sin(th)[:, None] * squash * up)[:, None] * (r * k)[None, :, None]
        fall = -np.gradient(map_coordinates(g, [at[..., 1], at[..., 0]], order=1), axis=1); best = k[fall.argmax(1)]
        ok = fall.max(1) > 0.3 * np.median(fall.max(1)); ok &= np.abs(best - np.median(best[ok])) < 0.06 / (1 + it)
        x = np.linalg.lstsq(np.stack([np.cos(th), np.sin(th) / squash, np.ones(360)], 1)[ok], (r * (best - 1))[ok], rcond=None)[0]
        c = c + x[0] * right + x[1] * up; r += x[2]
    return c, r, up, right, np.sqrt(abs(np.linalg.det(cd))) * 3600

def project(a):
    """an exposure laid on the map: light, and the cosines towards the Earth and the Sun (-1: not to be seen)"""
    name, key = a; m, d = fetch(key); P = PLANETS[name]; q = P['flat']; w = P['wide']; h = w // 2
    (B, L), (Bs, Ls), angle = stand(name, m); c, r, up, right, scale = disc(name, m, d, B, angle); d = clean(d)
    late = P['km'] / R(r * scale / 3600) / 299792.458 / 86400 * P['W'][1]; L += late; Ls += late        # (the light has been on its way since)
    lat = R(90 - (np.arange(h) + 0.5) * 180 / h)[:, None]; lon = R((np.arange(w) + 0.5) * 360 / w - 180)[None]; b = np.arctan(np.tan(lat) / q)
    x, y, z = np.cos(b) * np.cos(lon - R(L)), np.cos(b) * np.sin(lon - R(L)), np.broadcast_to(q * np.sin(b), (h, w))
    size = np.sqrt(np.cos(b) ** 2 + (np.sin(b) / q) ** 2); mu = (x * np.cos(B) + np.sin(b) / q * np.sin(B)) / size
    mu0 = (np.cos(b) * np.cos(lon - R(Ls)) * np.cos(Bs) + np.sin(b) / q * np.sin(Bs)) / size
    X, Y = y, z * np.cos(B) - x * np.sin(B); v = map_coordinates(d, [c[1] + r * (X * right[1] + Y * up[1]), c[0] + r * (X * right[0] + Y * up[0])], order=3, mode='nearest')
    if name == 'saturn':
        for lb, turn in ((B, 0), (Bs, R(Ls - L))):          # behind the rings, and in their shadow
            k = -z / np.sin(lb); far = np.hypot(x + k * np.cos(lb) * np.cos(turn), y + k * np.cos(lb) * np.sin(turn)); mu = np.where((k > 0) & (far > 1.17) & (far < 2.37), -1, mu)
    return m['f'], v.astype(np.float32), mu.astype(np.float32), mu0.astype(np.float32), (B, c, r, up, right)

# ---- one map from all of them -------------------------------------------------------------------------------------------
def minnaert(S, h):
    """the law's exponent at every latitude: light x mu = A (mu mu0)^k"""
    n = 32; ks, ws = [], []
    for j in range(n):
        rows = slice(j * h // n, (j + 1) * h // n, 4); V, M, M0 = (np.concatenate([s[i][rows, ::4].ravel() for s in S]) for i in (1, 2, 3)); g = (M > 0.3) & (M0 > 0.3) & (V > 0)
        if g.sum() < 100: ks.append(0); ws.append(0); continue
        x = np.log(M[g] * M0[g]); y = np.log(V[g] * M[g]); ks.append(np.polyfit(x, y, 1)[0]); ws.append(max(np.std(x) - 0.12, 0))
    ks, ws = np.array(ks), np.array(ws); t = np.abs(np.linspace(-1, 1, n)); f = np.polyfit(t, ks, 1, w=ws + 1e-9)
    return np.clip(np.polyval(f, np.minimum(np.abs(np.linspace(-1, 1, h)), t[ws > 0].max())), 0.45, 1.1)

def merge(name, S, h):
    low = 0.14 if name in ('jupiter', 'saturn') else 0.3; k = minnaert(S, h)[:, None]; many = 9 if name in ('jupiter', 'saturn') else 4; num = den = 0; print(f'  {S[0][0]} {len(S)} exposures, k {k[h // 2, 0]:.2f} equator, {k[h // 8, 0]:.2f} at 67 N', flush=True)
    flat = [np.where(s[2] > 0.12, s[1] * np.clip(s[2], 0.05, 1) / (np.clip(s[2], 0.05, 1) * np.clip(s[3], 0.05, 1)) ** k, np.nan) for s in S]
    level = np.nanmedian(np.stack([f[::8, ::8] for f in flat]), (0, 2))[:, None]      # (exposures differ by a per cent or two)
    for s, f in zip(S, flat):
        w = np.clip(s[2], 0, 1) ** many * np.clip((np.minimum(s[2], s[3]) - low) / 0.12, 0, 1); g = np.nanmedian(np.where(s[2][::8, ::8] > 0.5, f[::8, ::8] / level, np.nan))
        w = np.where(np.isfinite(f), w, 0); num = num + w * np.nan_to_num(f) / g; den = den + w
    return np.where(den > 1e-9, num / np.maximum(den, 1e-9), np.nan).astype(np.float32)

def fill(I, name):
    """what nobody saw: the other hemisphere's pattern on this one's last brightness"""
    h, w, _ = I.shape; seen = np.isfinite(I).all(2); part = seen.mean(1); rows = np.flatnonzero(part > 0.98); zone = np.array([np.nanmedian(np.where(seen[:, :, None], I, np.nan)[j], 0) if part[j] > 0.3 else [np.nan] * 3 for j in range(h)])
    if name == 'saturn': rows = rows[rows < h * 0.6]; seen[int(h * 0.6):] = False
    top, end = rows.min() + 2 * (rows.min() > 0), rows.max() - 2 * (rows.max() < h - 1); out = I.copy(); shift = w // 3
    for j in range(h):
        if top <= j <= end: continue
        edge, gone = (top, (top - j) / max(top, 1)) if j < top else (end, (j - end) / (h - 1 - end))
        mirror = h - 1 - j if name in ('saturn', 'uranus', 'neptune') and top <= h - 1 - j <= end else None
        if mirror is None:                                                        # the last few degrees: the pattern turned back, fading out
            src = min(max(2 * edge - j, top), end); line = zone[edge] * (I[src] / zone[src] - 1) * (1 - gone) ** 1.5 + zone[edge]
        else:
            line = np.roll(I[mirror], shift, 0) / zone[mirror]; g = min(gone * 4, 1) ** 0.7; line = line * (zone[edge] * (1 - g) + g * zone[mirror])
        out[j] = np.where(seen[j][:, None] & (part[j] > 0.98), I[j], line)
    # soft over the seam
    for edge, a in ((top, 0), (end, 1)):
        if 4 < edge < h - 5: n = max(h // 160, 2); s = slice(edge - n, edge + n); out[s] = gaussian_filter1d(out[edge - 4 * n if edge > 4 * n else 0:edge + 4 * n], n / 2, axis=0)[(4 * n if edge > 4 * n else edge) - n:][:2 * n]
    return np.where(np.isfinite(out), out, np.nan_to_num(zone, nan=np.nanmedian(zone))[:, None])

def moons(I, boxes):
    """a moon or its shadow crossing the disc: that spot is taken from beside it"""
    h, w, _ = I.shape
    for lon, lat, r in boxes:
        y, x = (90 - lat) * h / 180, (lon + 180) * w / 360; n = int(r * 1.6 * w / 360); ys = slice(int(y) - n, int(y) + n); xs = np.arange(int(x) - n, int(x) + n)
        yy, xx = np.mgrid[-n:n, -n:n]; m = np.clip((r * w / 360 * 1.5 - np.hypot(yy, xx)) / (r * w / 360 * 0.5), 0, 1)[..., None]
        other = I[ys][:, (xs + int(3.4 * n)) % w]; here = I[ys][:, xs % w]; I[np.ix_(range(ys.start, ys.stop), xs % w)] = here * (1 - m) + other * m
    return I
MOONS = {'jupiter': [(154.0, 10.3, 4.2)]}

def rings(S, white):
    """Saturn's rings along their radius, 1.11 to 2.35 planet radii, from the two sides where they stand clear of the globe"""
    n = 1024; lo, hi = 1.11, 2.35; cols = []
    for f in PLANETS['saturn']['filters']:
        tot, cnt = np.zeros(n), np.zeros(n)
        for key, (B, c, r, up, right) in S[f]:
            _, d = fetch(key); d = d - np.percentile(d, 20); a = R(np.concatenate([np.arange(-26, 26, 0.2), np.arange(154, 206, 0.2)]))[:, None]; rad = (lo + (np.arange(n) + 0.5) / n * (hi - lo))[None]
            X, Y = rad * np.cos(a), rad * np.sin(a) * np.sin(B); v = map_coordinates(d, [c[1] + r * (X * right[1] + Y * up[1]), c[0] + r * (X * right[0] + Y * up[0])], order=3)
            v = np.where((np.abs(X) > 1.06), v, np.nan); tot += np.nan_to_num(np.nanmedian(v, 0)); cnt += np.isfinite(np.nanmedian(v, 0))
        cols.append(tot / np.maximum(cnt, 1))
    p = np.stack(cols, 1); wide = gaussian_filter1d(p, 3.0, axis=0); p = np.clip(p + 1.2 * (p - wide), 0, None) / white      # (a little of the telescope's blur taken back)
    return p

def save_rings(p):
    """two rows of pixels: what the ring's grains look like, and how deep the ring is straight through (optical depth / 2.5).
    The depth follows from the brightness, a layer of grains that throw back 0.56 of the light, seen at 21 degrees; the factor is
    set so that the rings come out as deep as stars seen through them have shown (C 0.1, B 1 to 2.5, Cassini's division 0.1, A 0.5)"""
    light = np.clip(p @ LUMA - 0.012, 0, None); km = np.linspace(1.11, 2.35, len(p)) * 60268; light[(km < 74500) | (km > 136900)] = 0
    depth = np.clip(-0.6 * np.log(1 - np.clip(light / 0.56, 0, 0.985)), 0, 2.5); wide = gaussian_filter1d(p, 14, axis=0); hue = wide / np.maximum(wide @ LUMA, 1e-3)[:, None]
    grain = hue * np.array([1.0, 0.95, 0.84]) * np.clip(light / np.maximum(1 - np.exp(-depth * 5.55), 0.08), 0.2, 0.64)[:, None]      # (a little warmer than the filters say, as colour pictures show them)
    out = np.zeros((2, len(p), 3)); out[0] = srgb(grain); out[1] = (depth / 2.5)[:, None]; Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/saturn-rings.png')

LUMA = np.array([0.2126, 0.7152, 0.0722])
def srgb(x): x = np.clip(x, 0, 1); return np.where(x < 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)
def to_rgb(I, name):
    r, g, b = I[..., 0], I[..., 1], I[..., 2]
    return np.stack([r, 0.75 * g + 0.25 * r, 0.5 * g + 0.5 * b], -1) if name in ('jupiter', 'saturn') else I

def build(name):
    P = PLANETS[name]; keys = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'giants.json')))[name]; h = P['wide'] // 2; print(name, flush=True)
    every = [k for f in P['filters'] for k in keys[f]]
    with ThreadPoolExecutor(10) as ex: list(ex.map(fetch, every))
    with ProcessPoolExecutor(6) as ex: got = list(ex.map(project, [(name, k) for k in every]))
    I = np.dstack([merge(name, [s for s in got if s[0] == f], h) for f in P['filters']])
    I = moons(I, MOONS.get(name, [])); I = fill(I, name)
    area = np.cos(R(90 - (np.arange(h) + 0.5) * 180 / h))[:, None, None] * np.ones((1, P['wide'], 1)); white = (I * area).sum((0, 1)) / area.sum(); I = I / white
    I = to_rgb(I, name); I = I + 0.6 * (I - gaussian_filter(I, (2.2 * P['wide'] / 4096 * (1 if P['wide'] == 4096 else 2), 2.2 * P['wide'] / 4096 * (1 if P['wide'] == 4096 else 2), 0)))
    grey = (I @ LUMA)[..., None]; I = grey + (I - grey) * P.get('hue', 1.0)
    I = np.clip(I, 0.02, None) ** P['punch'] * np.array(P['mean'])
    im = Image.fromarray((srgb(I) * 255 + 0.5).astype(np.uint8)); im.save(f'{OUT}/{name}.avif', quality=88 if P['wide'] == 4096 else 90, speed=5, subsampling='4:2:0' if P['wide'] == 4096 else '4:4:4')
    if name == 'saturn':
        S = {f: [(k, s[4]) for k, s in zip(every, got) if s[0] == f] for f in P['filters']}; save_rings(to_rgb(rings(S, white), name) * np.array(P['mean']))
    print('  ', os.path.getsize(f'{OUT}/{name}.avif') // 1024, 'KB', flush=True)

if __name__ == '__main__':
    for n in sys.argv[1:] or NAMES: build(n)
    if all(os.path.exists(f'{OUT}/{n}.avif') for n in NAMES):
        im = Image.new('RGB', (512, 1024))
        for k, n in enumerate(NAMES): im.paste(Image.open(f'{OUT}/{n}.avif').convert('RGB').resize((512, 256), Image.LANCZOS), (0, 256 * k))
        im.save(f'{OUT}/giants.webp', quality=88, method=6)

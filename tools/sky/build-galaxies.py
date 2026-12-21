#!/usr/bin/env python3
"""Builds the photographs of nearby galaxies that the page places in 3D when you fly up to them:
  galaxies/<slug>.jpg  one cutout per galaxy from a real sky survey, north up and EAST LEFT (as seen on the sky),
                       sky subtracted to pure black, foreground Milky Way stars removed, faded to black outside an
                       elliptical aperture, gently stretched (the page draws them with additive blending)
  galaxies.json        [{name, file, fov (full image width, degrees), pa (major axis, degrees east of north),
                         q (apparent minor/major axis ratio), type, survey, credit}]

Which galaxies: the ~80 brightest (by absolute magnitude) of the catalogue in public/sky/sky.json (their names are
copied exactly, so the page can match them), plus Andromeda, Triangulum and the two Magellanic Clouds, which the
page simulates as particle models but shows as they look today with these photos.

Data: cutouts from the CDS hips2fits service (https://alasky.cds.unistra.fr/hips-image-services/hips2fits) of the
HiPS colour surveys DSS2 (all sky; used for the big galaxies, D > 12', where its plates are smoother than the
modern surveys, and for the southern ones), Pan-STARRS1 DR1 (dec > -30, the smaller ones) and, only as a last
resort, the DESI Legacy Imaging Surveys DR10 (deep, but its sky subtraction breaks up around big bright galaxies,
satellite trails show in colour, and it renders blue light cyan). A cutout that is blank, mostly black, uniform or
clearly broken (green cast) is rejected and the next survey is tried.

Processing per galaxy:
  1. sky background: a plane fitted to sigma-clipped border pixels, per colour channel, is subtracted
  2. artefacts and foreground stars: pixels of an impossible pure colour (masked saturated cores, trails); big
     saturated stars away from the galaxy centre are masked with their halo; compact sources standing far above
     a median-filtered background (two scales) are masked too; masked pixels are filled from the surrounding
     unmasked pixels (normalised Gaussian convolution). Thresholds rise on the bright galaxy body, so its own
     star-forming knots mostly survive.
  3. pa, q and extent are measured from the second moments of an outer isophote of the smoothed, cleaned image;
     if that isophote runs into the border the field is widened and fetched again
  4. soft elliptical aperture, asinh stretch on luminance (colours kept), JPEG quality 80
The measured pa/q go into galaxies.json; the table below keeps catalogue values (RC3/NED, rounded) for the
type and the starting field of view, and the script prints measured vs catalogue values.

Usage: python3 tools/sky/build-galaxies.py [name ...]   (needs numpy, Pillow and scipy -- `pip install scipy`;
       downloads are cached in tools/sky/.cache; a full run takes ~5 minutes with a warm cache).
       With names, only those are rebuilt (the others in galaxies.json are kept).
"""
import json, math, os, re, subprocess, sys, time, urllib.parse
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('SKY_CACHE', os.path.join(HERE, '.cache'))
OUT = os.path.join(HERE, '..', '..', 'public', 'sky')
GDIR = os.path.join(OUT, 'galaxies')
os.makedirs(CACHE, exist_ok=True)
os.makedirs(GDIR, exist_ok=True)
HIPS2FITS = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits'
N_BRIGHTEST = 80

DSS, PS1, LEG = 'CDS/P/DSS2/color', 'CDS/P/PanSTARRS/DR1/color-z-zg-g', 'CDS/P/DESI-Legacy-Surveys/DR10/color'
CREDIT = {DSS: 'DSS2 colour (Caltech, STScI, ESO), via CDS hips2fits',
          PS1: 'Pan-STARRS1 DR1 (PS1 Science Consortium, STScI), via CDS hips2fits',
          LEG: 'DESI Legacy Imaging Surveys DR10, via CDS hips2fits'}

EXTRA = [  # not in sky.json's list: simulated as particle models on the page
    {'name': 'Andromeda (M31)', 'ra': 10.6847, 'dec': 41.2690, 'dist': 765, 'mv': -21.5},
    {'name': 'Triangulum (M33)', 'ra': 23.4621, 'dec': 30.6599, 'dist': 840, 'mv': -18.8},
    {'name': 'Large Magellanic Cloud', 'ra': 80.894, 'dec': -69.756, 'dist': 50, 'mv': -18.1},
    {'name': 'Small Magellanic Cloud', 'ra': 13.187, 'dec': -72.829, 'dist': 62, 'mv': -16.8},
]

# name: (D25 major diameter in arcmin, catalogue q, catalogue PA (None: not well defined), type)
# Values are RC3/NED-like, rounded; for heavily obscured ones (Maffei 1, Circinus, Cas 1) D is what shows optically.
KNOWN = {
    'Andromeda (M31)': (190, 0.32, 38, 'spiral'),
    'Triangulum (M33)': (71, 0.59, 23, 'spiral'),
    'Large Magellanic Cloud': (645, 0.85, 170, 'irregular'),   # Magellanic barred spiral; PA of the outer disk
    'Small Magellanic Cloud': (320, 0.58, 45, 'irregular'),
    'Centaurus A (NGC 5128)': (26, 0.78, 35, 'elliptical'),   # giant elliptical / S0 pec with the famous dust lane
    'M81': (27, 0.52, 157, 'spiral'),
    'Sculptor Galaxy (NGC 253)': (27.5, 0.25, 52, 'spiral'),
    'Southern Pinwheel (M83)': (13, 0.89, 45, 'spiral'),
    'IC 342': (21, 0.98, None, 'spiral'),
    'Maffei 1': (8, 0.7, 84, 'elliptical'),                    # behind ~5 mag of Milky Way dust
    'NGC 4945': (20, 0.19, 43, 'spiral'),
    'Circinus Galaxy': (7, 0.44, 30, 'spiral'),
    'M82': (11.2, 0.38, 65, 'irregular'),                      # edge-on starburst
    'NGC 1313': (9.1, 0.76, 170, 'spiral'),
    'NGC 2403': (22, 0.56, 127, 'spiral'),
    'NGC 4236': (22, 0.33, 162, 'spiral'),
    'NGC 7793': (9.3, 0.68, 98, 'spiral'),
    'NGC 4449': (6.2, 0.71, 45, 'irregular'),
    'NGC 247': (21.4, 0.32, 174, 'spiral'),
    'NGC 5102': (8.7, 0.32, 48, 'lenticular'),
    'NGC 55': (32, 0.17, 108, 'spiral'),                       # Magellanic barred spiral seen edge-on
    'NGC 300': (22, 0.71, 111, 'spiral'),
    'NGC 1569': (3.6, 0.5, 120, 'irregular'),
    'NGC 4244': (16.6, 0.11, 48, 'spiral'),
    'NGC2976': (5.9, 0.46, 143, 'spiral'),
    'ESO 274-001': (11, 0.15, 37, 'spiral'),                   # edge-on Scd
    'NGC 4395': (13.2, 0.83, 147, 'spiral'),
    'NGC 3077': (5.4, 0.83, 45, 'irregular'),
    'Cassiopea dIrr 1': (4, 0.8, None, 'irregular'),
    'NGC 4214': (8.5, 0.78, 150, 'irregular'),
    'NGC 1042': (4.7, 0.77, 15, 'spiral'),
    'NGC 4151': (6.3, 0.71, 50, 'spiral'),
    'NGC 5253': (5, 0.38, 45, 'irregular'),
    'UGCA 105': (5, 0.6, None, 'irregular'),
    'IC 2574': (13.2, 0.41, 50, 'irregular'),
    'ESO 383-087': (4, 0.8, None, 'irregular'),
    'Holmberg II': (7.9, 0.8, 15, 'irregular'),
    'NGC 5204': (5, 0.6, 5, 'irregular'),
    'NGC 625': (5.8, 0.33, 92, 'irregular'),
    'NGC 4424': (3.6, 0.5, 95, 'spiral'),
    'NGC 404': (3.5, 1.0, None, 'lenticular'),
    'NGC 5206': (3.2, 0.84, 35, 'lenticular'),
    'NGC 1560': (9.8, 0.19, 23, 'spiral'),
    'NGC 2915': (1.9, 0.53, 129, 'irregular'),
    'NGC 5264': (2.5, 0.68, 60, 'irregular'),
    'NGC 147': (13.2, 0.59, 28, 'elliptical'),
    'IC 4182': (6, 0.92, None, 'spiral'),
    'M110 (NGC 205)': (22, 0.5, 170, 'elliptical'),
    'NGC 2366': (8.1, 0.41, 25, 'irregular'),
    'M32': (8.7, 0.75, 170, 'elliptical'),
    'IC 5152': (5.2, 0.62, 100, 'irregular'),
    "Barnard's Galaxy (NGC 6822)": (15.5, 0.87, 10, 'irregular'),
    'NGC 185': (11.7, 0.85, 35, 'elliptical'),
    'IC 1613': (16, 0.9, 50, 'irregular'),
    'IC 10': (6.3, 0.81, 130, 'irregular'),
    'NGC 3109': (19, 0.19, 93, 'irregular'),                    # Magellanic barred, nearly edge-on
    'NGC 59': (2.6, 0.5, 125, 'lenticular'),
    'Holmberg I': (3.6, 0.83, None, 'irregular'),
    'NGC 4068': (3.2, 0.6, 30, 'irregular'),
    'NGC 5237': (2, 0.75, None, 'irregular'),
    'NGC 5238': (1.7, 0.82, None, 'irregular'),
    'UGCA 442': (6.4, 0.13, 50, 'irregular'),                   # edge-on Magellanic spiral
    'IC 4662': (2.8, 0.6, 105, 'irregular'),
    'NGC 4190': (1.7, 0.95, None, 'irregular'),
    'DDO 165': (3.5, 0.55, 90, 'irregular'),
    'DDO 168': (4, 0.6, 155, 'irregular'),
    'DDO 133': (4.5, 0.7, 0, 'irregular'),
    'DDO 154': (3, 0.6, 35, 'irregular'),
    'Sextans B': (5.1, 0.69, 95, 'irregular'),
    'WLM': (11.5, 0.35, 4, 'irregular'),
    'IC 4316': (1.8, 0.6, None, 'irregular'),
    'IC 3687': (2.5, 0.9, None, 'irregular'),
}
# Galaxies not in KNOWN (the dwarfs, mostly at Mv > -17 with no regular structure) are typed by the fallback in
# type_of(): irregular below Mv -17.5, spiral above; their D comes from the catalogue half-light radius or Mv.


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def fetch(name, url):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 200:
        print('  download', url[:150], flush=True)
        for attempt in range(6):  # hips2fits times out now and then on large fields
            if subprocess.run(['curl', '-sfL', '-m', '600', '-o', p, url]).returncode == 0 and os.path.getsize(p) > 200: break
            time.sleep(5 + 10 * attempt)
        else:
            if os.path.exists(p): os.remove(p)
            return None
    return p


def cutout(hips, ra, dec, fov, px):
    q = urllib.parse.urlencode({'hips': hips, 'width': px, 'height': px, 'fov': f'{fov:.5f}', 'projection': 'TAN',
                                'coordsys': 'icrs', 'ra': f'{ra:.5f}', 'dec': f'{dec:.5f}', 'format': 'jpg'})
    p = fetch(f'gal_{slug(hips)}_{ra:.4f}_{dec:.4f}_{fov:.5f}_{px}.jpg', HIPS2FITS + '?' + q)
    if p is None: return None
    try:
        return np.asarray(Image.open(p).convert('RGB'), dtype=np.float32) / 255
    except Exception:
        os.remove(p)
        return None


def broken(a, hips):
    """Blank coverage, a mostly black / uniform field, or the green/cyan cast of a failed colour composite."""
    L = a.mean(-1)
    if (a.max(-1) < 1.5 / 255).mean() > 0.25: return 'blank/black'   # no data is exactly black
    if np.percentile(L, 99) - np.percentile(L, 5) < 0.05: return 'uniform'
    if hips == LEG:   # its sky subtraction breaks up around big bright galaxies: green / cyan patches
        for lo, hi in ((70, 95), (97, 100)):
            sel = (L >= np.percentile(L, lo)) & (L <= np.percentile(L, hi))
            r, g, b = a[sel].mean(0)
            if g > 1.04 * b and g > 1.25 * r: return 'colour cast'
    return None


# --- processing -------------------------------------------------------------------------------------------------
def clipped(v, n=4):
    m = np.ones(v.shape, bool)
    for _ in range(n):
        med = np.median(v[m]); s = 1.4826 * np.median(np.abs(v[m] - med)) + 1e-6
        m = np.abs(v - med) < 3 * s
    return np.median(v[m]), s, m


def sub_sky(a):
    N = a.shape[0]; b = max(4, N // 14)
    yy, xx = np.mgrid[0:N, 0:N] / N - 0.5
    ring = np.ones((N, N), bool); ring[b:-b, b:-b] = False
    out = np.empty_like(a); sig = []
    for c in range(3):
        v = a[..., c][ring]; _, s, m = clipped(v)
        A = np.stack([np.ones(m.sum()), xx[ring][m], yy[ring][m]], 1)
        coef = np.linalg.lstsq(A, v[m], rcond=None)[0]
        out[..., c] = a[..., c] - (coef[0] + coef[1] * xx + coef[2] * yy)
        sig.append(s)
    return out, float(np.mean(sig))


def fill(a, mask, sigma):
    """Replace masked pixels by a normalised Gaussian average of the unmasked ones around them."""
    w = (~mask).astype(np.float32)
    res = a.copy(); todo = mask.copy(); s = sigma
    for _ in range(6):
        ww = ndi.gaussian_filter(w, s)
        ok = todo & (ww > 0.05)
        for c in range(3):
            v = ndi.gaussian_filter(a[..., c] * w, s)
            res[..., c][ok] = v[ok] / ww[ok]
        todo &= ~ok
        if not todo.any(): break
        s *= 2
    return res


def remove_stars(a, sky_sig, fwhm, centre_r):
    """a: sky-subtracted image. fwhm: typical star size in px. centre_r: radius (px) around the centre that holds
    the galaxy's own bright core."""
    N = a.shape[0]
    yy, xx = np.mgrid[0:N, 0:N]
    rc = np.hypot(xx - N / 2, yy - N / 2)
    total = np.zeros((N, N), bool)
    L = a.mean(-1)
    # 0. artefacts: pixels of an impossible, pure colour (masked saturated cores, coloured satellite trails)
    mx, mn = a.max(-1), a.min(-1)
    odd = ndi.binary_dilation((mx > 0.35) & (mn < 0.12 * mx), iterations=2)
    if odd.any():
        a = fill(a, odd, 2 * fwhm); total |= odd
    # 1. big saturated stars (with halos), away from the galaxy core
    sat = L > 0.80
    lab, n = ndi.label(sat)
    if n:
        idx = np.arange(1, n + 1)
        area = ndi.sum(sat, lab, idx); com = ndi.center_of_mass(sat, lab, idx); objs = ndi.find_objects(lab)
        big = np.zeros((N, N), bool)
        for k, (ar, (y, x)) in enumerate(zip(area, com)):
            if ar < max(4, 0.8 * fwhm ** 2) or math.hypot(x - N / 2, y - N / 2) < centre_r: continue
            sl = objs[k]
            h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
            if max(h, w) > 2.5 * min(h, w) + 2: continue   # elongated: galaxy structure, not a star
            R = math.sqrt(ar / math.pi)
            big |= np.hypot(xx - x, yy - y) < 2.4 * R + 2 * fwhm
            # diffraction spikes / bleed trails along the axes
            sw = max(1, int(round(0.35 * R)))
            ln = int(3.5 * R + 3 * fwhm)
            yi, xi = int(round(y)), int(round(x))
            big[max(0, yi - sw):yi + sw + 1, max(0, xi - ln):xi + ln + 1] = True
            big[max(0, yi - ln):yi + ln + 1, max(0, xi - sw):xi + sw + 1] = True
        if big.any():
            a = fill(a, big, 3 * fwhm); total |= big
    # 2. compact sources well above a local median background, at two scales
    for scale, k_sig, k_rel in ((1, 6, 0.6), (3, 8, 0.9)):
        L = a.mean(-1)
        w = int(2 * round(max(2.5, 3 * scale * fwhm)) + 1)
        bg = ndi.median_filter(L, size=w)
        r = L - bg
        s = 1.4826 * np.median(np.abs(r - np.median(r))) + 1e-5
        s = max(s, 0.3 * sky_sig)
        hi = (r > k_sig * s) & (r > k_rel * np.maximum(bg, 0))   # on the galaxy body a source must stand out a lot
        lo = (r > 2.5 * s) & (r > 0.25 * np.maximum(bg, 0))
        lab, n = ndi.label(lo)
        if not n: continue
        keep = np.unique(lab[hi]); keep = keep[keep > 0]
        if not len(keep): continue
        idx = np.arange(1, n + 1)
        area = ndi.sum(lo, lab, idx)
        maxarea = min(math.pi * (2.5 * fwhm * scale) ** 2 + 6, 0.006 * N * N)
        sel = np.zeros(n + 1, bool); sel[keep] = True
        sel[1:] &= area < maxarea
        m = sel[lab]
        m = ndi.binary_dilation(m, iterations=max(1, int(round(0.6 * fwhm * scale))))
        a = fill(a, m, max(1.5, fwhm * scale)); total |= m
    return a, total


def moments(L, thr):
    """Shape of the isophote L > thr that holds the centre: (pa east of north, q, semi-major axis px, touches edge)."""
    N = L.shape[0]
    m = L > thr
    lab, n = ndi.label(m)
    if not n: return None
    c = N // 2; r = max(2, N // 20)
    cen = lab[c - r:c + r, c - r:c + r]
    ids, cnt = np.unique(cen[cen > 0], return_counts=True)
    if not len(ids): return None
    reg = lab == ids[np.argmax(cnt)]
    reg = ndi.binary_fill_holes(reg)
    y, x = np.nonzero(reg)
    if len(x) < 20: return None
    x = x - x.mean(); y = y - y.mean()
    cxx, cyy, cxy = (x * x).mean(), (y * y).mean(), (x * y).mean()
    ev, evec = np.linalg.eigh(np.array([[cxx, cxy], [cxy, cyy]]))
    vx, vy = evec[:, 1]                         # major axis in image coords (x right = west, y down = south)
    pa = math.degrees(math.atan2(-vx, -vy)) % 180   # east = -x, north = -y
    q = math.sqrt(max(ev[0], 1e-9) / ev[1])
    a = 2 * math.sqrt(ev[1])
    edge = reg[0].any() or reg[-1].any() or reg[:, 0].any() or reg[:, -1].any()
    return pa, q, a, edge


def measure(sm, ssig):
    """Outermost reliable isophote of the smoothed image: (pa, q, a, touches edge), or None."""
    N = sm.shape[0]
    core = np.percentile(sm[N // 2 - N // 16:N // 2 + N // 16, N // 2 - N // 16:N // 2 + N // 16], 90)
    best = None
    for f in (3, 4.5, 7, 11, 17):
        thr = max(f * ssig, 0.012 * core, 0.006)
        m = moments(sm, thr)
        if m is None: continue
        if best is None: best = m
        if not m[3] and m[2] > 0.03 * N:
            return m
    return best


SEEING = {DSS: 3.0, PS1: 1.4, LEG: 1.3}


def process(a, fov, D_px, hips):
    N = a.shape[0]
    ps = fov * 3600 / N                          # arcsec per px
    a, sky_sig = sub_sky(a)
    fwhm = max(1.2, SEEING[hips] / ps)
    a, starmask = remove_stars(a, sky_sig, fwhm, centre_r=max(0.06 * N, 0.1 * D_px))
    L = a.mean(-1)
    sm = ndi.gaussian_filter(L, max(1.0, N / 128))
    r = np.hypot(*(np.mgrid[0:N, 0:N] + 0.5 - N / 2))
    _, ssig, _ = clipped(sm[r > 0.46 * N])
    return a, sky_sig, ssig, measure(sm, ssig), starmask


def finish(a, shape, D_px, q_cat, pa_cat):
    N = a.shape[0]
    pa, q, am, _ = shape if shape else (pa_cat or 0, q_cat, 0.5 * D_px, False)
    A = min(0.47 * N, max(1.3 * am, 0.6 * D_px, 0.12 * N))
    qa = max(q, 0.3)
    B = min(0.47 * N, qa * A + 0.08 * A)
    yy, xx = np.mgrid[0:N, 0:N] + 0.5 - N / 2
    t = math.radians(pa)
    u = (-xx) * math.sin(t) + (-yy) * math.cos(t)     # along the major axis (east = -x, north = -y)
    v = (-xx) * math.cos(t) - (-yy) * math.sin(t)
    rho = np.hypot(u / A, v / B)
    ap = np.clip((1.0 - rho) / 0.35, 0, 1); ap = ap * ap * (3 - 2 * ap)      # soft edge from rho 0.65 to 1.0
    e = np.minimum.reduce([xx + N / 2, N / 2 - xx, yy + N / 2, N / 2 - yy]) / (0.05 * N)   # never show the square
    ap *= np.clip(e, 0, 1)
    L = np.maximum(a.mean(-1), 0)
    # black sky: fade out what does not stand above the noise of the (lightly smoothed) sky
    Ls = ndi.gaussian_filter(L, 1.2)
    _, ns, _ = clipped(Ls[rho > 1.05]) if (rho > 1.05).sum() > 500 else (0, 0.01, 0)
    k = np.clip((Ls - 1.0 * ns) / (3.0 * ns), 0, 1); k = k * k * (3 - 2 * k)
    inside = L[rho < 0.7]
    top = max(np.percentile(inside, 99.8) if inside.size else L.max(), 0.08)
    x = L / top
    beta = 2.5
    y = np.arcsinh(beta * x) / np.arcsinh(beta)
    gain = y / np.maximum(x, 1e-4)
    rgb = np.clip(a / top, 0, None) * (gain * k * ap)[..., None]
    mx = np.maximum(rgb.max(-1, keepdims=True), 1)   # if a channel clips, scale the pixel down (keeps colour)
    return (np.clip(rgb / mx, 0, 1) * 255 + 0.5).astype(np.uint8)


# --- per galaxy ----------------------------------------------------------------------------------------------
def type_of(g):
    if g['name'] in KNOWN: return KNOWN[g['name']][3]
    return 'irregular' if (g['mv'] or 0) > -17.5 else 'spiral'


def diameter(g):
    """Starting guess of the visible diameter in arcmin."""
    if g['name'] in KNOWN: return KNOWN[g['name']][0]
    if g.get('rh'): return max(1.5, 4.5 * g['rh'])
    re_kpc = 10 ** (0.5 - 0.08 * (g['mv'] + 20))
    return max(1.5, 4 * re_kpc / g['dist'] * 3437.75)


def surveys(g, D):
    """DSS2 for the big ones (smooth over large fields); the deeper, sharper modern surveys for the smaller ones."""
    if D >= 12: return [DSS]
    s = [PS1] if g['dec'] > -29.5 else []
    return s + [DSS, LEG]   # Legacy only as a last resort: deep, but satellite trails, cyan cast, broken patches


def build(g):
    known = g['name'] in KNOWN
    D = diameter(g)
    q_cat, pa_cat = (KNOWN[g['name']][1], KNOWN[g['name']][2]) if known else (0.7, None)
    fov = D * (1.3 if known else 1.5) / 60
    px = 512 if (D >= 5 or g['mv'] <= -18) else 256
    print(f"{g['name']}: D {D:.1f}' fov {fov:.3f} deg {px}px", flush=True)
    for hips in surveys(g, D):
        f = fov
        for attempt in range(3):
            raw = cutout(hips, g['ra'], g['dec'], f, px)
            if raw is None: print('  no cutout from', hips); break
            why = broken(raw, hips)
            if why: print('  ', hips, 'rejected:', why); break
            D_px = D / 60 / f * px
            a, sky_sig, ssig, shape, sm = process(raw, f, D_px, hips)
            # unknown size and the isophote runs into the border: widen the field
            if not known and shape and shape[3] and attempt < 2:
                print(f'  isophote touches the border, widening'); f *= 1.4; continue
            break
        if raw is None or why: continue
        img = finish(a, shape, D_px, q_cat, pa_cat)
        name = slug(g['name']) + '.jpg'
        Image.fromarray(img).save(os.path.join(GDIR, name), quality=80, optimize=True, progressive=True)
        pa, q = (shape[0], shape[1]) if shape else (pa_cat or 0, q_cat)
        meas = f"pa {pa:5.1f} q {q:.2f} a {shape[2] * f * 60 / px if shape else 0:.1f}'"
        cat = f"cat pa {pa_cat} q {q_cat} D/2 {D / 2}'" if known else ''
        print(f'  -> {hips}  {meas}  {cat}  stars masked {sm.mean() * 100:.1f}%')
        return {'name': g['name'], 'file': 'galaxies/' + name, 'fov': round(f, 5), 'pa': round(pa, 1), 'q': round(q, 2),
                'type': type_of(g), 'survey': hips, 'credit': CREDIT[hips]}
    print('  FAILED', g['name'])
    return None


def main():
    sky = json.load(open(os.path.join(OUT, 'sky.json')))
    cat = sorted([g for g in sky['galaxies'] if g['mv'] is not None], key=lambda g: g['mv'])[:N_BRIGHTEST]
    todo = EXTRA + cat
    only = set(sys.argv[1:])
    path = os.path.join(OUT, 'galaxies.json')
    old = {e['name']: e for e in json.load(open(path))} if only and os.path.exists(path) else {}
    out = []
    for g in todo:
        if only and g['name'] not in only:
            if g['name'] in old: out.append(old[g['name']])
            continue
        e = build(g)
        if e: out.append(e)
    keep = {os.path.basename(e['file']) for e in out}
    for f in os.listdir(GDIR):
        if f.endswith('.jpg') and f not in keep: os.remove(os.path.join(GDIR, f))
    json.dump(out, open(path, 'w'), indent=0)
    size = sum(os.path.getsize(os.path.join(GDIR, f)) for f in os.listdir(GDIR))
    print(f'{len(out)} galaxies, {size / 1e6:.2f} MB of images')


if __name__ == '__main__':
    main()

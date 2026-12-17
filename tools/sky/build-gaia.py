#!/usr/bin/env python3
"""Builds public/sky/gaia.bin: stars from ESA's Gaia mission (Data Release 3) that the naked-eye catalogue lacks.
  1. every star Gaia measured within 50 parsecs of the Sun (mostly red dwarfs far too faint to see from Earth)
  2. the member stars of well-known star clusters, so that flying to the Pleiades or Omega Centauri shows the
     cluster itself, star by star
Same layout as stars.bin: Float32 x/y/z (equatorial J2000, parsecs), then Int16 absolute magnitude * 100, then
Uint8 colour index (B-V + 0.5) * 80. gaia.json holds the counts.

How far away is each cluster star? Gaia's parallaxes are superb nearby, but across a cluster thousands of
light-years away the error of one star's distance is far larger than the cluster. Plotting the raw distances would
smear every cluster into a long spike pointing at the Sun. So each member gets the most probable distance given
both its own parallax and the fact that it belongs to a roughly round cluster (whose depth is taken to be like its
width on the sky), plus a random part where the measurement decides nothing. For globular clusters that random
part is nearly everything: there the depth of an individual star is drawn, not measured.

Usage: python3 tools/sky/build-gaia.py     (needs numpy; downloads from IRSA's Gaia mirror are cached)
"""
import csv, json, os, subprocess, sys, time, urllib.parse
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('SKY_CACHE', os.path.join(HERE, '.cache'))
OUT = os.path.join(HERE, '..', '..', 'public', 'sky')
TAP = 'https://irsa.ipac.caltech.edu/TAP/sync'
COLS = 'source_id,ra,dec,parallax,parallax_error,pmra,pmdec,phot_g_mean_mag,bp_rp'
LY = 3.26156

# name, RA, Dec, radius (deg), distance (pc; None: measure it), faintest G magnitude, width of the proper-motion cut (mas/yr)
CLUSTERS = [
    ('Pleiades', 56.75, 24.1167, 3.0, 444 / LY, 19, 3.0),
    ('Hyades', 66.75, 15.87, 9.0, 153 / LY, 19, 28.0),
    ('Beehive', 130.025, 19.9833, 2.5, 610 / LY, 19, 2.5),
    ('Alpha Persei', 51.6, 48.9, 3.0, None, 18, 2.5),
    ('Coma Berenices', 186.0, 26.0, 4.5, 86.0, 18, 2.5),
    ('IC 2602', 160.6, -64.4, 1.8, None, 18, 2.0),
    ('Ptolemy Cluster', 268.475, -34.8167, 0.9, 980 / LY, 17.5, 1.5),
    ('Orion Nebula Cluster', 83.82, -5.39, 0.6, 1344 / LY, 18, 2.5),
    ('h Persei', 34.75, 57.13, 0.3, 7600 / LY, 16, 0.6),
    ('Chi Persei', 35.6, 57.14, 0.3, 7600 / LY, 16, 0.6),
    ('Jewel Box', 193.4, -60.37, 0.12, 6400 / LY, 16.5, 0.6),
    ('Wild Duck', 282.775, -6.2667, 0.15, 6100 / LY, 16.5, 0.6),
    ('Omega Centauri', 201.697, -47.4795, 0.45, 5430, 15.6, 1.6),
    ('47 Tucanae', 6.024, -72.081, 0.4, 4520, 15.8, 1.4),
    ('M4', 245.897, -26.526, 0.28, 1850, 16.8, 1.4),
    ('M13', 250.422, 36.460, 0.16, 7400, 17.2, 1.0),
    ('M22', 279.100, -23.905, 0.2, 3300, 16.5, 1.4),
]

def query(name, adql):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 100:
        print('query', name, flush=True)
        for attempt in range(5):
            r = subprocess.run(['curl', '-sfL', '-m', '900', '-o', p, '-G', TAP, '--data-urlencode', 'FORMAT=csv', '--data-urlencode', 'QUERY=' + adql])
            if r.returncode == 0 and os.path.getsize(p) > 100: break
            time.sleep(10 + 10 * attempt)
        else: sys.exit('giving up on ' + name)
    with open(p) as f:
        rows = [r for r in csv.reader(f)][1:]
    out = np.array([[float(x) if x not in ('', 'null') else np.nan for x in r[1:]] for r in rows]).reshape(-1, 8)
    ids = np.array([int(r[0]) for r in rows], dtype=np.uint64)
    return ids, out

def unit(ra, dec):
    ra, dec = np.radians(ra), np.radians(dec)
    return np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], -1)

def gauss(ids):   # a repeatable "random" number per star, from its Gaia number
    h = (ids * np.uint64(0x9E3779B97F4A7C15)) >> np.uint64(11)
    u1 = (h.astype(np.float64) + 0.5) / 2 ** 53
    h2 = ((ids ^ np.uint64(0xD6E8FEB86659FD93)) * np.uint64(0xC2B2AE3D27D4EB4F)) >> np.uint64(11)
    u2 = (h2.astype(np.float64) + 0.5) / 2 ** 53
    return np.sqrt(-2 * np.log(u1)) * np.cos(2 * np.pi * u2)

def photometry(g, bprp):
    x = np.where(np.isnan(bprp), 1.0, np.clip(bprp, -0.5, 4.5))
    v = g - (-0.02704 + 0.01424 * x - 0.2156 * x * x + 0.01426 * x ** 3)       # Gaia DR3 documentation, G - V from BP - RP
    bv = np.clip(0.9 * x - 0.12 * x * x, -0.4, 2.2)                           # rough: Sun 0.82 -> 0.65, red dwarf 2.5 -> 1.5
    return v, bv

# --- 1. the Sun's neighbourhood --------------------------------------------------------------------------------
ids, a = query('gaia_50pc.csv', f'SELECT {COLS} FROM gaia_dr3_source WHERE parallax > 20 AND parallax_over_error > 10 AND visibility_periods_used > 8 AND ruwe < 4')
ra, dec, plx, err, pmra, pmdec, g, bprp = a.T
# faint false detections with large made-up parallaxes crowd towards the Milky Way's plane: ask for a colour too
ok = ~np.isnan(g) & ~np.isnan(bprp) & (g < 19.5)
dist = 1000 / plx
# drop what the naked-eye catalogue (HYG) already has: compare at epoch 2000, where HYG's positions are
# (the same stars in the same order as tools/sky/util.mjs loadStars writes them to stars.bin)
hyg = []
with open(os.path.join(CACHE, 'hyg.csv')) as f:
    for r in csv.DictReader(f):
        if r['id'] == '0' or r['mag'] == '' or r['dist'] == '': continue
        hyg.append((float(r['ra']) * 15, float(r['dec']), float(r['dist']), float(r['mag']), float(r['pmra'] or 0), float(r['pmdec'] or 0)))
hyg.sort(key=lambda h: (0 if h[2] < 100000 else 1, h[3]))
hyg = np.array(hyg); hu = unit(hyg[:, 0], hyg[:, 1])
check = np.frombuffer(open(os.path.join(OUT, 'stars.bin'), 'rb').read(), '<f4', 3 * len(hyg)).reshape(-1, 3)
if len(hyg) * 15 != os.path.getsize(os.path.join(OUT, 'stars.bin')) or np.abs(check[:50000] - hu[:50000] * hyg[:50000, 2:3]).max() > 1e-2:
    sys.exit('the star order here no longer matches stars.bin')
cell = lambda u: np.floor((u + 1) * 900).astype(np.int64)        # cells of about 4 arc minutes
table = {}
for i, c in enumerate(cell(hu)): table.setdefault(tuple(c), []).append(i)
def in_hyg(ra, dec, pmra, pmdec, mask):
    ra0 = ra - np.nan_to_num(pmra) * 16 / 3.6e6 / np.cos(np.radians(dec)); dec0 = dec - np.nan_to_num(pmdec) * 16 / 3.6e6
    gu = unit(ra0, dec0); dup = np.zeros(len(ra), bool)
    for i, c in enumerate(cell(gu)):
        if not mask[i]: continue
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for j in table.get((c[0] + dx, c[1] + dy, c[2] + dz), ()):
                        if np.dot(gu[i], hu[j]) > np.cos(np.radians(25 / 3600)): dup[i] = True
    return dup
dup = in_hyg(ra, dec, pmra, pmdec, ok)
keep = ok & ~dup
print(f'within 50 pc: {len(ra)} measured, {ok.sum()} with colours, {dup.sum()} already in the naked-eye catalogue, {keep.sum()} new')
v, bv = photometry(g[keep], bprp[keep])
P = [unit(ra[keep], dec[keep]) * dist[keep][:, None]]; M = [v - 5 * np.log10(dist[keep] / 10)]; B = [bv]
seen = set(ids[keep].tolist())
report = {'near': int(keep.sum()), 'clusters': {}, 'moved': []}

# --- 2. star clusters ------------------------------------------------------------------------------------------
for name, cra, cdec, rad, dc, gmax, tol in CLUSTERS:
    key = name.lower().replace(' ', '_')
    ids, a = query(f'gaia_{key}.csv', f"SELECT {COLS} FROM gaia_dr3_source WHERE CONTAINS(POINT('ICRS', ra, dec), CIRCLE('ICRS', {cra}, {cdec}, {rad})) = 1 "
                   f'AND phot_g_mean_mag < {gmax} AND parallax IS NOT NULL AND ruwe < 4')
    ra, dec, plx, err, pmra, pmdec, g, bprp = a.T
    if dc is None:   # no entry in the scene's catalogue: take the distance from the stars themselves
        near = (plx > 4) & (plx / err > 20)
        hist, edges = np.histogram(plx[near], bins=np.arange(4, 30, 0.25)); k = hist.argmax()
        dc = 1000 / np.median(plx[near & (plx > edges[k] - 0.4) & (plx < edges[k + 1] + 0.4)])
    pc = 1000 / dc
    inplx = np.abs(plx - pc) < 3 * err + 0.12 * pc + 0.05
    # the cluster's own motion across the sky: where the proper motions pile up
    step = tol / 2.5
    hx = np.round(pmra[inplx] / step).astype(int); hy = np.round(pmdec[inplx] / step).astype(int)
    cells, counts = np.unique(np.stack([hx, hy], 1), axis=0, return_counts=True)
    mx, my = cells[counts.argmax()] * step
    for _ in range(3):
        m = inplx & (np.hypot(pmra - mx, pmdec - my) < tol)
        mx, my = np.median(pmra[m]), np.median(pmdec[m])
    m = inplx & (np.hypot(pmra - mx, pmdec - my) < tol) & ~np.isnan(g)
    m &= ~np.isin(ids, np.fromiter(seen, dtype=np.uint64)) if seen else True
    m &= ~in_hyg(ra, dec, pmra, pmdec, m)                                         # bright members are in the naked-eye catalogue
    ids, ra, dec, plx, err, g, bprp = ids[m], ra[m], dec[m], plx[m], err[m], g[m], bprp[m]
    u = unit(ra, dec); c = unit(np.array([cra]), np.array([cdec]))[0]
    across = dc * np.sqrt(np.clip(1 - (u @ c) ** 2, 0, 1))                       # distance from the cluster's axis, pc
    sig_c = np.sqrt(np.mean(across ** 2) / 2)                                    # spread in one direction
    core = np.sqrt(np.median(across ** 2) / 1.386)                               # ... of the dense middle, less fooled by the outskirts
    sig_c = min(sig_c, 2.5 * core)
    d_meas = 1000 / np.clip(plx, pc * 0.3, None); sig_m = d_meas * err / np.clip(plx, pc * 0.3, None)
    w = sig_c ** 2 / (sig_c ** 2 + sig_m ** 2)
    d = dc + w * (d_meas - dc) + np.sqrt(1 - w) * sig_c * gauss(ids)
    # The naked-eye catalogue has the bright members at distances the Hipparcos satellite measured one by one, which
    # are off by more than the cluster is deep (for the Pleiades famously so). Put them where the cluster is.
    moved = 0
    if 60 < dc < 700:
        hm = (hu @ c > np.cos(np.radians(rad))) & (np.abs(hyg[:, 2] - dc) < 0.3 * dc) & (np.hypot(hyg[:, 4] - mx, hyg[:, 5] - my) < tol + 4)
        idx = np.nonzero(hm)[0]
        hd = dc + sig_c * gauss(idx.astype(np.uint64) + np.uint64(977))
        for i, dd in zip(idx, hd): report['moved'].append([int(i)] + [round(float(x), 3) for x in hu[i] * dd])
        moved = len(idx)
    v, bv = photometry(g, bprp)
    P.append(u * d[:, None]); M.append(v - 5 * np.log10(d / 10)); B.append(bv)
    seen.update(ids.tolist())
    report['clusters'][name] = {'stars': int(len(d)), 'bright': moved, 'distPc': round(float(dc), 1), 'measured': round(float(np.mean(w)), 3)}
    print(f'{name}: {moved} bright +', f'{len(d)} members at {dc:.0f} pc, motion ({mx:.2f}, {my:.2f}) mas/yr, depth {sig_c:.2f} pc, measured share of depth {np.mean(w):.2f}')

P = np.concatenate(P).astype('<f4'); M = np.concatenate(M); B = np.concatenate(B)
n = len(P); report['n'] = n
with open(os.path.join(OUT, 'gaia.bin'), 'wb') as f:
    f.write(P.tobytes())
    f.write(np.clip(np.round(M * 100), -32000, 32000).astype('<i2').tobytes())
    f.write(np.clip(np.round((B + 0.5) * 80), 0, 254).astype(np.uint8).tobytes())
with open(os.path.join(OUT, 'gaia.json'), 'w') as f: json.dump(report, f)
print(f'gaia.bin: {n} stars, {n * 15 / 1e6:.2f} MB')

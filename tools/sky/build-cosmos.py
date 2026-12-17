#!/usr/bin/env python3
"""Builds the large-scale-structure assets in public/sky/:
  cosmos.bin   galaxies and quasars with measured redshifts from the Sloan Digital Sky Survey (DR17), as comoving
               positions (equatorial J2000, Int16 x/y/z in units given in cosmos.json), in random order
  cosmos.json  counts, units, the cosmology used
  cmb.jpg      the cosmic microwave background (WMAP 9-year ILC map, NASA/LAMBDA), Galactic coordinates,
               plate carree, longitude 0 in the middle increasing to the left, +-200 microkelvin
Usage: python3 tools/sky/build-cosmos.py      (needs numpy, Pillow, healpy; downloads are cached in tools/sky/.cache)
"""
import json, os, subprocess, sys, time, urllib.parse
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('SKY_CACHE', os.path.join(HERE, '.cache'))
OUT = os.path.join(HERE, '..', '..', 'public', 'sky')
os.makedirs(CACHE, exist_ok=True)

H0, OM, OR = 67.7, 0.31, 9.1e-5          # Planck 2018, rounded; flat
OL = 1 - OM - OR
C = 299792.458
N_GAL, N_QSO = 600_000, 80_000

def fetch(name, url):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 200:
        print('download', url[:110], flush=True)
        for attempt in range(8):  # SkyServer answers with an error now and then, and asks for at most 60 queries a minute
            if subprocess.run(['curl', '-sfL', '-m', '900', '-o', p, url]).returncode == 0: break
            time.sleep(10 + 10 * attempt)
        else: sys.exit('giving up on ' + url)
        time.sleep(1.5)
    return p

def sdss(name, where, lo, hi):
    sql = f"select ra,dec,z from SpecObj where {where} and zWarning=0 and ra>={lo} and ra<{hi}"
    url = 'https://skyserver.sdss.org/dr17/SkyServerWS/SearchTools/SqlSearch?cmd=' + urllib.parse.quote(sql) + '&format=csv'
    p = fetch(f'sdss_{name}_{lo:03d}.csv', url)
    rows = np.loadtxt(p, delimiter=',', skiprows=2, ndmin=2) if os.path.getsize(p) > 40 else np.zeros((0, 3))
    if len(rows) >= 500000: sys.exit(f'{p}: hit the 500,000 row limit, use smaller slices')
    return rows

def comoving_mpc(z):
    zz = np.concatenate([[0], np.logspace(-4, np.log10(1200), 6000)])
    e = np.sqrt(OM * (1 + zz) ** 3 + OR * (1 + zz) ** 4 + OL)
    d = np.concatenate([[0], np.cumsum(np.diff(zz) * 0.5 * (1 / e[1:] + 1 / e[:-1]))]) * C / H0
    return np.interp(z, zz, d)

def to_xyz(rows, unit):
    ra, dec, d = np.radians(rows[:, 0]), np.radians(rows[:, 1]), comoving_mpc(rows[:, 2]) / unit
    xyz = np.stack([d * np.cos(dec) * np.cos(ra), d * np.cos(dec) * np.sin(ra), d * np.sin(dec)], axis=1)
    assert np.abs(xyz).max() < 32767
    return np.round(xyz).astype('<i2')

rng = np.random.default_rng(1)
gal = np.concatenate([sdss('gal', "class='GALAXY' and z between 0.003 and 0.25", a, a + 10) for a in range(0, 360, 10)])
qso = np.concatenate([sdss('qso', "class='QSO' and z between 0.3 and 7", a, a + 20) for a in range(0, 360, 20)])
print(f'SDSS: {len(gal)} galaxies, {len(qso)} quasars')
N_GAL_ALL, N_QSO_ALL = len(gal), len(qso)
gal = gal[rng.permutation(len(gal))[:N_GAL]]
qso = qso[rng.permutation(len(qso))[:N_QSO]]
UG, UQ = 0.04, 0.3   # Mpc per unit
with open(os.path.join(OUT, 'cosmos.bin'), 'wb') as f:
    f.write(to_xyz(gal, UG).tobytes()); f.write(to_xyz(qso, UQ).tobytes())
meta = {'galaxies': {'n': len(gal), 'unitMpc': UG, 'zMax': 0.25}, 'quasars': {'n': len(qso), 'unitMpc': UQ, 'zMax': round(float(qso[:, 2].max()), 2)},
        'cosmology': {'H0': H0, 'Om': OM, 'Or': OR}, 'cmbMpc': round(float(comoving_mpc(1090)), 1), 'inSurvey': {'galaxies': int(N_GAL_ALL), 'quasars': int(N_QSO_ALL)}}
json.dump(meta, open(os.path.join(OUT, 'cosmos.json'), 'w'))
print(meta)

# --- the microwave background ---------------------------------------------------------------------------
import healpy as hp
from PIL import Image
m = hp.read_map(fetch('wmap_ilc_9yr_v5.fits', 'https://lambda.gsfc.nasa.gov/data/map/dr5/dfp/ilc/wmap_ilc_9yr_v5.fits'), field=0)
W, Hh = 1536, 768
lon = np.radians(180 - (np.arange(W) + 0.5) * 360 / W)            # longitude 0 in the middle, increasing to the left (as seen on the sky)
lat = np.radians(90 - (np.arange(Hh) + 0.5) * 180 / Hh)
L, B = np.meshgrid(lon, lat)
t = hp.get_interp_val(m, np.pi / 2 - B, L % (2 * np.pi))           # millikelvin
x = np.clip(t / 0.2, -1, 1) * 0.5 + 0.5
stops = np.array([[0.0, 8, 30, 120], [0.25, 30, 120, 215], [0.5, 235, 235, 215], [0.75, 240, 150, 40], [1.0, 150, 20, 20]])
rgb = np.stack([np.interp(x, stops[:, 0], stops[:, k]) for k in (1, 2, 3)], axis=-1).astype(np.uint8)
Image.fromarray(rgb).save(os.path.join(OUT, 'cmb.jpg'), quality=82)
print('cmb.jpg written; rms', float(np.std(t)) * 1000, 'microkelvin')

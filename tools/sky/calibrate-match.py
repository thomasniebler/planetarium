#!/usr/bin/env python3
"""Measures the limits of tools/sky/match.mjs and checks the galaxy rule of tools/sky/build-south.mjs, in the area that
6dFGS and the Sloan survey both covered. Changes no file of the page.
Original SDSS positions: the DR7 spectra in STScI's public archive (only the columns RA and DEC are read, about 26 MB of
91 GB). They carry no redshift; that comes from our own cosmos.bin (DR17), whose places are rounded: a pair counts only if exactly
one of its galaxies can be the one at that position.
Usage: python3 tools/sky/calibrate-match.py heasarc_sixdfgs.tdat.gz      (needs numpy, scipy, pyarrow, requests)
"""
import concurrent.futures as cf, gzip, io, json, os, re, sys, time
import numpy as np, pyarrow as pa, pyarrow.parquet as pq, requests
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__)); SKY = os.path.join(HERE, '..', '..', 'public', 'sky'); CACHE = os.environ.get('SKY_CACHE', os.path.join(HERE, '.cache'))
BUCKET, FOLDER = 'https://stpubdata.s3.amazonaws.com/', 'sdss/public/hats/sdss_dr7_spectra/sdss_dr7_spectra/dataset/'
C, AS = 299792.458, np.pi / 648000
web = requests.Session()

class Remote(io.RawIOBase):  # a file read in pieces over HTTP
    def __init__(self, key, size): self.key, self.size, self.at = key, size, 0
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.at
    def seek(self, o, whence=0): self.at = [0, self.at, self.size][whence] + o; return self.at
    def read(self, n=-1):
        end = self.size if n is None or n < 0 else min(self.size, self.at + n)
        if end <= self.at: return b''
        for attempt in range(6):
            try:
                r = web.get(BUCKET + self.key, headers={'Range': f'bytes={self.at}-{end - 1}'}, timeout=120)
                if r.status_code == 206 and len(r.content) == end - self.at: self.at = end; return r.content
            except requests.RequestException: pass
            time.sleep(1 + 2 * attempt)
        raise IOError(self.key)
    def readinto(self, b): d = self.read(len(b)); b[:len(d)] = d; return len(d)

def positions():
    p = os.path.join(CACHE, 'sdss-dr7-positions.parquet')
    if not os.path.exists(p):
        os.makedirs(CACHE, exist_ok=True)
        listing = web.get(BUCKET, params={'list-type': 2, 'prefix': FOLDER, 'max-keys': 1000}, timeout=60).text
        keys = [(k, int(n)) for k, n in re.findall(r'<Key>([^<]*)</Key>.*?<Size>(\d+)', listing) if 'Npix' in k]
        with cf.ThreadPoolExecutor(8) as ex: pq.write_table(pa.concat_tables(ex.map(lambda k: pq.ParquetFile(Remote(*k)).read(columns=['RA', 'DEC']), keys)), p)
    t = pq.read_table(p); return t['RA'].to_numpy(), t['DEC'].to_numpy()

def xyz(ra, dec): a, d = np.radians(ra), np.radians(dec); return np.stack([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), np.sin(d)], 1)

lines = [l.rstrip('\n') for l in gzip.open(sys.argv[1], 'rt', encoding='latin1')]; i0 = lines.index('<DATA>')
names = next(l for l in lines[:i0] if l.startswith('line[1]')).split('=')[1].split()
rows = [dict(zip(names, l.split('|'))) for l in lines[i0 + 1:] if '|' in l]
num = lambda k: np.array([float(r[k] or 'nan') for r in rows])
ra, dec, cz, q, image, ref = [num(k) for k in ('ra', 'dec', 'radial_velocity', 'radial_velocity_qualflag', 'supercosmos_class', 'ref_radial_velocity')]
spectrum = np.array([bool(re.fullmatch(r'[1-5](:[1-5])*', r['template_code'].strip())) for r in rows])
use = np.where(np.isin(q, [3, 4]) & (cz / C >= .003) & (cz / C <= .25) & (ref == 126))[0]      # (its own redshifts only)
at = xyz(ra[use], dec[use]); orig = xyz(*positions()); tree = cKDTree(orig)

edges = [0, .5, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20]
real, k = tree.query(at, distance_upper_bound=60 * AS); real = real / AS
chance = tree.query(xyz(ra[use], dec[use] + .1), distance_upper_bound=60 * AS)[0] / AS      # the same list 6 arcminutes off: only chance
print('arcsec     ', edges); print('pairs      ', np.histogram(real, edges)[0]); print('by chance  ', np.histogram(chance, edges)[0])
total = (real < 8).sum() - (chance < 8).sum()
for a in (2, 3, 4, 5, 6): print(f'within {a} arcsec: {((real < a).sum() - (chance < a).sum()) / total:.3f} of the true pairs, {(chance < a).sum()} by chance')

m = json.load(open(os.path.join(SKY, 'cosmos.json'))); n = m['galaxies']['n']; p = np.fromfile(os.path.join(SKY, 'cosmos.bin'), '<i2').reshape(-1, 3)[:n].astype(float)
Om, Or, H0 = (m['cosmology'][x] for x in ('Om', 'Or', 'H0')); zz = np.linspace(0, .3, 30001); e = np.sqrt(Om * (1 + zz) ** 3 + Or * (1 + zz) ** 4 + 1 - Om - Or)
far = np.concatenate([[0], np.cumsum(np.diff(zz) * .5 * (1 / e[1:] + 1 / e[:-1]))]) * C / H0 / m['galaxies']['unitMpc']
r = np.linalg.norm(p, axis=1); u = p / r[:, None]; v = np.interp(r, far, zz) * C; ours = cKDTree(u)
def candidates(j): return [c for c in ours.query_ball_point(orig[j], 60 * AS) if np.linalg.norm(u[c] - orig[j]) * r[c] < .9]
dv = np.array([cz[use[i]] - v[c[0]] for i in np.where(real < 4)[0] if len(c := candidates(k[i])) == 1]); core = dv[abs(dv) < 1000]
print(f'{len(dv)} pairs with a redshift from both: median difference {np.median(core):.0f} km/s, scatter {1.4826 * np.median(abs(core - np.median(core))):.0f}, 95 / 99 % within {np.percentile(abs(core), 95):.0f} / {np.percentile(abs(core), 99):.0f} km/s, discordant (over 1000) {(abs(dv) >= 1000).sum()}')

print('Does SDSS call it a galaxy? (our file holds', round(n / m['inSurvey']['galaxies'], 3), 'of its galaxies, so that is the most there can be)')
for name, mask in (('extended on the plates', image == 1), ('only the spectrum says so', (image != 1) & spectrum), ('neither: left out', (image != 1) & ~spectrum)):
    pick = [i for i in np.where(real < 4)[0] if mask[use[i]]]; yes = sum(any(abs(v[c] - cz[use[i]]) < 1000 for c in candidates(k[i])) for i in pick)
    print(f'  {name}: {yes} of {len(pick)} = {yes / max(1, len(pick)):.2f}')

// Builds the real-sky assets in public/sky/ from public catalogues and image archives:
//   stars.bin     HYG 4.1 (Hipparcos + Yale + Gliese): positions in parsecs, absolute magnitude, colour index
//   sky.json      star names, the 88 constellations, nebulae and clusters, globular clusters, galaxies, photo placement
//   milkyway.jpg  NASA/GSFC Scientific Visualization Studio, Deep Star Maps 2020 (the Milky Way without stars)
//   photos/*.jpg  ESO and ESA/Hubble photographs
// Usage: node tools/sky/build.mjs      (needs curl, ImageMagick `convert` and `ffmpeg`; downloads are cached)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, fetchFile, parseCSV, RAD, dirOf, sepDeg, loadStars } from './util.mjs';
import { DSOS, PHOTOS, NEIGHBOURS, ALIASES, STAR_ALIASES } from './objects.mjs';

mkdirSync(join(OUT, 'photos'), { recursive: true });

const D3 = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/';
const LVDB = 'https://raw.githubusercontent.com/apace7/local_volume_database/main/data/';
const SOURCES = {
  'hyg.csv': 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv',
  'constellations.json': D3 + 'constellations.json',
  'constellations.lines.json': D3 + 'constellations.lines.json',
  'messier.json': D3 + 'messier.json',
  'lvdb_dwarf_all.csv': LVDB + 'dwarf_all.csv',
  'lvdb_gc_harris.csv': LVDB + 'gc_harris.csv',
  'mw4k.exr': 'https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k.exr',
};
const text = (name) => readFileSync(fetchFile(name, SOURCES[name]), 'utf8');

const r4 = (x) => Math.round(x * 1e4) / 1e4;

// --- stars ----------------------------------------------------------------------------------------------
const stars = loadStars(text('hyg.csv'));
const nKnown = stars.filter((s) => s.known).length, N = stars.length;
const buf = Buffer.alloc(N * 15);
stars.forEach((s, i) => {
  for (let k = 0; k < 3; k++) buf.writeFloatLE(s.dir[k] * s.dist, 12 * i + 4 * k);
  const abs = s.mag - 5 * Math.log10(s.dist / 10);
  buf.writeInt16LE(Math.max(-32000, Math.min(32000, Math.round(abs * 100))), 12 * N + 2 * i);
  buf.writeUInt8(Number.isNaN(s.ci) ? 255 : Math.max(0, Math.min(254, Math.round((s.ci + 0.5) * 80))), 14 * N + i);
});
writeFileSync(join(OUT, 'stars.bin'), buf);
const GREEK = { Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ', Nu: 'ν',
  Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω' };
const bayer = (s) => { const m = /([A-Z][a-z]{1,2})(\d?)\s*([A-Z][A-Za-z]{2})$/.exec(s.bf); return m && GREEK[m[1]] ? `${GREEK[m[1]]}${m[2] ? ['', '¹', '²', '³'][m[2]] ?? '' : ''} ${m[3]}` : ''; };
const names = stars.filter((s) => s.proper).map((s) => [s.i, STAR_ALIASES[s.proper] ?? s.proper, bayer(s)]);

// --- constellations: match every line vertex to the catalogue star it was drawn through -------------------------
const bright = stars.filter((s) => s.mag < 7.2);
const cell = (ra, dec) => `${Math.floor(((ra % 360) + 360) % 360 / 3)}_${Math.floor((dec + 90) / 3)}`;
const grid = new Map();
for (const s of bright) { const k = cell(s.ra, s.dec); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }
let missed = 0, total = 0;
function nearestStar(ra, dec) {
  const d = dirOf(ra, dec), w = Math.min(60, Math.ceil(1 / Math.max(0.02, Math.cos(dec * RAD))));
  let best = null, bd = 0.35; // degrees; among several candidates that close the brightest wins
  for (let a = -w; a <= w; a++) for (let b = -1; b <= 1; b++) {
    for (const s of grid.get(cell(ra + 3 * a, Math.max(-89.9, Math.min(89.9, dec + 3 * b)))) ?? []) {
      const sd = sepDeg(d, s.dir);
      if (sd < bd && (!best || sd < 0.05 || s.mag < best.mag)) { if (sd < 0.05) bd = sd; best = s; }
    }
  }
  total++; if (!best) missed++;
  return best;
}
// names as the IAU writes them (Latin); Serpens comes in two parts under one id, in the same order in both files
const cnames = {};
for (const f of JSON.parse(text('constellations.json')).features) (cnames[f.id] ??= []).push(f);
const constellations = JSON.parse(text('constellations.lines.json')).features.map((f) => {
  const lines = f.geometry.coordinates.map((line) => line.map(([lon, lat]) => nearestStar((lon + 360) % 360, lat)?.i).filter((i) => i !== undefined));
  const c = cnames[f.id].shift();
  const [lon, lat] = c.geometry.coordinates;
  return { id: f.id, name: c.properties.name, ra: r4((lon + 360) % 360), dec: r4(lat), lines: lines.filter((l) => l.length > 1) };
});
console.log(`constellations: ${constellations.length}, line vertices without a star: ${missed}/${total}`);

// --- nebulae, clusters, photographs -------------------------------------------------------------------------
const messier = Object.fromEntries(JSON.parse(text('messier.json')).features.map((f) => [f.id, f.geometry.coordinates]));
const photos = PHOTOS.map(({ key, ra, dec, fov, north, credit, page }) => ({ key, ra: r4(ra), dec: r4(dec), fov, north, credit, page }));
const photoBy = Object.fromEntries(photos.map((p) => [p.key, p]));
const dsos = DSOS.map((o) => {
  let { ra, dec } = o;
  if (o.m) { const c = messier['M' + o.m]; if (!c) throw new Error('no M' + o.m); ra = (c[0] + 360) % 360; dec = c[1]; }
  const p = o.photo && photoBy[o.photo];
  if (o.photo && !p) throw new Error('no photo ' + o.photo);
  if (p) { const s = sepDeg(dirOf(ra, dec), dirOf(p.ra, p.dec)) * 60; if (s > Math.max(o.size, p.fov[0]) * 0.6) console.warn(`! ${o.name}: photo centre is ${s.toFixed(1)}' away`); }
  return { key: o.key, name: o.name, ra: r4(ra), dec: r4(dec), dist: o.dist, size: o.size, type: o.type, photo: o.photo, note: o.note };
});

// --- globular clusters and galaxies (Local Volume Database, Pace 2025) -----------------------------------------
const SIMULATED = new Set(['LMC', 'SMC', 'M 33', 'M 31']); // these are particle models in the scene
const num = (x) => (x === '' || x === undefined ? null : Number(x));
const lv = (r, extra) => ({ name: ALIASES[r.name] ?? r.name, ra: r4(Number(r.ra)), dec: r4(Number(r.dec)), dist: Number(r.distance),
  mv: num(r.M_V), rh: num(r.rhalf), ...extra });
const globulars = parseCSV(text('lvdb_gc_harris.csv')).filter((r) => r.distance).map((r) => lv(r, { famous: r.name in ALIASES || undefined }))
  .sort((a, b) => (a.mv ?? 0) - (b.mv ?? 0));
const hostName = { mw: 'Milky Way', m_031: 'Andromeda', m_033: 'Triangulum', lmc: 'Milky Way', smc: 'Milky Way' };
const galaxies = parseCSV(text('lvdb_dwarf_all.csv'))
  .filter((r) => r.distance && Number(r.distance) < 5000 && !SIMULATED.has(r.name) && r.confirmed_real !== '0')
  // shape on the sky (for the generated close-ups): ellipticity 1 - b/a, long axis from north through east; gas seen in radio
  .map((r) => lv(r, { host: hostName[r.host] ?? (Number(r.distance) < 1400 ? 'Local Group' : 'beyond'),
    ell: num(r.ellipticity) ?? undefined, pa: num(r.position_angle) ?? undefined, gas: Number(r.flux_HI) > 0 || undefined }))
  .concat(NEIGHBOURS.map((g) => ({ name: g.name, ra: g.ra, dec: g.dec, dist: g.dist, mv: g.mv, rh: null, host: 'beyond' })))
  .sort((a, b) => (a.mv ?? 0) - (b.mv ?? 0));
const pic = globulars.find((g) => g.name === 'Omega Centauri'); if (!pic) throw new Error('Omega Centauri missing'); pic.photo = 'omegacen';

writeFileSync(join(OUT, 'sky.json'), JSON.stringify({ stars: { n: N, known: nKnown }, names, constellations, dsos, photos, globulars, galaxies }));
console.log(`stars: ${N} (${nKnown} with a distance), named: ${names.length}, nebulae/clusters: ${dsos.length}, globulars: ${globulars.length}, galaxies: ${galaxies.length}`);

// --- images ---------------------------------------------------------------------------------------------
for (const p of PHOTOS) {
  const src = fetchFile(`photo_${p.key}.jpg`, p.url);
  execFileSync('convert', [src, '-resize', '1024x1024>', '-strip', '-quality', '84', join(OUT, 'photos', `${p.key}.jpg`)]);
}
// The star map is linear light in an EXR; lift the shadows before 8-bit JPEG so that the faint outer band survives.
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', fetchFile('mw4k.exr', SOURCES['mw4k.exr']), '-vf', 'eq=gamma=1.5', '-q:v', '3', join(OUT, 'milkyway.jpg')]);
console.log('images written');

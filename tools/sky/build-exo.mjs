// Builds public/sky/exo.json: the known planets of other stars, from the NASA Exoplanet Archive (table
// "pscomppars": one row per planet with the best available values). Hosts that are in the star catalogue
// (public/sky/stars.bin) are linked to their star there; the others bring their own position.
// Usage: node tools/sky/build-exo.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, fetchFile, parseCSV, dirOf, sepDeg, loadStars } from './util.mjs';

const COLS = 'pl_name,hostname,hip_name,hd_name,ra,dec,sy_dist,sy_vmag,st_teff,st_lum,st_mass,pl_orbsmax,pl_orbper,pl_orbeccen,pl_rade,pl_bmasse,pl_eqt,disc_year,discoverymethod';
const URL = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(`select ${COLS} from pscomppars`).replace(/%20/g, '+')}&format=csv`;
const rows = parseCSV(readFileSync(fetchFile('exoplanets.csv', URL), 'utf8'));
const stars = loadStars(readFileSync(fetchFile('hyg.csv', 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv'), 'utf8'));
const known = stars.filter((s) => s.known);
const byHip = new Map(known.filter((s) => s.hip).map((s) => [s.hip, s])), byHd = new Map(known.filter((s) => s.hd).map((s) => [s.hd, s]));
const cell = (ra, dec) => `${Math.floor(ra)}_${Math.floor(dec + 90)}`;
const grid = new Map();
for (const s of known) { const k = cell(s.ra, s.dec); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }

const num = (x, d = 4) => (x === '' || x === undefined ? null : Number(Number(x).toPrecision(d)));
const systems = new Map();
let noDist = 0;
for (const r of rows) {
  if (r.sy_dist === '' || r.ra === '') { noDist++; continue; }
  let sys = systems.get(r.hostname);
  if (!sys) {
    const ra = Number(r.ra), dec = Number(r.dec), dist = Number(r.sy_dist), dir = dirOf(ra, dec);
    // the same star in the catalogue: by Hipparcos or Henry Draper number, else by place (1 arcminute, similar distance)
    let star = byHip.get(r.hip_name.replace(/^HIP\s*/, '').replace(/\s*[A-D]$/, '')) ?? byHd.get(r.hd_name.replace(/^HD\s*/, '').replace(/\s*[A-D]$/, ''));
    if (star && sepDeg(dir, star.dir) > 0.2) star = undefined; // a wrong cross-identification
    if (!star) {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of grid.get(cell((ra + a + 360) % 360, dec + b)) ?? []) {
        if (sepDeg(dir, s.dir) < 1 / 60 && Math.abs(s.dist / dist - 1) < 0.25 && (!star || s.mag < star.mag)) star = s;
      }
    }
    sys = { name: r.hostname, ra: num(r.ra, 8), dec: num(r.dec, 8), dist: num(r.sy_dist, 6), v: num(r.sy_vmag), teff: num(r.st_teff),
      lum: r.st_lum === '' ? null : Number(Math.pow(10, Number(r.st_lum)).toPrecision(3)), mass: num(r.st_mass, 3), star: star?.i, planets: [] };
    systems.set(r.hostname, sys);
  }
  // [name, orbit radius AU, period days, eccentricity, radius (Earths), mass (Earths), temperature K, year found, method]
  const a = num(r.pl_orbsmax) ?? (r.pl_orbper !== '' && sys.mass ? Number(Math.cbrt(sys.mass * (Number(r.pl_orbper) / 365.25) ** 2).toPrecision(3)) : null); // Kepler's third law
  sys.planets.push([r.pl_name.replace(r.hostname, '').trim() || r.pl_name, a, num(r.pl_orbper, 5), num(r.pl_orbeccen, 2), num(r.pl_rade, 3), num(r.pl_bmasse, 3), num(r.pl_eqt, 3),
    Number(r.disc_year), r.discoverymethod]);
}
const METHODS = [...new Set([...systems.values()].flatMap((s) => s.planets.map((p) => p[8])))].sort();
const list = [...systems.values()].sort((a, b) => a.dist - b.dist);
for (const s of list) { s.planets.sort((a, b) => (a[1] ?? 1e9) - (b[1] ?? 1e9)); s.planets.forEach((p) => { p[8] = METHODS.indexOf(p[8]); }); }
writeFileSync(join(OUT, 'exo.json'), JSON.stringify({ methods: METHODS, systems: list }));
const linked = list.filter((s) => s.star !== undefined).length;
console.log(`planets: ${rows.length} (${noDist} without a distance left out), systems: ${list.length}, of them in the star catalogue: ${linked}`);
console.log('nearest:', list.slice(0, 6).map((s) => `${s.name} ${s.dist} pc${s.star !== undefined ? ' *' : ''}`).join(', '));

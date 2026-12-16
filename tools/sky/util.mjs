// Shared by the asset builders in this folder: cached downloads, CSV, a little spherical geometry, and the star
// catalogue in the exact order in which it is written to public/sky/stars.bin.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = process.env.SKY_CACHE ?? join(HERE, '.cache');
export const OUT = join(HERE, '../../public/sky');
mkdirSync(CACHE, { recursive: true });

export function fetchFile(name, url) {
  const p = join(CACHE, name);
  if (!existsSync(p) || statSync(p).size < 1000) {
    console.log('download', url);
    execFileSync('curl', ['-sfL', '--retry', '3', '-m', '900', '-o', p, url], { stdio: 'inherit' });
  }
  return p;
}

export function parseCSV(src) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift();
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
export const RAD = Math.PI / 180;
export const dirOf = (ra, dec) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
export const sepDeg = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / RAD;

// HYG 4.1: first the stars with a measured distance, then the rest (direction only); each part brightest first.
// s.i is the star's index in stars.bin.
const UNKNOWN = 99999; // HYG writes 100000 pc when there is no usable parallax
export function loadStars(csv) {
  const stars = parseCSV(csv).filter((s) => s.id !== '0' && s.mag !== '' && s.dist !== '')
    .map((s) => ({ ra: 15 * Number(s.ra), dec: Number(s.dec), dist: Number(s.dist), mag: Number(s.mag), ci: s.ci === '' ? NaN : Number(s.ci),
      proper: s.proper, bf: s.bf, con: s.con, hip: s.hip, hd: s.hd, known: Number(s.dist) < UNKNOWN }));
  stars.sort((a, b) => (b.known - a.known) || (a.mag - b.mag));
  stars.forEach((s, i) => { s.i = i; s.dir = dirOf(s.ra, s.dec); });
  return stars;
}

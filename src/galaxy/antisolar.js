// Who can see the Earth cross the Sun? The point opposite the Sun, the narrow band it runs through once a year, the stars
// in it, and the first radio search there (issue #234). No three.js in here. Frames: equatorial J2000, seen from the Sun.
// The stars stay where the catalogues have them; how far they have moved since is not known here, so nothing says "certainly".
import { RAD, PC_LY, dirToRaDec, eqDir, solarSystemSky } from './skymath.js';

// Half the width of the band. Heller & Pudritz 2016 (arXiv:1603.00776): 0.520 to 0.537 degrees in all, by the Earth's distance
// from the Sun; halved these are the two limits between which this page does not decide.
export const BAND = { half: 0.264, inside: 0.26, outside: 0.2685 };
export const CLASSES = { inside: 'Inside the band', edge: 'Near edge · uncertain', outside: 'Outside the band' };
export const SHOWN_LY = 135, YEARS = [1950, 2100];
export const EPOCH = { hyg: 'epoch 2000 (HYG 4.1)', gaia: 'epoch 2016.0 (Gaia DR3)' };
// Sheikh et al. 2026, AJ 172, 288. The article calls the pilot both a summer 2023 and a summer 2024 one, so no year is given.
export const PILOT = { telescope: 'Allen Telescope Array', nights: 3, hours: 17, raHours: [20.266, 21.312], mhz: [1064, 2378], fluxJy: [115, 936], reachLy: [44, 124], transmitterTW: 20, found: false,
  source: 'Sheikh et al. 2026, AJ 172, 288', url: 'https://doi.org/10.3847/1538-3881/aeaa59' };

const EPS = 23.4392911 * RAD, C = Math.cos(EPS), S = Math.sin(EPS), DAY = 864e5, wrap = (x) => ((x % 360) + 360) % 360;
export const turn = (a, b) => wrap(a - b + 180) - 180;      // from b to a, the short way, in degrees
export const eqToEcl = ([x, y, z]) => [x, C * y + S * z, C * z - S * y];
export const eclToEq = ([x, y, z]) => [x, C * y - S * z, S * y + C * z];
export const eclDir = (lon) => eclToEq([Math.cos(lon * RAD), Math.sin(lon * RAD), 0]);
export function ecliptic(v) {
  const [x, y, z] = eqToEcl(v), r = Math.hypot(x, y, z);
  return { lon: wrap(Math.atan2(y, x) / RAD), lat: Math.asin(Math.max(-1, Math.min(1, z / r))) / RAD };
}

// In the band or not, before anything is left out: { class, margin }, margin in degrees, negative outside
export function inBand(lat) {
  const b = Math.abs(lat);
  return { class: b < BAND.inside ? 'inside' : b <= BAND.outside ? 'edge' : 'outside', margin: BAND.half - b };
}

// Where the point opposite the Sun is at that moment, seen from the Earth
export function antisolarPoint(ms) {
  const dir = solarSystemSky(ms)[0].dir.map((x) => -x);
  return { dir, ...dirToRaDec(dir), ...ecliptic(dir) };
}
export const yearStart = (year) => Date.UTC(year, 0, 1);
export const daysIn = (year) => (yearStart(year + 1) - yearStart(year)) / DAY;
// When in that year the point comes closest to this longitude (the star itself may be anywhere in latitude)
export function closestPassage(lon, year) {
  const a = yearStart(year), b = yearStart(year + 1);
  let t = a + wrap(turn(lon, antisolarPoint(a).lon)) / 360 * 365.2564 * DAY;
  for (let k = 0; k < 8; k++) t += turn(lon, antisolarPoint(t).lon) / 0.9856 * DAY;
  if (t >= b) t -= 365.2564 * DAY;
  return Math.max(a, Math.min(b - 1, t));      // (a star passed on New Year's Eve)
}
// the longitudes over which the pilot listened
export const pilotSpan = () => PILOT.raHours.map((h) => { const a = h * 15; return ecliptic(eqDir(a, Math.atan2(Math.sin(a * RAD) * S, C) / RAD)).lon; });

// All stars of the two catalogues that are not outside. Of Gaia only its nearby part: the rest are members of clusters at a common distance.
export function bandStars({ sky, stars, gaiaMeta, gaia }) {
  const out = [], names = new Map(sky.names.map(([i, name]) => [i, name])), moved = new Map((gaiaMeta?.moved ?? []).map(([i, ...p]) => [i, p]));
  const take = (xyz, n, source) => {
    for (let i = 0; i < n; i++) {
      const p = (source === 'hyg' && moved.get(i)) || [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]], e = ecliptic(p), band = inBand(e.lat); if (band.class === 'outside') continue;
      const ly = Math.hypot(...p) * PC_LY, name = source === 'hyg' ? names.get(i) : null;
      out.push({ id: `${source}-${i}`, name: name || null, source, ly, xyz: p.map((x) => x * PC_LY), ...e, ...band });
    }
  };
  take(new Float32Array(stars, 0, 3 * sky.stars.known), sky.stars.known, 'hyg');
  if (gaia) take(new Float32Array(gaia, 0, 3 * gaiaMeta.near), gaiaMeta.near, 'gaia');
  return out.sort((a, b) => a.ly - b.ly);
}
export function count(stars) { const n = { inside: 0, edge: 0 }; for (const s of stars) n[s.class]++; return n; }

export async function loadBand() {
  const read = async (file, type) => { const r = await fetch(`./sky/${file}`); if (!r.ok) throw new Error(`Could not load ${file}`); return r[type](); };
  const [sky, stars, gaiaMeta, gaia] = await Promise.all([read('sky.json', 'json'), read('stars.bin', 'arrayBuffer'), read('gaia.json', 'json'), read('gaia.bin', 'arrayBuffer')]);
  return bandStars({ sky, stars, gaiaMeta, gaia });
}

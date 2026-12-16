// Coordinate maths for the real sky (no three.js in here, so it runs under node --test).
// Frames:  equatorial J2000 (x to RA 0, z to the north celestial pole), heliocentric, parsecs
//       -> Galactic (x to the Galactic centre, z to the north Galactic pole)
//       -> Galactocentric physics frame of the galaxy models (same axes, origin at the centre, kpc)
//       -> scene (x, y, z) = (physics x, physics z, -physics y), y up.
import { R_SUN, Z_SUN } from './mwpotential.js';
import { BODIES } from '../bodies.js';

export const RAD = Math.PI / 180;
export const PC_LY = 3.261563777;
export const EQ2GAL = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.4448296300, 0.7469822445],
  [-0.8676661490, -0.1980763734, 0.4559837762],
];
// rows of the rotation equatorial -> scene axes
export const EQ2SCENE = [EQ2GAL[0], EQ2GAL[2], EQ2GAL[1].map((x) => -x)];
// the Sun in the physics frame (kpc), relative to the centre of the Milky Way
export const SUN_PHYSICS = [-R_SUN, 0, Z_SUN];
export const SUN_SCENE = [SUN_PHYSICS[0], SUN_PHYSICS[2], -SUN_PHYSICS[1]];

export const eqDir = (raDeg, decDeg) => {
  const a = raDeg * RAD, d = decDeg * RAD;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
};
export const dirToRaDec = ([x, y, z]) => {
  const r = Math.hypot(x, y, z) || 1;
  return { ra: ((Math.atan2(y, x) / RAD) + 360) % 360, dec: Math.asin(Math.max(-1, Math.min(1, z / r))) / RAD };
};
const rot = (M, v) => M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const rotT = (M, v) => [0, 1, 2].map((k) => M[0][k] * v[0] + M[1][k] * v[1] + M[2][k] * v[2]);
export const eqToScene = (v) => rot(EQ2SCENE, v);
export const sceneToEq = (v) => rotT(EQ2SCENE, v);
// equatorial position in parsecs -> physics frame in kpc (what the galaxy models use)
export function eqPcToPhysics(v) {
  const g = rot(EQ2GAL, v);
  return [g[0] / 1000 + SUN_PHYSICS[0], g[1] / 1000 + SUN_PHYSICS[1], g[2] / 1000 + SUN_PHYSICS[2]];
}

// --- time and place -----------------------------------------------------------------------------------------
const J2000_MS = Date.UTC(2000, 0, 1, 12);
export const daysSinceJ2000 = (ms) => (ms - J2000_MS) / 864e5;
// local mean sidereal time in degrees (east longitude positive)
export function siderealDeg(ms, lonDeg = 0) {
  const d = daysSinceJ2000(ms), t = d / 36525;
  return (((280.46061837 + 360.98564736629 * d + 0.000387933 * t * t + lonDeg) % 360) + 360) % 360;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// Orthonormal frame { up, north, east } in equatorial axes. With a place and time: zenith and the compass
// directions on the horizon. Without: the celestial pole is "up", so azimuth runs against right ascension.
export function skyFrame(observer) {
  if (!observer) return { up: [0, 0, 1], north: [1, 0, 0], east: [0, -1, 0] };
  const up = eqDir(siderealDeg(observer.ms, observer.lon), observer.lat);
  const pole = [0, 0, 1], k = up[2];
  let north = [pole[0] - k * up[0], pole[1] - k * up[1], pole[2] - k * up[2]];
  if (Math.hypot(...north) < 1e-6) north = [-1, 0, 0]; // standing on a pole
  north = unit(north);
  return { up, north, east: cross(north, up) };
}
export function frameDir(f, azDeg, altDeg) {
  const a = azDeg * RAD, h = altDeg * RAD, c = Math.cos(h), ca = c * Math.cos(a), sa = c * Math.sin(a), s = Math.sin(h);
  return [0, 1, 2].map((k) => ca * f.north[k] + sa * f.east[k] + s * f.up[k]);
}
export function frameAzAlt(f, v) {
  const d = unit(v), dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  return { az: ((Math.atan2(dot(f.east), dot(f.north)) / RAD) + 360) % 360, alt: Math.asin(Math.max(-1, Math.min(1, dot(f.up)))) / RAD };
}

// --- Sun and planets as seen from the Earth: Kepler ellipses from the J2000 elements, good to about a degree ----
const OBLIQUITY = 23.4392911 * RAD;
function heliocentric(el, d) {
  const [a, e, I, L, peri, node] = el;
  const n = 0.9856076686 / Math.pow(a, 1.5); // degrees per day
  const M = (((L - peri + n * d) % 360) + 360) % 360 * RAD;
  let E = M;
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = (peri - node) * RAD, O = node * RAD, i = I * RAD;
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i);
  return [
    (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp,
    (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp,
    sw * si * xp + cw * si * yp,
  ];
}
const PLANETS = BODIES.filter((b) => b.el && b.name !== 'Earth');
const EARTH = BODIES.find((b) => b.name === 'Earth');
// [{ name, color, dir (equatorial unit vector), dist (AU) }] with the Sun first
export function solarSystemSky(ms) {
  const d = daysSinceJ2000(ms), e = heliocentric(EARTH.el, d);
  const toEq = ([x, y, z]) => [x, Math.cos(OBLIQUITY) * y - Math.sin(OBLIQUITY) * z, Math.sin(OBLIQUITY) * y + Math.cos(OBLIQUITY) * z];
  const out = [{ name: 'Sun', color: '#ffd27a', v: e.map((x) => -x) }];
  for (const p of PLANETS) { const h = heliocentric(p.el, d); out.push({ name: p.name, color: p.color, v: h.map((x, k) => x - e[k]) }); }
  return out.map(({ name, color, v }) => ({ name, color, dir: unit(toEq(v)), dist: Math.hypot(...v) }));
}

// --- star colours ---------------------------------------------------------------------------------------
// B-V colour index -> linear-ish RGB (Ballesteros 2012 temperature, then a black-body fit), brightest channel = 1
export function colourFromBV(bv) {
  if (!Number.isFinite(bv)) return [1, 1, 1];
  const b = Math.max(-0.4, Math.min(2.0, bv));
  const T = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62)), t = T / 100;
  let r, g, bl;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; bl = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); bl = 255; }
  const c = [r, g, bl].map((x) => Math.max(0, Math.min(255, x)) / 255), m = Math.max(...c);
  return c.map((x) => x / m);
}
export const apparentMag = (absMag, distPc) => absMag + 5 * Math.log10(Math.max(distPc, 1e-9) / 10);

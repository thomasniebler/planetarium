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
// The Solar system layer's axes (x to the vernal equinox, y to the north of the ecliptic) to the page's scene axes
const EPS_J2000 = 23.4392911 * RAD;
export const solarToScene = (v) => {
  const e = [v[0], -v[2], v[1]]; // layer -> ecliptic (z north)
  return eqToScene([e[0], Math.cos(EPS_J2000) * e[1] - Math.sin(EPS_J2000) * e[2], Math.sin(EPS_J2000) * e[1] + Math.cos(EPS_J2000) * e[2]]);
};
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
const PLANETS = BODIES.filter((b) => b.el && !b.dwarf && b.name !== 'Earth'); // the naked-eye planets (no dwarf planets)
const EARTH = BODIES.find((b) => b.name === 'Earth');
// [{ name, color, dir (equatorial unit vector), dist (AU) }] with the Sun first
export function solarSystemSky(ms) {
  const d = daysSinceJ2000(ms), e = heliocentric(EARTH.el, d);
  const toEq = ([x, y, z]) => [x, Math.cos(OBLIQUITY) * y - Math.sin(OBLIQUITY) * z, Math.sin(OBLIQUITY) * y + Math.cos(OBLIQUITY) * z];
  const out = [{ name: 'Sun', color: '#ffd27a', v: e.map((x) => -x) }];
  for (const p of PLANETS) { const h = heliocentric(p.el, d); out.push({ name: p.name, color: p.color, v: h.map((x, k) => x - e[k]) }); }
  return out.map(({ name, color, v }) => ({ name, color, dir: unit(toEq(v)), dist: Math.hypot(...v) }));
}

// The planets round the Sun for drawing: where each is on that day and its whole orbit, heliocentric, equatorial, AU.
export function solarSystemOrbits(ms, samples = 96) {
  const d = daysSinceJ2000(ms);
  const toEq = ([x, y, z]) => [x, Math.cos(OBLIQUITY) * y - Math.sin(OBLIQUITY) * z, Math.sin(OBLIQUITY) * y + Math.cos(OBLIQUITY) * z];
  return BODIES.filter((b) => b.el && !b.dwarf).map((b) => {
    const days = 365.256898 * Math.pow(b.el[0], 1.5), orbit = [];
    for (let k = 0; k < samples; k++) orbit.push(toEq(heliocentric(b.el, d + (days * k) / samples)));
    return { name: b.name, color: b.color, a: b.el[0], e: b.el[1], days, radiusKm: b.radiusKm, pos: orbit[0], orbit };
  });
}

// --- star colours ---------------------------------------------------------------------------------------
// B-V colour index -> surface temperature in kelvin (Ballesteros 2012); stars without a colour count as sun-like
export function temperatureFromBV(bv) {
  if (!Number.isFinite(bv)) return 5800;
  const b = Math.max(-0.4, Math.min(2.0, bv));
  return 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
}
export const apparentMag = (absMag, distPc) => absMag + 5 * Math.log10(Math.max(distPc, 1e-9) / 10);

// --- special relativity (the same formulas as the shaders in relativity.js) ------------------------------------
export const LY_KPC = 1 / 3261.563777;      // one light-year in kpc
export const BETA_MAX = 0.9999;
export const gammaOf = (beta) => 1 / Math.sqrt(1 - beta * beta);
// Doppler factor of light coming from an angle (cosine c, measured at rest) off the direction of flight
export const dopplerFactor = (beta, c) => gammaOf(beta) * (1 + beta * c);
// cosine of the angle at which that light is seen from the ship
export const aberratedCos = (beta, c) => (c + beta) / (1 + beta * c);
// change in visual magnitude of a star of temperature T seen with Doppler factor D
export function dopplerMag(D, T) {
  const x = 26160 / T, L = (a) => (a > 20 ? a : Math.log(Math.expm1(a)));
  return -1.0857362 * (L(x) - L(x / D) - 2 * Math.log(D));
}
// A view-space position (three.js Vector3-like, flying along -z) moved to where it is seen. Mutates and returns v.
export function aberrateView(v, beta) {
  const r = Math.hypot(v.x, v.y, v.z);
  if (!(r > 0) || beta <= 0) return v;
  const c = -v.z / r, g = gammaOf(beta), k = 1 / (1 + beta * c);
  const x = (v.x / r / g) * k, y = (v.y / r / g) * k, z = -(c + beta) * k, l = Math.hypot(x, y, z);
  v.x = (x / l) * r; v.y = (y / l) * r; v.z = (z / l) * r;
  return v;
}

// The relativistic rocket: an engine pushing with a constant acceleration as felt on board (a, in light-years per
// year²) for `years` of Earth time. sinh(rapidity) grows linearly in Earth time; returns the new rapidity.
export const G_LY = 1.0323; // one g: 9.80665 m/s² · (1 yr)² / (1 ly)
export const rocketPhi = (phi, a, years) => Math.asinh(Math.sinh(phi) + a * years);
// One step of such a flight, integrated exactly however long the step is: the rapidity afterwards (kept between 0
// and phiMax: a braking ship stops, it does not reverse), the light-years covered, and the time that passed on
// board and on Earth while the ship was under way. With u = sinh φ = u0 + a·t: distance = (cosh φ1 − cosh φ0)/a,
// ship time = (φ1 − φ0)/a.
export function rocketStep(phi, a, years, phiMax = Infinity) {
  const cruise = (p, t) => (p > 0 ? { ly: Math.tanh(p) * t, shipYears: t / Math.cosh(p), earthYears: t } : { ly: 0, shipYears: 0, earthYears: 0 });   // at rest no journey clock runs
  if (!a || years <= 0) return { phi, ...cruise(phi, Math.max(0, years)) };
  const u0 = Math.sinh(phi), end = a > 0 ? phiMax : 0;
  const tEnd = Number.isFinite(end) ? Math.max(0, (Math.sinh(end) - u0) / a) : Infinity;   // when the limit is reached
  const t = Math.min(years, tEnd), p1 = t < tEnd ? Math.asinh(u0 + a * t) : end;
  const rest = cruise(p1, years - t);                                                       // after that: coasting, or at rest
  return { phi: p1, ly: (Math.cosh(p1) - Math.cosh(phi)) / a + rest.ly, shipYears: (p1 - phi) / a + rest.shipYears, earthYears: t + rest.earthYears };
}

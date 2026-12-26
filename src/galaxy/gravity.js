// The gravity acting on the camera or the ship: the sum of the pulls of everything around, in m/s².
// Newton's law throughout, except at the black hole, where the acceleration needed to hover is the general-relativistic
// one (Schwarzschild): GM/r² / √(1 − r_s/r), which grows without limit towards the horizon.
import { MWPotential } from './mwpotential.js';
import { SGR_A } from './blackhole.js';

export const GM_SUN = 1.32712440018e20; // m³/s²
export const G_EARTH = 9.80665;
export const AU_M = 1.495978707e11, KPC_M = 3.0856775815e19;
const C = 299792458, G_KPC = 4.498502151469554e-12, KPC_MYR2 = KPC_M / (3.15576e13) ** 2; // kpc/Myr² -> m/s²
const len = (v) => Math.hypot(v[0], v[1], v[2]);

// sources: { name, mass (Suns), to: [x, y, z] metres from here to it, radius (m) } – inside a body only the mass below pulls
export function pull({ name, mass, to, radius = 0 }) {
  const r = Math.max(len(to), 1), inside = radius > r ? (r / radius) ** 3 : 1, a = (GM_SUN * mass * inside) / (r * r);
  return { name, g: Math.abs(a), a: to.map((x) => (x / r) * a) };      // (negative while gravity is reversed: it pushes)
}
// hovering at distance r (metres) from a black hole of `mass` Suns; g is Infinity at and below the horizon
export function hoverPull({ name, mass, to }) {
  const r = Math.max(len(to), 1), rs = (2 * GM_SUN * mass) / (C * C), k = 1 - rs / r;
  const g = k > 0 ? (GM_SUN * mass) / (r * r) / Math.sqrt(k) : Infinity;
  // how much harder it pulls at the feet than at the head, two metres higher
  return { name, g, a: to.map((x) => (Number.isFinite(g) ? (x / r) * g : 0)), tide: (4 * GM_SUN * mass) / r ** 3, radii: r / rs };
}
export const SGR_MASS = SGR_A.massSun;

// The Milky Way as a whole (bulge, discs, dark halo). at: kpc from its centre, scene axes (y = north)
const mw = new MWPotential();
export function milkyWayPull(at, mult = 1) {
  const out = [0, 0, 0];
  mw.acc(at[0], -at[2], at[1], out, 0, 7);
  const a = [out[0], out[2], -out[1]].map((x) => x * KPC_MYR2 * mult);
  return { name: 'Milky Way', g: len(a), a };
}
// another galaxy, from its mass components [mass, scale radius] (lgmodel.js). at: kpc from its centre
export function galaxyPull(name, comps, at, mult = 1) {
  const r = Math.max(len(at), 1e-6);
  const g = comps.reduce((s, [m, a]) => s + (G_KPC * m) / (r + a) ** 2, 0) * KPC_MYR2 * mult;
  return { name, g: Math.abs(g), a: at.map((x) => (-x / r) * g) };
}

// Everything together: { g, a, sources: [{ name, g, share }] strongest first, hole }
export function total(pulls) {
  const a = [0, 1, 2].map((k) => pulls.reduce((s, p) => s + p.a[k], 0));
  const hole = pulls.find((p) => p.tide !== undefined) ?? null, sum = pulls.reduce((s, p) => s + p.g, 0) || 1;
  const list = pulls.map((p) => ({ name: p.name, g: p.g, share: p.g === Infinity ? 1 : sum === Infinity ? 0 : p.g / sum })).sort((x, y) => y.g - x.g);
  return { g: hole?.g === Infinity ? Infinity : len(a), a, sources: list, hole };
}

// The free camera shows the bodies enlarged ("Body size ×"). Close to one, its height counts in the body's own radii
// (skimming the drawn surface is standing on the real one); from 50 drawn radii out distances are the real ones.
export function trueDistance(d, drawnRadius, mag) {
  const t = Math.max(0, Math.min(1, Math.log(d / drawnRadius / 5) / Math.log(10)));
  return d * Math.pow(mag, t * t * (3 - 2 * t) - 1);
}

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export function fmtSmall(x) {
  if (x === Infinity) return '∞';
  if (x === 0) return '0';
  if (x >= 0.01 && x < 1e5) return x >= 1000 ? Math.round(x).toLocaleString('en') : x.toFixed(x >= 100 ? 0 : x >= 10 ? 1 : 2);
  const [m, e] = x.toExponential(1).split('e');
  return `${m} × 10${String(Number(e)).split('').map((c) => SUP[c]).join('')}`;
}
// where on the gauge (0..1): a logarithmic scale from the calm between the galaxies to a black hole's edge
export const GAUGE = [-12, 12];
export const gaugeAt = (g) => Math.max(0, Math.min(1, (Math.log10(Math.max(g, 1e-30)) - GAUGE[0]) / (GAUGE[1] - GAUGE[0])));

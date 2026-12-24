// Two galaxies made of particles that hold themselves together: a halo of dark matter, a bulge and a disc, each in
// (approximate) equilibrium with the gravity of all three. kpc, Myr, solar masses. No drawing.
//
//  - halo and bulge: Hernquist (1990) spheres. Speeds are drawn from Eddington's distribution function for the common
//    potential, not from a Gaussian, so that the centres do not puff up at the start.
//  - halo particles are lighter the deeper they are bound (after Sigurdsson et al. 1995): heavy ones would shake the disc.
//  - disc: exponential, with the dispersions of Hernquist (1993), and the circular speed measured from the particles.
// Masses, sizes, places and speeds of the two galaxies: ../galaxy/lgmodel.js.
import { G, rng } from '../galaxy/units.js';
import { GALAXIES, Halos, basis, initialHalos, spinOf } from '../galaxy/lgmodel.js';

export const HALO = 0, BULGE = 1, DISC = 2;                     // particles with mass
export const OLD = 0, CORE = 1, YOUNG = 2, GLOW = 3, DUST = 4;  // stars without mass, only to be looked at
const RMAX = 250;      // kpc: the halos end here (a fifth of their mass would lie further out, where it pulls on nothing)
const DISC_END = 6;    // scale lengths

// --- spheres --------------------------------------------------------------------------------------------------
const GRID = 500;
export function profile(def) {
  const [[Mh, ah], [Md], [Mb, ab] = [0, 1]] = def.comps, Rd = def.stars.Rd;
  const cutH = (RMAX / (RMAX + ah)) ** 2, bmax = 25 * ab, cutB = (bmax / (bmax + ab)) ** 2;
  const r = Float64Array.from({ length: GRID }, (_, i) => 1e-3 * (RMAX * 4e3) ** (i / (GRID - 1)));   // to 4 RMAX
  const inside = (q) => {
    const x = Math.min(q, RMAX), b = Math.min(q, bmax);
    return Mh * (x / (x + ah)) ** 2 + Mb * (b / (b + ab)) ** 2 + Md * (1 - (1 + q / Rd) * Math.exp(-q / Rd));
  };
  // depth of the potential, from outside in
  const psi = new Float64Array(GRID);
  psi[GRID - 1] = G * inside(r[GRID - 1]) / r[GRID - 1];
  for (let i = GRID - 2; i >= 0; i--) psi[i] = psi[i + 1] + G * 0.5 * (inside(r[i]) / r[i] ** 2 + inside(r[i + 1]) / r[i + 1] ** 2) * (r[i + 1] - r[i]);
  const at = (table, q) => {
    const u = Math.log(q / 1e-3) / Math.log(RMAX * 4e3) * (GRID - 1), i = Math.max(0, Math.min(GRID - 2, Math.floor(u))), f = Math.max(0, Math.min(1, u - i));
    return table[i] * (1 - f) + table[i + 1] * f;
  };
  return { r, psi, inside, depth: (q) => at(psi, q), Mh: Mh * cutH, ah, Md, Rd, Mb: Mb * cutB, ab, bmax };
}
// f(E) of a Hernquist sphere of scale a in the potential of the profile, up to a factor; E: binding energy, at the grid's depths
export function eddington(P, a) {
  const { r, psi } = P, rho = r.map((q) => 1 / (q / a * (1 + q / a) ** 3)), slope = new Float64Array(GRID);
  for (let i = 0; i < GRID; i++) { const j = Math.max(0, i - 1), k = Math.min(GRID - 1, i + 1); slope[i] = (rho[j] - rho[k]) / (psi[j] - psi[k]); }
  // F(E) = integral of d rho/d psi / sqrt(E - psi), with w = sqrt(E - psi) as the variable
  const F = new Float64Array(GRID);
  for (let i = GRID - 2; i >= 0; i--) {
    let s = 0, w0 = Math.sqrt(psi[i] - psi[GRID - 1]);
    for (let k = GRID - 2; k >= i; k--) { const w1 = Math.sqrt(Math.max(0, psi[i] - psi[k])); s += (slope[k] + slope[k + 1]) * (w0 - w1); w0 = w1; }
    F[i] = s;
  }
  const f = new Float64Array(GRID);
  for (let i = 1; i < GRID - 1; i++) f[i] = Math.max(0, (F[i - 1] - F[i + 1]) / (psi[i - 1] - psi[i + 1]));
  f[0] = f[1];
  return (E) => { // psi falls with the index
    if (E <= psi[GRID - 1]) return 0;
    let lo = 0, hi = GRID - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (psi[m] > E) lo = m; else hi = m; }
    return f[lo] + (f[hi] - f[lo]) * (psi[lo] - E) / (psi[lo] - psi[hi]);
  };
}
// how far out a particle of this energy can get
function reach(P, E) { let lo = 0, hi = GRID - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.psi[m] > E) lo = m; else hi = m; } return P.r[hi]; }
const heavier = (apo) => Math.min(40, Math.max(1, (apo / 15) ** 2));   // mass of a halo particle, relative to the lightest

function* sphere(P, a, rmax, f, rnd, graded) {
  const cut = (rmax / (rmax + a)) ** 2, table = [];
  for (;;) {
    const q = Math.sqrt(rnd() * cut), r = Math.max(1e-3, a * q / (1 - q)), deep = P.depth(r), vmax = Math.sqrt(2 * deep);
    // the height of v² f at this radius, once per step of a fine ladder of radii
    const key = Math.round(20 * Math.log(r)); let top = table[key + 200];
    if (!top) {
      top = 0; for (const s of [-0.5, 0, 0.5]) { const d = P.depth(Math.exp((key + s) / 20)); for (let k = 1; k < 60; k++) { const v = k / 60 * Math.sqrt(2 * d); top = Math.max(top, v * v * f(d - v * v / 2)); } }
      table[key + 200] = top *= 1.15;
    }
    let v; do v = rnd() * vmax; while (rnd() * top > v * v * f(deep - v * v / 2));
    const m = graded ? heavier(reach(P, deep - v * v / 2)) : 1;
    if (graded && rnd() * m > 1) continue;                 // fewer of the heavy ones, in proportion
    const c = 2 * rnd() - 1, s = Math.sqrt(1 - c * c), p = 2 * Math.PI * rnd(), c2 = 2 * rnd() - 1, s2 = Math.sqrt(1 - c2 * c2), p2 = 2 * Math.PI * rnd();
    yield [r * s * Math.cos(p), r * s * Math.sin(p), r * c, v * s2 * Math.cos(p2), v * s2 * Math.sin(p2), v * c2, m];
  }
}

// --- disc -----------------------------------------------------------------------------------------------------
function discRadius(Rd, rnd) { let R; do R = -Rd * Math.log((1 - rnd()) * (1 - rnd())); while (R > DISC_END * Rd); return R; }
// circular speed at N radii out to the edge of the disc, averaged round the ring, from particles that are already placed
function speeds(P, pos, mass, eps, N = 40) {
  const end = DISC_END * P.Rd, R = Array.from({ length: N + 1 }, (_, i) => end * (i / N) ** 1.5), v2 = new Float64Array(N + 1), AZ = 16;
  for (let i = 1; i <= N; i++) {
    let pull = 0;
    for (let k = 0; k < AZ; k++) {
      const c = Math.cos((k + 0.5) * 2 * Math.PI / AZ), s = Math.sin((k + 0.5) * 2 * Math.PI / AZ), x = R[i] * c, y = R[i] * s;
      for (let j = 0; j < mass.length; j++) {
        const dx = pos[3 * j] - x, dy = pos[3 * j + 1] - y, dz = pos[3 * j + 2], d2 = dx * dx + dy * dy + dz * dz + eps * eps;
        pull -= mass[j] * (dx * c + dy * s) / (d2 * Math.sqrt(d2));
      }
    }
    v2[i] = Math.max(0, G * pull / AZ * R[i]);
  }
  for (let i = 1; i < N; i++) v2[i] = (v2[i - 1] + 2 * v2[i] + v2[i + 1]) / 4;
  const at = (q) => { const u = N * Math.min(1, q / end) ** (1 / 1.5), i = Math.min(N - 1, Math.floor(u)); return v2[i] + (v2[i + 1] - v2[i]) * (u - i); };
  // squared: circular speed, epicyclic frequency
  return { v2: at, kappa2(q) { const h = Math.max(0.15, 0.08 * q), a = Math.max(0.05, q - h), b = q + h, o = (z) => at(z) / (z * z); return Math.max(o(q), q * (o(b) - o(a)) / (b - a) + 4 * o(q)); } };
}
// position and velocity of one star. cold: 1 for the old disc, less for gas and what is born from it
function discStar(P, V, hz, Q, cold, rnd) {
  const { Rd, Md } = P, R = Math.max(0.02, discRadius(Rd, rnd)), at = 2.4 * Rd, sig = (q) => Md / (2 * Math.PI * Rd * Rd) * Math.exp(-q / Rd);
  const sR2at = (Q * 3.36 * G * sig(at)) ** 2 / V.kappa2(at), v2 = V.v2(R), om2 = v2 / (R * R), k2 = V.kappa2(R);
  const sR2 = Math.min(sR2at * Math.exp((at - R) / Rd), 0.15 * v2) * cold * cold, sP2 = sR2 * k2 / (4 * Math.max(om2, 1e-12));
  const vp = Math.sqrt(Math.max(0, v2 + sR2 * (1 - k2 / (4 * Math.max(om2, 1e-12)) - 2 * R / Rd)));
  const h = hz * (cold < 1 ? 0.3 : 1), u = rnd(), z = h * Math.atanh(Math.max(-0.999, Math.min(0.999, 2 * u - 1)));
  const sz = Math.sqrt(Math.PI * G * sig(R) * h), p = 2 * Math.PI * rnd(), c = Math.cos(p), s = Math.sin(p);
  const a = rnd.gauss() * Math.sqrt(sR2), b = vp + rnd.gauss() * Math.sqrt(sP2);
  return [R * c, R * s, z, a * c - b * s, a * s + b * c, rnd.gauss() * sz];
}

// One galaxy at rest round the origin, its disc in the xy plane turning towards +y at +x.
// n: { halo, bulge, disc } particles with mass; stars: number of stars without mass
export function makeGalaxy(def, n, stars, { seed = 1, eps = 0.5, Q = 1.3 } = {}) {
  const rnd = rng(seed * 7919 + 13), P = profile(def), N = n.halo + n.bulge + n.disc;
  const pos = new Float64Array(3 * N), vel = new Float64Array(3 * N), mass = new Float64Array(N), kind = new Uint8Array(N);
  let i = 0;
  const put = (e) => { pos.set(e.slice(0, 3), 3 * i); vel.set(e.slice(3, 6), 3 * i); };
  const fill = (count, total, k, a, rmax, graded) => {
    if (!count) return;
    const from = i, gen = sphere(P, a, rmax, eddington(P, a), rnd, graded); let sum = 0;
    for (; i < from + count; i++) { const e = gen.next().value; put(e); mass[i] = e[6]; sum += e[6]; kind[i] = k; }
    for (let j = from; j < i; j++) mass[j] *= total / sum;
  };
  fill(n.halo, P.Mh, HALO, P.ah, RMAX, true);
  fill(n.bulge, P.Mb, BULGE, P.ab, P.bmax, false);
  const from = i, hz = def.stars.hz;
  // first the places of the disc, for the speeds depend on all of them
  const slow = { v2: () => 0, kappa2: () => 1 }, keep = [];
  for (; i < N; i++) { const e = discStar(P, slow, hz, Q, 1, rnd); keep.push(e); put(e); mass[i] = P.Md / n.disc; kind[i] = DISC; }
  const V = speeds(P, pos, mass, eps);
  for (i = from; i < N; i++) put(discStar(P, V, hz, Q, 1, rnd));      // (new places, the same distribution)

  const S = { pos: new Float32Array(3 * stars), vel: new Float32Array(3 * stars), type: new Uint8Array(stars) }, bulge = sphere(P, P.ab, P.bmax, eddington(P, P.ab), rnd, false);
  for (let k = 0; k < stars; k++) {
    const u = k / stars, type = u < 0.5 ? OLD : u < 0.66 ? CORE : u < 0.84 ? YOUNG : u < 0.91 ? GLOW : DUST;
    const e = type === CORE ? bulge.next().value : discStar(P, V, hz, Q, type === OLD ? 1 : 0.3, rnd);
    S.pos.set(e.slice(0, 3), 3 * k); S.vel.set(e.slice(3, 6), 3 * k); S.type[k] = type;
  }
  return { pos, vel, mass, kind, stars: S };
}

// --- the way there ---------------------------------------------------------------------------------------------
// From today's measured places and speeds to the moment the two are `apart` kpc from each other, with the page's simple
// model of the Local Group (rigid galaxies). While they are that far apart nothing happens to their discs.
export function approach({ apart = 260, m31Tangential = null, m31Radial = null, friction = true } = {}) {
  const H = new Halos(GALAXIES, { friction });
  initialHalos(H, GALAXIES, { m31Tangential, m31Radial });
  const dist = () => Math.hypot(H.pos[3] - H.pos[0], H.pos[4] - H.pos[1], H.pos[5] - H.pos[2]);
  let t = 0;
  for (; dist() > apart; t++) {
    if (t > 14000) return null;            // (never within the age of the universe)
    for (let k = 0; k < H.pos.length; k++) { H.vel[k] += H.acc[k] / 2; H.pos[k] += H.vel[k]; }
    H.computeAcc();
    for (let k = 0; k < H.pos.length; k++) H.vel[k] += H.acc[k] / 2;
  }
  return { t, pos: [...H.pos.slice(0, 6)], vel: [...H.vel.slice(0, 6)] };
}

// Both galaxies on their way. n: particles with mass, stars: without. Everything in the axes of lgmodel.js
export function makePair({ n = 60000, stars = 200000, seed = 1, eps = 0.5, from = approach() } = {}) {
  const defs = GALAXIES.slice(0, 2), parts = defs.map((g, i) => {
    const m = Math.round(n / 2), halo = Math.round(0.55 * m), bulge = Math.round(0.1 * m);
    return { ...makeGalaxy(g, { halo, bulge, disc: m - halo - bulge }, Math.round(stars / 2), { seed: seed + i, eps }), axes: basis(spinOf(g)), at: from.pos.slice(3 * i, 3 * i + 3), going: from.vel.slice(3 * i, 3 * i + 3) };
  });
  const N = parts.reduce((s, p) => s + p.mass.length, 0), S = parts.reduce((s, p) => s + p.stars.type.length, 0);
  const all = { pos: new Float64Array(3 * N), vel: new Float64Array(3 * N), mass: new Float64Array(N), kind: new Uint8Array(N), gal: new Uint8Array(N) };
  const st = { pos: new Float32Array(3 * S), vel: new Float32Array(3 * S), type: new Uint8Array(S), gal: new Uint8Array(S) };
  let i = 0, j = 0;
  parts.forEach(({ axes: [u, w, nrm], at, going, ...p }, g) => {
    const place = (src, k, add, to, o) => { for (let q = 0; q < 3; q++) to[3 * o + q] = src[3 * k] * u[q] + src[3 * k + 1] * w[q] + src[3 * k + 2] * nrm[q] + add[q]; };
    // the galaxy as a whole neither drifts nor sits beside its place
    const c = [0, 0, 0], v = [0, 0, 0]; let M = 0;
    p.mass.forEach((m, k) => { M += m; for (let q = 0; q < 3; q++) { c[q] += m * p.pos[3 * k + q]; v[q] += m * p.vel[3 * k + q]; } });
    const shift = (vec, sum) => vec.map((x, q) => x - (sum[0] * u[q] + sum[1] * w[q] + sum[2] * nrm[q]) / M), x0 = shift(at, c), v0 = shift(going, v);
    for (let k = 0; k < p.mass.length; k++, i++) { place(p.pos, k, x0, all.pos, i); place(p.vel, k, v0, all.vel, i); all.mass[i] = p.mass[k]; all.kind[i] = p.kind[k]; all.gal[i] = g; }
    for (let k = 0; k < p.stars.type.length; k++, j++) { place(p.stars.pos, k, x0, st.pos, j); place(p.stars.vel, k, v0, st.vel, j); st.type[j] = p.stars.type[k]; st.gal[j] = g; }
  });
  return { ...all, stars: st, t: from.t };
}

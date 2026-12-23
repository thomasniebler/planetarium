// Full N-body gravity (every body attracts every other), leapfrog (kick-drift-kick) integrator.
import { G0, AU_KM, MSUN_KG } from './bodies.js';
import { moonBeside } from './solar/eclipse.js';
import { catchShards, collide, moveShards, pullShards } from './solar/shards.js';

const D = Math.PI / 180;
export const EPS2 = 1e-13;      // softening^2 (AU^2), ~50 km: only matters for direct hits
const MAX_DT = 0.004;    // days; Phobos orbits in 0.32 d
const MAX_STEPS = 4000;  // per frame
const HARD_DT = 0.02;    // never integrate coarser than this

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function elementsToState(el, mu, tDays) {
  const [a, e, I, L, varpi, Om] = el;
  const n = Math.sqrt(mu / (a * a * a));
  let M = (L - varpi) * D + n * tDays;
  M = M - 2 * Math.PI * Math.round(M / (2 * Math.PI));
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 10; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const b = a * Math.sqrt(1 - e * e);
  const cE = Math.cos(E), sE = Math.sin(E);
  const Ed = n / (1 - e * cE);
  const w = (varpi - Om) * D, i = I * D, O = Om * D;
  const cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(i), si = Math.sin(i), cO = Math.cos(O), sO = Math.sin(O);
  const rot = (x, y) => [
    (cw * cO - sw * sO * ci) * x + (-sw * cO - cw * sO * ci) * y,
    (cw * sO + sw * cO * ci) * x + (-sw * sO + cw * cO * ci) * y,
    sw * si * x + cw * si * y,
  ];
  return { r: rot(a * (cE - e), b * sE), v: rot(-a * sE * Ed, b * cE * Ed) };
}

export class Sim {
  // Copy the entire live state, including typed arrays, the index Map and pending collisions.
  fork() {
    return Object.assign(Object.create(Sim.prototype), structuredClone(this));
  }

  constructor(defs) {
    this.defs = defs;
    const n = (this.n = defs.length);
    this.pos = new Float64Array(3 * n);
    this.vel = new Float64Array(3 * n);
    this.acc = new Float64Array(3 * n);
    this.baseMass = new Float64Array(n);
    this.massMult = new Float64Array(n).fill(1);
    this.mass = new Float64Array(n);
    this.parent = new Int32Array(n).fill(-1); // orbital reference body (Sun for planets)
    this.isMoon = new Uint8Array(n);
    this.period0 = new Float64Array(n);       // initial orbital period (days)
    this.pole = [];
    this.gMult = 1;
    this.t = 0;                               // days since J2000
    this.radius = Float64Array.from(defs, (d) => d.radiusKm / AU_KM); // AU, for collisions
    this.alive = new Uint8Array(n).fill(1);
    this.mergedInto = new Int32Array(n).fill(-1);
    this.events = [];                         // collisions since the caller last drained this: { dead, into, t }
    this.sweep = 0;                           // how far two bodies can approach each other in the current step (AU)
    this.index = new Map(defs.map((d, i) => [d.name, i]));
    this.breakup = false;                     // hard hits break bodies to pieces (solar/shards.js); off for recorded experiments
    this.shards = null;                       // those pieces
    this.grown = null;                        // radii at which bodies count as touching, if not their own (AU; not for moons)
    this.tracers = null;                      // things that feel gravity but weigh nothing (see trace)
    defs.forEach((d, i) => {
      this.baseMass[i] = d.mass ?? d.massKg / MSUN_KG;
      if (d.parent) { this.parent[i] = this.index.get(d.parent); this.isMoon[i] = 1; }
      else if (i > 0) this.parent[i] = 0;
      const eps = (d.tilt || 0) * D, lon = (d.poleLon ?? 90) * D;
      this.pole[i] = [Math.sin(eps) * Math.cos(lon), Math.sin(eps) * Math.sin(lon), Math.cos(eps)];
    });
    this.mass0 = Float64Array.from(this.baseMass);
    this.parent0 = Int32Array.from(this.parent);
    this.isMoon0 = Uint8Array.from(this.isMoon);
    // moons: spin axis = orbit normal
    defs.forEach((d, i) => {
      if (!d.parent) return;
      let nrm;
      if (d.plane === 'ecliptic') { const inc = (d.incl || 0) * D; nrm = [Math.sin(inc), 0, Math.cos(inc)]; }
      else { nrm = this.pole[this.parent[i]].slice(); if (d.retrograde) nrm = nrm.map((x) => -x); }
      this.pole[i] = nrm;
    });
  }

  // Real solar system state at the given epoch (multipliers do not affect the initial state).
  // datedMoons: the moons have gone round since J2000, too, and ours stands where it really does. Without it they start from the same place at any epoch, as
  // recorded experiments expect.
  reset(epochDays, { datedMoons = false } = {}) {
    const { defs, pos, vel, baseMass, n } = this;
    pos.fill(0); vel.fill(0);
    baseMass.set(this.mass0); this.parent.set(this.parent0); this.isMoon.set(this.isMoon0);
    this.alive.fill(1); this.mergedInto.fill(-1); this.events.length = 0; this.sweep = 0; this.shards = null;
    defs.forEach((d, i) => { if (d.guest) { this.alive[i] = 0; pos[3 * i] = 1e6; } });   // guests sleep far away until summoned
    defs.forEach((d, i) => {
      if (i === 0 || d.guest) return;
      const p = this.parent[i];
      const mu = G0 * (baseMass[p] + baseMass[i]);
      let r, v;
      if (d.el) {
        ({ r, v } = elementsToState(d.el, mu, epochDays));
        this.period0[i] = 2 * Math.PI * Math.sqrt(d.el[0] ** 3 / mu);
      } else {
        const a = d.aKm / AU_KM, nrm = this.pole[i];
        const ref = Math.abs(nrm[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const u = norm(cross(ref, nrm)), w = cross(nrm, u);
        const speed = Math.sqrt(mu / a), th = (d.phase || 0) + (datedMoons ? (epochDays * speed / a) % (2 * Math.PI) : 0), c = Math.cos(th), s = Math.sin(th);
        r = [0, 1, 2].map((k) => a * (c * u[k] + s * w[k]));
        v = [0, 1, 2].map((k) => speed * (-s * u[k] + c * w[k]));
        this.period0[i] = 2 * Math.PI * Math.sqrt(a ** 3 / mu);
        // our own Moon: measured, for the few thousand years its theory holds. Its speed from where it is a minute earlier and later
        if (datedMoons && d.name === 'Moon' && Math.abs(epochDays) < 1e6) {
          const at = (s) => moonBeside(Date.UTC(2000, 0, 1, 12) + epochDays * 86400000 + 1000 * s, [0, 1, 2].map((k) => pos[k] - pos[3 * p + k] - vel[3 * p + k] * s / 86400));
          const a0 = at(-60), a1 = at(60);
          r = at(0).map((x) => x / AU_KM); v = a1.map((x, k) => (x - a0[k]) / AU_KM * 720);
        }
      }
      for (let k = 0; k < 3; k++) { pos[3 * i + k] = pos[3 * p + k] + r[k]; vel[3 * i + k] = vel[3 * p + k] + v[k]; }
    });
    // barycentric frame
    let M = 0; const cp = [0, 0, 0], cv = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (!this.alive[i]) continue;
      M += baseMass[i];
      for (let k = 0; k < 3; k++) { cp[k] += baseMass[i] * pos[3 * i + k]; cv[k] += baseMass[i] * vel[3 * i + k]; }
    }
    for (let i = 0; i < n; i++) if (this.alive[i]) for (let k = 0; k < 3; k++) { pos[3 * i + k] -= cp[k] / M; vel[3 * i + k] -= cv[k] / M; }
    this.t = epochDays;
    this.updateMasses();
  }

  // Things too light to pull on anything: they fall like everything else, in the same steps, and nothing notices them.
  // states: [{ r, v }], relative to the Sun (AU, AU/day).
  trace(states) {
    const n = states.length, T = (this.tracers = { n, pos: new Float64Array(3 * n), vel: new Float64Array(3 * n), acc: new Float64Array(3 * n) });
    states.forEach(({ r, v }, i) => { for (let k = 0; k < 3; k++) { T.pos[3 * i + k] = this.pos[k] + r[k]; T.vel[3 * i + k] = this.vel[k] + v[k]; } });
    this.pullTracers();
  }

  pullTracers() {
    const { pos, mass, tracers: { n, pos: p, acc } } = this, G = G0 * this.gMult;
    acc.fill(0);
    for (let j = 0; j < this.n; j++) {
      if (!(mass[j] > 0)) continue;
      for (let i = 0; i < 3 * n; i += 3) {
        const dx = pos[3 * j] - p[i], dy = pos[3 * j + 1] - p[i + 1], dz = pos[3 * j + 2] - p[i + 2], r2 = dx * dx + dy * dy + dz * dz + EPS2;
        const a = (G * mass[j]) / (r2 * Math.sqrt(r2));
        acc[i] += dx * a; acc[i + 1] += dy * a; acc[i + 2] += dz * a;
      }
    }
  }

  // Wake a guest body (bodies.js: guest) at a position and velocity given relative to the Sun (AU, AU/day).
  summon(i, r, v) {
    for (let k = 0; k < 3; k++) { this.pos[3 * i + k] = this.pos[k] + r[k]; this.vel[3 * i + k] = this.vel[k] + v[k]; }
    this.alive[i] = 1; this.mergedInto[i] = -1; this.baseMass[i] = this.mass0[i];
    this.updateMasses();
  }

  updateMasses() {
    for (let i = 0; i < this.n; i++) this.mass[i] = this.alive[i] ? this.baseMass[i] * this.massMult[i] : 0;
    this.computeAcc();
  }

  computeAcc() {
    const { n, pos, acc, mass, alive, radius, sweep, grown, isMoon } = this;
    const G = G0 * this.gMult;
    acc.fill(0);
    let hits = null;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const ix = 3 * i, xi = pos[ix], yi = pos[ix + 1], zi = pos[ix + 2], mi = mass[i], ri = radius[i] + sweep;
      let ax = 0, ay = 0, az = 0;
      for (let j = i + 1; j < n; j++) {
        if (!alive[j]) continue;
        const jx = 3 * j;
        const dx = pos[jx] - xi, dy = pos[jx + 1] - yi, dz = pos[jx + 2] - zi;
        const r2 = dx * dx + dy * dy + dz * dz + EPS2;
        const reach = grown && !isMoon[i] && !isMoon[j] ? grown[i] + grown[j] + sweep : ri + radius[j];
        if (r2 < reach * reach) (hits ??= []).push(i, j); // close enough to have touched during this step
        const inv = G / (r2 * Math.sqrt(r2));
        const sj = inv * mass[j], si = inv * mi;
        ax += dx * sj; ay += dy * sj; az += dz * sj;
        acc[jx] -= dx * si; acc[jx + 1] -= dy * si; acc[jx + 2] -= dz * si;
      }
      acc[ix] += ax; acc[ix + 1] += ay; acc[ix + 2] += az;
    }
    if (this.shards) pullShards(this);
    if (this.tracers) this.pullTracers();
    return hits;
  }

  // Did i and j touch during the last step of length dt? Tests the straight path they just flew (closest approach).
  touched(i, j, dt) {
    const { pos, vel, isMoon } = this, radius = this.grown && !isMoon[i] && !isMoon[j] ? this.grown : this.radius, R = radius[i] + radius[j];
    const d = [0, 1, 2].map((k) => pos[3 * j + k] - pos[3 * i + k]), w = [0, 1, 2].map((k) => (vel[3 * j + k] - vel[3 * i + k]) * dt);
    const ww = dot(w, w), back = ww > 0 ? Math.min(1, Math.max(0, dot(d, w) / ww)) : 0; // fraction of the step to rewind
    return Math.hypot(d[0] - w[0] * back, d[1] - w[1] * back, d[2] - w[2] * back) < R;
  }

  // The lighter body merges into the heavier one (momentum is conserved); its moons are handed over.
  merge(i, j) {
    const { pos, vel, mass, baseMass, massMult, radius, alive } = this;
    const heavy = mass[i] !== mass[j] ? mass[i] > mass[j] : radius[i] >= radius[j];
    const into = heavy ? i : j, dead = heavy ? j : i, M = mass[into] + mass[dead];
    if (M > 0) for (let k = 0; k < 3; k++) {
      pos[3 * into + k] = (mass[into] * pos[3 * into + k] + mass[dead] * pos[3 * dead + k]) / M;
      vel[3 * into + k] = (mass[into] * vel[3 * into + k] + mass[dead] * vel[3 * dead + k]) / M;
    }
    if (massMult[into] > 0) baseMass[into] += mass[dead] / massMult[into];
    alive[dead] = 0; this.mergedInto[dead] = into;
    // a moon that swallows its own planet takes the planet's place
    if (this.parent[into] === dead) { this.parent[into] = this.parent[dead]; this.isMoon[into] = this.isMoon[dead]; }
    for (let m = 0; m < this.n; m++) if (m !== into && this.parent[m] === dead) {
      this.parent[m] = into;
      if (this.parent[into] < 0) this.isMoon[m] = 0; // swallowed by the Sun: the moons become planets
    }
    this.events.push({ dead, into, t: this.t });
  }

  // Body i is blown to pieces (by a laser, in this program): its mass is gone, the pieces fly off and are not
  // followed. Its moons carry on with whatever speed they had, now round the body's own parent.
  destroy(i) {
    if (!this.alive[i] || i === 0) return;
    this.alive[i] = 0; this.mergedInto[i] = -1;
    const up = this.parent[i] >= 0 ? this.parent[i] : 0;
    for (let m = 0; m < this.n; m++) if (this.parent[m] === i) { this.parent[m] = up; this.isMoon[m] = up === 0 ? 0 : 1; }
    this.updateMasses();
  }

  // Advance by simDt days (may be negative). Returns the time actually advanced.
  advance(simDt) {
    if (simDt === 0) return 0;
    let steps = Math.min(MAX_STEPS, Math.ceil(Math.abs(simDt) / MAX_DT));
    let dt = simDt / steps;
    if (Math.abs(dt) > HARD_DT) dt = Math.sign(dt) * HARD_DT; // too fast for this frame: fall behind rather than blow up
    const { pos, vel, acc, alive, tracers: T } = this, m = pos.length, h = dt / 2, mt = T ? T.pos.length : 0;
    for (let s = 0; s < steps; s++) {
      let vmax = 0;
      for (let k = 0; k < m; k++) { vel[k] += acc[k] * h; pos[k] += vel[k] * dt; const a = Math.abs(vel[k]); if (a > vmax) vmax = a; }
      for (let k = 0; k < mt; k++) { T.vel[k] += T.acc[k] * h; T.pos[k] += T.vel[k] * dt; }
      if (this.shards) moveShards(this.shards, h, dt);
      this.sweep = 3.5 * vmax * Math.abs(dt); // two bodies at up to sqrt(3)·vmax each
      const hits = this.computeAcc();
      this.sweep = 0;
      this.t += dt;
      if (hits) {
        let merged = false;
        for (let q = 0; q < hits.length; q += 2) {
          const i = hits[q], j = hits[q + 1];
          if (alive[i] && alive[j] && this.touched(i, j, dt)) { if (this.breakup) collide(this, i, j); else this.merge(i, j); merged = true; }
        }
        if (merged) this.updateMasses();
      }
      if (this.shards && catchShards(this, dt)) this.updateMasses();
      for (let k = 0; k < m; k++) vel[k] += acc[k] * h;
      for (let k = 0; k < mt; k++) T.vel[k] += T.acc[k] * h;
      if (this.shards) moveShards(this.shards, h, 0);
      // a swallowed body rides along inside the one that swallowed it
      for (let i = 0; i < this.n; i++) if (!alive[i] && this.mergedInto[i] >= 0) {
        let o = this.mergedInto[i]; while (!alive[o]) o = this.mergedInto[o];
        for (let k = 0; k < 3; k++) { pos[3 * i + k] = pos[3 * o + k]; vel[3 * i + k] = vel[3 * o + k]; }
      }
    }
    return dt * steps;
  }

  // Osculating (instantaneous two-body) orbit of body i around its reference body.
  osculating(i) {
    const j = this.parent[i];
    if (j < 0 || !this.alive[i]) return null;
    const { pos, vel } = this;
    const mu = G0 * this.gMult * (this.mass[i] + this.mass[j]);
    const r = [0, 1, 2].map((k) => pos[3 * i + k] - pos[3 * j + k]);
    const v = [0, 1, 2].map((k) => vel[3 * i + k] - vel[3 * j + k]);
    return orbitOf(r, v, mu);
  }
}

// The two-body orbit through position r with velocity v (AU, AU/day) round something with G·M = mu.
export function orbitOf(r, v, mu) {
  const rl = Math.hypot(...r), v2 = dot(v, v);
  const out = { r, v, dist: rl, speed: Math.sqrt(v2), mu, bound: false };
  if (!(mu > 1e-18)) return out;
  const h = cross(r, v), hl = Math.hypot(...h);
  if (hl < 1e-18) return out;
  const vxh = cross(v, h);
  const ev = [0, 1, 2].map((k) => vxh[k] / mu - r[k] / rl);
  const e = Math.hypot(...ev);
  const energy = v2 / 2 - mu / rl;
  if (Math.abs(energy) < 1e-18) return out;
  const a = -mu / (2 * energy);
  const P = e > 1e-9 ? ev.map((x) => x / e) : r.map((x) => x / rl);
  const Q = cross(h.map((x) => x / hl), P);
  out.a = a; out.e = e; out.P = P; out.Q = Q;
  out.bound = e < 1;
  if (out.bound) out.period = 2 * Math.PI * Math.sqrt((a * a * a) / mu);
  return out;
}
